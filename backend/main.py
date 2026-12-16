"""Single-instance ASGI app. All project records are scoped to the signed-in user."""

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager
from datetime import date
from threading import Thread
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from preview import MODEL, complete, messages
from . import video
from .store import DATA, PHOTOS, ROOT, db, initialize

KEY = os.getenv("DEEPSEEK_API_KEY", "").strip()
INVITE = os.getenv("ZF_INVITE", "").strip()
SECURE = os.getenv("ZF_SECURE") == "1"


@asynccontextmanager
async def lifespan(app):
    if SECURE and not INVITE:
        raise RuntimeError("Set ZF_INVITE before enabling public HTTPS mode")
    initialize()
    video.stop.clear()
    thread = Thread(target=video.worker, daemon=True)
    thread.start()
    yield
    video.stop.set()
    thread.join(5)


app = FastAPI(
    title="zf 工作台",
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)


@app.middleware("http")
async def api_headers(request: Request, call_next):
    if not request.url.path.startswith("/api/"):
        return await call_next(request)
    if request.method == "POST" and request.headers.get("x-zf") != "studio":
        return JSONResponse({"detail": "缺少 X-ZF 请求头"}, 403)
    result = await call_next(request)
    result.headers["Cache-Control"] = "private, no-store"
    return result


def digest(request):
    return hashlib.sha256(request.cookies.get("zf_sid", "").encode()).hexdigest()


def account(request: Request):
    with db() as con:
        row = con.execute(
            "SELECT u.id,u.name,u.preference FROM sessions s JOIN users u ON s.user=u.id "
            "WHERE s.token=? AND expires>unixepoch()",
            (digest(request),),
        ).fetchone()
        if not row:
            raise HTTPException(401, "请先登录")
        return dict(row)


class Credentials(BaseModel):
    name: str = Field(pattern=r"^[\w-]{2,32}$")
    password: str = Field(min_length=8, max_length=128)
    invite: str = Field(default="", max_length=128)


def password_hash(password, salt):
    return salt + hashlib.scrypt(
        password.encode(), salt=salt, n=16384, r=8, p=1, dklen=32
    )


@app.post("/api/auth/{mode}")
def auth(mode: Literal["register", "login"], data: Credentials, response: Response):
    with db() as con:
        if mode == "register":
            if INVITE and not hmac.compare_digest(
                data.invite.encode(), INVITE.encode()
            ):
                raise HTTPException(403, "请核对注册邀请码")
            try:
                con.execute(
                    "INSERT INTO users(name,password) VALUES (?,?)",
                    (data.name, password_hash(data.password, secrets.token_bytes(16))),
                )
            except sqlite3.IntegrityError:
                raise HTTPException(409, "用户名已被使用")
        user = con.execute(
            "SELECT id,password FROM users WHERE name=?", (data.name,)
        ).fetchone()
        if not user or not hmac.compare_digest(
            user["password"], password_hash(data.password, user["password"][:16])
        ):
            raise HTTPException(401, "用户名或密码错误")
        token = secrets.token_urlsafe(32)
        con.execute(
            "INSERT INTO sessions VALUES(?,?,unixepoch()+604800)",
            (hashlib.sha256(token.encode()).hexdigest(), user["id"]),
        )
        response.set_cookie(
            "zf_sid",
            token,
            max_age=604800,
            httponly=True,
            secure=SECURE,
            samesite="lax",
        )
    return {"name": data.name}


@app.post("/api/logout")
def logout(request: Request, response: Response):
    with db() as con:
        con.execute("DELETE FROM sessions WHERE token=?", (digest(request),))
    response.delete_cookie("zf_sid")
    return {"ok": True}


@app.get("/api/health")
def health():
    with db() as con:
        con.execute("SELECT 1 FROM users LIMIT 1")
    return {"ready": True, "requireInvite": bool(INVITE)}


class Report(BaseModel):
    week: str = Field(pattern=r"^\d{4}-W\d{2}$")
    reach: int = Field(ge=0, le=99999999, strict=True)
    orders: int | None = Field(default=None, ge=0, strict=True)


@app.post("/api/reports")
def store_report(item: Report, user=Depends(account)):
    try:
        date.fromisocalendar(int(item.week[:4]), int(item.week[-2:]), 1)
    except ValueError:
        raise HTTPException(422, "请填写有效周次")
    if item.orders is not None and item.orders > item.reach:
        raise HTTPException(422, "成交人数不能超过触达人数")
    with db() as con:
        con.execute(
            "INSERT INTO reports VALUES (?,?,?,?,unixepoch()) ON CONFLICT(user,week) "
            "DO UPDATE SET reach=excluded.reach,orders=excluded.orders,updated=excluded.updated",
            (user["id"], item.week, item.reach, item.orders),
        )
    return {"week": item.week}


def reports(con, uid):
    rows = con.execute(
        "SELECT week,reach,orders FROM reports WHERE user=? ORDER BY week DESC LIMIT 52",
        (uid,),
    )
    for r in rows:
        rate = (
            "待补"
            if r["orders"] is None
            else "不适用" if not r["reach"] else f"{r['orders']/r['reach']:.1%}"
        )
        yield {**r, "rate": rate}


@app.post("/api/preference/{style}")
def remember(style: Literal["表格", "列表"], user=Depends(account)):
    with db() as con:
        result = con.execute(
            "UPDATE users SET preference=? WHERE id=? AND preference<>?",
            (style, user["id"], style),
        )
        return {"changed": bool(result.rowcount)}


