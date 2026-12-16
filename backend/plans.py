"""Durable single-active-step plans. Each commit includes its user-visible event."""

import json
import hashlib
import secrets
import logging
from threading import Event

from fastapi import HTTPException
from .store import db
from .enterprise import recall, summarize, comparison
from .travel import cover

stop = Event()


def event(con, uid, job, channel, message):
    con.execute(
        "INSERT INTO events(user,task,channel,message) VALUES(?,?,?,?)",
        (uid, job, channel, message),
    )


def submit(con, uid, kind, label, payload, priority=0):
    body = json.dumps(payload, sort_keys=True, ensure_ascii=False)
    key = hashlib.sha256((kind + body).encode()).hexdigest()
    if kind != "cover":
        key = secrets.token_hex(16)
    existing = con.execute(
        "SELECT id FROM plans WHERE user=? AND run_key=?", (uid, key)
    ).fetchone()
    if existing:
        con.execute(
            "UPDATE plans SET created=unixepoch(),priority=max(priority,?) WHERE id=?",
            (priority, existing["id"]),
        )
        event(con, uid, existing["id"], "plan", "找到已有封面任务，已复用")
        return existing["id"]
    job = secrets.token_hex(16)
    con.execute(
        "INSERT INTO plans(id,user,kind,label,payload,priority,run_key) VALUES(?,?,?,?,?,?,?)",
        (job, uid, kind, label, body, priority, key),
    )
    event(con, uid, job, "plan", label + " · 已加入队列")
    return job


def action(con, uid, job, op):
    row = con.execute(
        "SELECT * FROM plans WHERE user=? AND id=?", (uid, job)
    ).fetchone()
    if not row:
        raise HTTPException(404, "任务不存在")
    allowed = {
        "cancel": ("queued", "running", "review"),
        "resume": ("cancelled", "failed"),
        "approve": ("review",),
    }
    if op not in allowed or row["state"] not in allowed[op]:
        raise HTTPException(409, "任务状态已变化")
    if op == "approve":
        p = json.loads(row["payload"])
        if row["kind"] != "report":
            raise HTTPException(409, "只允许审核周报")
        con.execute(
            "INSERT INTO reports VALUES(?,?,?,?,unixepoch()) ON CONFLICT(user,week) DO UPDATE SET reach=excluded.reach,orders=excluded.orders,updated=excluded.updated",
            (uid, p["week"], p["reach"], p["orders"]),
        )
    state = {"cancel": "cancelled", "resume": "queued", "approve": "done"}[op]
    if op == "resume" and row["kind"] == "report" and row["step"] == 3:
        state = "review"
    con.execute(
        "UPDATE plans SET state=?,generation=generation+1,due=0,attempt=0 WHERE id=?",
        (state, job),
    )
    event(
        con,
        uid,
        job,
        "control",
        {
            "cancel": "中止并保留进度",
            "resume": "从上次已提交步骤继续",
            "approve": "已审核并写入周报",
        }[op],
    )


def execute(row):
    uid, job, i = row["user"], row["id"], row["step"]
    p = json.loads(row["payload"])
    result = json.loads(row["result"])
    state = "queued"
    if row["kind"] == "report":
        if i == 0:
            message = f"CRM · 去重后触达 {p['reach']} 人"
        elif i == 1:
            message = (
                "ERP · 订单待补"
                if p["orders"] is None
                else f"ERP · 已排除 {p['outside']} 个触达名单外的成交客户"
            )
        else:
            with db() as con:
                message = summarize(p) + "\n" + comparison(con, uid, p)
            result["text"] = message
            state = "review"
    elif row["kind"] == "diagnose":
        if i == 0:
            with db() as con:
                result["sources"] = [
                    r for r in recall(con, uid, p["query"]) if r["kind"] != "偏好"
                ]
            message = f"检索到 {len(result['sources'])} 条相关知识或日志"
        elif i == 1:
            with db() as con:
                result["failed"] = [
                    r["title"]
                    for r in con.execute(
                        "SELECT title FROM jobs WHERE user=? AND status='failed' ORDER BY created DESC LIMIT 5",
                        (uid,),
                    )
                ]
                result["missing"] = [
                    r["week"]
                    for r in con.execute(
                        "SELECT week FROM reports WHERE user=? AND orders IS NULL ORDER BY week DESC LIMIT 5",
                        (uid,),
                    )
                ]
            message = "已检查视频失败记录与周报缺失项"
        else:
            lines = [
                f"待补订单：{'、'.join(result['missing']) or '未发现'}",
                f"失败短片：{'、'.join(result['failed']) or '未发现'}",
            ]
            lines += [
                f"#{r['id']} {r['topic']} · {r['content']}" for r in result["sources"]
            ]
            if not result["sources"]:
                lines.append("暂无直接匹配的知识或日志，无法推断原因。")
            result["text"] = "\n".join(lines)
            state = "done"
            message = "汇总完成"
    else:
        cover(uid, job, p)
        message = "封面已保存"
        state = "done"
    with db() as con:
        # Ignore a result produced before cancellation or resume.
        changed = con.execute(
            "UPDATE plans SET step=step+1,result=?,state=?,attempt=0,due=0 WHERE id=? AND generation=? AND state='running'",
            (json.dumps(result), state, job, row["generation"]),
        )
        if changed.rowcount:
            event(con, uid, job, "result" if state != "queued" else "progress", message)


def retry(row):
    n = row["attempt"] + 1
    delay = 2**n
    with db() as con:
        changed = con.execute(
            "UPDATE plans SET state=?,attempt=?,due=unixepoch()+? WHERE id=? AND generation=? AND state='running'",
            ("failed" if n >= 3 else "queued", n, delay, row["id"], row["generation"]),
        )
        if changed.rowcount:
            event(
                con,
                row["user"],
                row["id"],
                "error",
                "三次执行失败，可手动续跑" if n >= 3 else f"本次失败，{delay} 秒后重试",
            )


def claim():
    with db() as con:
        con.execute("BEGIN IMMEDIATE")
        row = con.execute(
            "SELECT * FROM plans WHERE state='queued' AND due<=unixepoch() ORDER BY priority DESC,created,rowid LIMIT 1"
        ).fetchone()
        if row:
            con.execute("UPDATE plans SET state='running' WHERE id=?", (row["id"],))
        return row


def worker():
    while not stop.wait(0.15):
        row = claim()
        if row:
            try:
                execute(row)
            except Exception:
                logging.exception("Plan step failed: %s", row["id"])
                retry(row)
