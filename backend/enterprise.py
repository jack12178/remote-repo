"""Deterministic tools for memory, weekly joins and evidence-based diagnostics."""

import csv
import hashlib
import io
import re
import unicodedata
from datetime import date
from difflib import SequenceMatcher

from fastapi import HTTPException
from pydantic import BaseModel, Field
from typing import Literal


class Note(BaseModel):
    kind: Literal["偏好", "知识", "日志"]
    topic: str = Field(min_length=1, max_length=48)
    content: str = Field(min_length=1, max_length=1600)


def norm(text):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", text).casefold())


def terms(text):
    text = norm(text)
    return {text[i : i + 2] for i in range(len(text) - 1)} or {text}


def overlap(a, b):
    return len(a & b) / max(1, len(a | b))


def remember(con, uid, item):
    topic = item.topic.strip()
    text = item.content.strip()
    if not topic or not text:
        raise HTTPException(422, "主题和内容不能为空")
    normalized = norm(text)
    digest = hashlib.sha256(normalized.encode()).hexdigest()
    con.execute("BEGIN IMMEDIATE")
    current = con.execute(
        "SELECT * FROM knowledge WHERE user=? AND active=1 AND kind=? AND topic=? ORDER BY id DESC",
        (uid, item.kind, topic),
    ).fetchall()
    for row in current:
        if digest == row["fingerprint"]:
            return {"message": "内容重复，保留原记录", "id": row["id"]}
        previous = norm(row["content"])
        # Do not merge numeric or negation changes even when sentences look alike.
        guard = r"\d+|不|无|禁止|否|未|停|仅|非"
        if item.kind == "知识" and re.findall(guard, normalized) == re.findall(
            guard, previous
        ):
            if (
                overlap(terms(normalized), terms(previous)) > 0.85
                and SequenceMatcher(None, normalized, previous).ratio() > 0.96
            ):
                return {
                    "message": "高度相似，已跳过写入。若有差异，请换一个明确的主题。",
                    "id": row["id"],
                }
    new = con.execute(
        "INSERT INTO knowledge(user,kind,topic,content,fingerprint) VALUES(?,?,?,?,?)",
        (uid, item.kind, topic, text, digest),
    ).lastrowid
    replaced = False
    if item.kind == "偏好":
        replaced = con.execute(
            "UPDATE knowledge SET active=0 WHERE user=? AND topic=? AND kind='偏好' AND id<>? AND active=1",
            (uid, topic, new),
        ).rowcount
    return {
        "id": new,
        "message": "新偏好已生效，旧版本已归档" if replaced else "已保存",
    }


def recall(con, uid, question):
    candidates = con.execute(
        "SELECT id,kind,topic,content FROM knowledge WHERE user=? AND active=1 ORDER BY id DESC LIMIT 500",
        (uid,),
    )
    query = terms(question)
    ranked = []
    for row in candidates:
        present = terms(row["topic"] + " " + row["content"])
        score = len(present & query) / len(query)
        if norm(row["topic"]) in norm(question):
            score += 1
        if row["kind"] == "偏好":
            score += 0.2
        if score:
            ranked.append((score, dict(row)))
    ranked.sort(key=lambda pair: pair[0], reverse=True)
    selected = []
    # Limit noisy log sources independently of the other layers.
    for kind, limit, size in [("偏好", 2, 90), ("知识", 3, 180), ("日志", 1, 100)]:
        group = [r for _, r in ranked if r["kind"] == kind]
        for row in group[:limit]:
            row["content"] = row["content"][:size]
            selected.append(row)
    return selected


class ImportPlan(BaseModel):
    week: str = Field(pattern=r"^\d{4}-W\d{2}$")
    crm: str = Field(min_length=1, max_length=200000)
    erp: str = Field(default="", max_length=200000)


def parse(text, week, erp=False):
    reader = csv.DictReader(io.StringIO(text.strip().lstrip("\ufeff")))
    headers = ["week", "customer"] + (["paid"] if erp else [])
    if reader.fieldnames != headers:
        raise HTTPException(422, "CSV 首行应为 " + ",".join(headers))
    people = set()
    count = 0
    for row in reader:
        count += 1
        if count > 5000 or None in row or not (row["customer"] or "").strip():
            raise HTTPException(
                422, f"第 {reader.line_num} 行缺少客户编号、列数错误或超出 5000 行"
            )
        if row["week"] != week:
            raise HTTPException(422, f"第 {reader.line_num} 行周次不符，请勿混入其他周")
        if erp and row["paid"] not in ("0", "1"):
            raise HTTPException(422, "paid 只能为 0 或 1")
        if not erp or row["paid"] == "1":
            people.add(row["customer"].strip())
    return people


def join(body):
    try:
        date.fromisocalendar(int(body.week[:4]), int(body.week[-2:]), 1)
        cohort = parse(body.crm, body.week)
        buyers = parse(body.erp, body.week, True) if body.erp.strip() else None
    except (ValueError, csv.Error):
        raise HTTPException(422, "周次或 CSV 格式错误")
    return {
        "week": body.week,
        "reach": len(cohort),
        "orders": len(cohort & buyers) if buyers is not None else None,
        "outside": len(buyers - cohort) if buyers is not None else 0,
    }


def summarize(payload):
    reach, orders = payload["reach"], payload["orders"]
    rate = (
        "待补" if orders is None else "不适用" if not reach else f"{orders/reach:.1%}"
    )
    return f"{payload['week']} · 触达 {reach} 人 · 成交 {orders if orders is not None else '待补'} · 转化率 {rate}"


def comparison(con, uid, row):
    """Compare adjacent ISO weeks, including the turn of the year."""
    from datetime import timedelta

    monday = date.fromisocalendar(int(row["week"][:4]), int(row["week"][-2:]), 1)
    if monday.toordinal() <= 7:
        return "无更早周次"
    prev = (monday - timedelta(days=7)).strftime("%G-W%V")
    prior = con.execute(
        "SELECT reach,orders FROM reports WHERE user=? AND week=?", (uid, prev)
    ).fetchone()
    if not prior:
        return f"缺少 {prev} 的周报，无法计算环比"
    changes = [f"较 {prev} 触达 {row['reach']-prior['reach']:+d} 人"]
    if prior["orders"] is None or row["orders"] is None:
        changes.append("订单待补，暂不比较成交和转化率")
    else:
        changes.append(f"成交 {row['orders']-prior['orders']:+d} 人")
        if prior["reach"] and row["reach"]:
            delta = row["orders"] / row["reach"] - prior["orders"] / prior["reach"]
            changes.append(f"转化率 {delta*100:+.1f} 个百分点")
        else:
            changes.append("触达为零，无法比较转化率")
    return "，".join(changes)
