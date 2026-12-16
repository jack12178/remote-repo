"""Local itinerary constraints and tenant-scoped photo search."""

from functools import lru_cache
import base64
from io import BytesIO
import hashlib
import html
import math
import os
import re
import json
from urllib.parse import urlencode
import http.client
from fastapi import HTTPException
from PIL import Image, ImageOps, ImageStat
from pydantic import BaseModel, Field

from .store import DATA, PHOTOS, db

# Sample coordinates in Hangzhou. No assumptions about opening hours.
POIS = {
    "断桥残雪": (120.1489, 30.2604),
    "雷峰塔": (120.1482, 30.2311),
    "灵隐寺": (120.1013, 30.2409),
    "西溪湿地": (120.0615, 30.2698),
    "良渚博物院": (120.0256, 30.3764),
    "杭州东站": (120.2128, 30.2912),
}
MAP_KEY = os.getenv("AMAP_KEY", "").strip()


class Stop(BaseModel):
    name: str
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    stay: int = Field(ge=0, le=480)


class Route(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    stops: list[Stop] = Field(min_length=2, max_length=10)
    live: bool = False


def leg(a, b, live):
    if live:
        if not MAP_KEY:
            raise HTTPException(503, "未配置高德 Web 服务")
        url = "/v3/direction/driving?" + urlencode(
            {"key": MAP_KEY, "origin": "%f,%f" % a, "destination": "%f,%f" % b}
        )
        conn = http.client.HTTPSConnection("restapi.amap.com", timeout=6)
        try:
            conn.request("GET", url)
            route = json.loads(conn.getresponse().read(2000000))["route"]["paths"][0]
            return round(int(route["distance"]) / 1000, 2), math.ceil(
                int(route["duration"]) / 60
            )
        except (
            OSError,
            http.client.HTTPException,
            ValueError,
            TypeError,
            KeyError,
            IndexError,
        ):
            raise HTTPException(502, "高德未返回可用路线，请检查配额或改用离线估算")
        finally:
            conn.close()
    x, y = map(math.radians, a)
    u, v = map(math.radians, b)
    d = 12742 * math.asin(
        math.sqrt(
            math.sin((y - v) / 2) ** 2
            + math.cos(y) * math.cos(v) * math.sin((x - u) / 2) ** 2
        )
    )
    return round(d, 2), math.ceil(d * 1.4 / 24 * 60) + 5


def itinerary(body):
    end = 0
    prev = None
    pages = []
    for stop in body.stops:
        if stop.name not in POIS or stop.name == prev:
            raise HTTPException(422, "请选择已收录且相邻不重复的地点")
        km, minutes = leg(POIS[prev], POIS[stop.name], body.live) if prev else (0, 0)
        start = int(stop.time[:2]) * 60 + int(stop.time[3:])
        arrival = max(start, end + minutes)
        end = arrival + stop.stay
        if end > 1440:
            raise HTTPException(422, "行程已跨天，请减少停留时长或拆分行程")
        pages.append(
            {
                **stop.model_dump(),
                "km": km,
                "minutes": minutes,
                "delay": arrival - start,
                "adjusted": f"{arrival//60:02d}:{arrival%60:02d}",
            }
        )
        prev = stop.name
    return {"pages": pages, "live": body.live, "name": body.name}


NAMES = ["湖畔晨光", "双人早餐", "泳池夜景", "亲子泳池", "水上别墅", "暖阳客房"]
TAGS = [
    "湖景 晨光 山景",
    "早餐 餐厅 美食",
    "泳池 夜景 度假",
    "泳池 亲子 家庭",
    "湖景 别墅 水上",
    "客房 亲子 暖阳",
]
BASE = len(PHOTOS)


def image_path(uid, i):
    if not 0 <= i < 2**63:
        raise HTTPException(404, "素材不存在")
    if 0 <= i < BASE:
        return PHOTOS[i]
    with db() as con:
        row = con.execute(
            "SELECT digest FROM materials WHERE user=? AND id=?", (uid, i - BASE)
        ).fetchone()
    if not row:
        raise HTTPException(404, "素材不存在")
    return DATA / f"{uid}-{row['digest']}.jpg"


class Metadata(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    tags: str = Field(min_length=1, max_length=80)


class Upload(Metadata):
    content: str = Field(max_length=950000)


def put_photo(uid, body):
    try:
        raw = base64.b64decode(body.content, validate=True)
        with Image.open(BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as source:
            if source.width * source.height > 16000000 or min(source.size) < 100:
                raise ValueError
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((1920, 1920))
            target = BytesIO()
            image.save(target, "JPEG", quality=89)
            raw = target.getvalue()
            contrast = ImageStat.Stat(image.convert("L")).stddev[0]
            quality = round(min(60, image.width / 20) + min(40, contrast))
    except (OSError, ValueError, Image.DecompressionBombError, SyntaxError):
        raise HTTPException(422, "请上传有效图片，尺寸至少 100×100，最多 1600 万像素")
    digest = hashlib.sha256(raw).hexdigest()
    with db() as con:
        con.execute("BEGIN IMMEDIATE")
        path = DATA / f"{uid}-{digest}.jpg"
        if not path.exists():
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(raw)
            tmp.replace(path)
        con.execute(
            "INSERT INTO materials(user,name,tags,quality,digest) VALUES(?,?,?,?,?) ON CONFLICT(user,digest) DO UPDATE SET name=excluded.name,tags=excluded.tags,revision=revision+1",
            (uid, body.name, body.tags, quality, digest),
        )
        img = (
            con.execute(
                "SELECT id FROM materials WHERE user=? AND digest=?", (uid, digest)
            ).fetchone()[0]
            + BASE
        )
    return {"id": img}


@lru_cache(maxsize=128)
def rank(rows, theme, query):
    terms = query.casefold().split()
    results = []
    for i, name, tags, quality in rows:
        text = (name + " " + tags).casefold()
        if not all(t in text for t in terms):
            continue
        relevance = 100 if theme in text else 40
        if terms:
            relevance = round(0.7 * relevance + 30)
        results.append(
            {
                "id": i,
                "name": name,
                "tags": tags,
                "score": round(0.7 * relevance + 0.3 * quality),
            }
        )
    return sorted(results, key=lambda r: (-r["score"], r["id"]))


def catalog(uid):
    rows = [
        (i, name, TAGS[i], [96, 94, 91, 92, 89, 90][i]) for i, name in enumerate(NAMES)
    ]
    with db() as con:
        rows.extend(
            (r["id"] + BASE, r["name"], r["tags"], r["quality"])
            for r in con.execute(
                "SELECT * FROM materials WHERE user=? ORDER BY id", (uid,)
            )
        )
    return tuple(rows)


def cover(uid, job, p):
    path = DATA / (job + ".svg")
    if path.exists():
        return
    picture = base64.b64encode(image_path(uid, p["image"]).read_bytes()).decode()
    title = html.escape(p["title"])
    size = min(70, round(850 / max(1, len(p["title"]))))
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1350" viewBox="0 0 1080 1350">
    <image width="1080" height="1350" preserveAspectRatio="xMidYMid slice" xlink:href="data:image/jpeg;base64,{picture}"/>
    <defs><linearGradient id="d" x2="0" y2="1"><stop stop-color="#101f42" stop-opacity="0"/><stop offset="1" stop-color="#07152b"/></linearGradient></defs>
    <rect y="660" width="1080" height="690" fill="url(#d)"/>
    <g font-family="sans-serif" fill="white"><text x="70" y="1070" font-size="30" letter-spacing="8">ZF / TRAVEL STORIES</text>
    <text x="70" y="1190" font-size="{size}" font-weight="700">{title}</text><path stroke="#78ece3" stroke-width="9" d="M70 1250h210"/></g></svg>"""
    tmp = path.with_suffix(".partial")
    tmp.write_text(svg, encoding="utf8")
    os.replace(tmp, path)


def route_cards(route):
    """Export one standalone, printable vector card per stop."""
    from zipfile import ZipFile, ZIP_DEFLATED

    output = BytesIO()
    title = html.escape(route["name"])
    mode = "高德驾车" if route["live"] else "离线估算 · 直线距离"
    pages = route["pages"]
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for i, page in enumerate(pages):
            start = page["adjusted"]
            end = int(start[:2]) * 60 + int(start[3:]) + page["stay"]
            leg_text = (
                "行程起点"
                if i == 0
                else f"从{pages[i-1]['name']}出发 · {page['km']} km · {page['minutes']} 分钟"
            )
            advice = (
                f"原定 {page['time']}，顺延 {page['delay']} 分钟"
                if page["delay"]
                else "按计划抵达"
            )
            onward = (
                "行程结束" if i == len(pages) - 1 else "下一站　" + pages[i + 1]["name"]
            )
            svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
<rect width="1080" height="1350" fill="#132858"/>
<circle cx="924" cy="412" r="250" fill="#3654b6"/>
<path d="M0 590Q260 220 542 490T1080 340V1350H0Z" fill="#e9f2ff"/>
<g font-family="sans-serif" fill="white">
<text x="76" y="110" font-size="34" letter-spacing="4">ZF / HANGZHOU　 {i+1:02} / {len(pages):02}</text>
<text x="76" y="218" font-size="{min(56,880//len(route['name']))}">{title}</text>
<g fill="#132858">
<text x="76" y="720" font-size="82" font-weight="700">{page["name"]}</text>
<text x="76" y="812" font-size="46">{start} – {end//60:02}:{end%60:02}　停留 {page["stay"]} 分钟</text>
<text x="76" y="916" font-size="36">{leg_text}</text>
<text x="76" y="986" font-size="36">{advice}</text>
<path d="M76 1075H1004" stroke="#9badcc" stroke-width="2"/>
<text x="76" y="1164" font-size="40">{onward}</text>
<text x="76" y="1260" font-size="30">{mode}　出行前请核对开放时间</text>
</g></g></svg>"""
            archive.writestr(f"stop-{i+1:02}.svg", svg)
    return output.getvalue()