def recent(con, uid):
    return [
        dict(r)
        for r in con.execute(
            "SELECT question,answer,model FROM messages WHERE user=? ORDER BY id DESC LIMIT 20",
            (uid,),
        )
    ][::-1]


@app.get("/api/workspace")
def workspace(user=Depends(account)):
    with db() as con:
        uid = user["id"]
        jobs = con.execute(
            "SELECT * FROM jobs WHERE user=? ORDER BY created DESC,rowid DESC LIMIT 30",
            (uid,),
        )
        return {
            "user": user,
            "ai": bool(KEY),
            "reports": list(reports(con, uid)),
            "messages": recent(con, uid),
            "images": ["/photos/" + p.name for p in PHOTOS],
            "jobs": [{**j, "shots": json.loads(j["shots"])} for j in jobs],
        }


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=300)
    ai: bool = False


@app.post("/api/assistant")
def assistant(body: Question, user=Depends(account)):
    uid = user["id"]
    with db() as con:
        rows = list(reports(con, uid))[:4]
        previous = recent(con, uid)
        if body.ai:
            if not KEY:
                raise HTTPException(503, "服务端未启用 DeepSeek")
            con.execute("BEGIN IMMEDIATE")
            total, personal = con.execute(
                "SELECT sum(calls), sum(CASE WHEN user=? THEN calls ELSE 0 END) FROM usage WHERE day=date('now')",
                (uid,),
            ).fetchone()
            if (total or 0) >= 100 or (personal or 0) >= 10:
                raise HTTPException(429, "今日 AI 调用额度已用完，请使用本地汇总")
            con.execute(
                "INSERT INTO usage VALUES(date('now'),?,1) ON CONFLICT(day,user) DO UPDATE SET calls=calls+1",
                (uid,),
            )
    table = user["preference"] == "表格"
    lines = ["周次 | 触达 | 成交 | 转化率"] if table else []
    for r in rows:
        orders = "待补" if r["orders"] is None else str(r["orders"])
        lines.append(
            f"{r['week']} | {r['reach']} | {orders} | {r['rate']}"
            if table
            else f"{r['week']} 触达 {r['reach']} 人，成交 {orders}，转化率 {r['rate']}"
        )
    text = "\n".join(lines) if rows else "请先录入一周数据。"
    if body.ai:
        turns = [
            part
            for m in previous
            if m["model"] == MODEL
            for part in (m["question"], m["answer"][:2200])
        ][-6:]
        turns.append(body.question)
        code, payload = complete(
            KEY,
            messages(
                {"turns": turns, "snapshot": user["preference"] + "格式\n" + text}
            ),
        )
        if code != 200:
            raise HTTPException(code, payload["error"])
        text = payload["answer"]
    with db() as con:
        con.execute(
            "INSERT INTO messages(user,question,answer,model) VALUES(?,?,?,?)",
            (uid, body.question, text, MODEL if body.ai else "本地汇总"),
        )
    return {"answer": text}


class Shot(BaseModel):
    image: int = Field(ge=0, lt=len(PHOTOS))
    text: str = Field(min_length=1, max_length=80, pattern=r"^[^\r\n]+$")


class Story(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    shots: list[Shot] = Field(min_length=3, max_length=3)


@app.post("/api/jobs", status_code=202)
def enqueue(body: Story, user=Depends(account)):
    job = secrets.token_hex(16)
    with db() as con:
        con.execute("BEGIN IMMEDIATE")
        count = con.execute(
            "SELECT count(*) FROM jobs WHERE user=? AND status IN ('queued','running')",
            (user["id"],),
        ).fetchone()[0]
        if count >= 3:
            raise HTTPException(429, "请等待现有任务完成")
        con.execute(
            "INSERT INTO jobs(id,user,title,shots,status,created) VALUES(?,?,?,?,'queued',unixepoch())",
            (
                job,
                user["id"],
                body.title,
                json.dumps([s.model_dump() for s in body.shots]),
            ),
        )
    return {"id": job}


@app.post("/api/jobs/{job}/{action}")
def change(job: str, action: Literal["cancel", "resume"], user=Depends(account)):
    status, allowed = (
        ("cancelled", ("queued", "running"))
        if action == "cancel"
        else ("queued", ("failed", "cancelled"))
    )
    with db() as con:
        result = con.execute(
            "UPDATE jobs SET status=?,error='' WHERE id=? AND user=? AND status IN (?,?)",
            (status, job, user["id"], *allowed),
        )
        if not result.rowcount:
            raise HTTPException(409, "当前任务状态不支持此操作")
    return {"status": status}


@app.get("/api/jobs/{job}/{artifact}")
def artifact(
    job: str, artifact: Literal["movie.mp4", "subtitles.srt"], user=Depends(account)
):
    with db() as con:
        row = con.execute(
            "SELECT id FROM jobs WHERE id=? AND user=? AND status='done'",
            (job, user["id"]),
        ).fetchone()
        if not row:
            raise HTTPException(404, "未找到已完成的任务")
    return FileResponse(
        DATA / row["id"] / artifact,
        media_type="video/mp4" if artifact.endswith(".mp4") else "application/x-subrip",
    )


@app.get("/")
def index():
    return FileResponse(ROOT / "web/index.html")


@app.get("/mobile")
@app.get("/about")
def info(request: Request):
    return FileResponse(ROOT / "public" / (request.url.path[1:] + ".html"))


app.mount("/web", StaticFiles(directory=ROOT / "web"))
app.mount("/", StaticFiles(directory=ROOT / "public"))
