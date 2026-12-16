"""Run against a fresh temporary SQLite store, without external calls."""

import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path
from fastapi import HTTPException
from backend import store, enterprise, travel, plans, main, video


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for module in (store, travel, main, video):
            self.enterContext(patch.object(module, "DATA", Path(folder.name)))
        store.initialize()
        with store.db() as con:
            con.execute("INSERT INTO users(id,name,password) VALUES(1,'qa',X'00')")

    def test_import_and_iso_week(self):
        head = "week,customer,paid\n"

        def join(erp):
            return enterprise.join(
                enterprise.ImportPlan(
                    week="2026-W01",
                    crm="week,customer\n2026-W01,01\n2026-W01,01\n2026-W01,1",
                    erp=erp,
                )
            )

        self.assertIsNone(join("")["orders"])
        self.assertEqual(join(head)["orders"], 0)
        with self.assertRaises(HTTPException):
            join(head + "2025-W52,01,1")
        row = join(head + "2026-W01,01,1\n2026-W01,01,1\n2026-W01,3,1")
        self.assertEqual((row["reach"], row["orders"], row["outside"]), (2, 1, 1))
        with store.db() as con:
            con.execute("INSERT INTO reports VALUES(1,'2025-W52',4,1,0)")
            self.assertIn("+25.0 个百分点", enterprise.comparison(con, 1, row))

    def test_memory(self):
        def write(kind, text):
            with store.db() as con:
                return enterprise.remember(
                    con, 1, enterprise.Note(topic="延迟", kind=kind, content=text)
                )["id"]

        self.assertEqual(write("知识", "延迟 20 分钟"), write("知识", "延迟20分钟"))
        write("知识", "延迟21分钟")
        write("偏好", "列表")
        write("偏好", "表格")
        for i in range(8):
            write("日志", f"同步延迟 {i}")
        with store.db() as con:
            rows = enterprise.recall(con, 1, "同步延迟")
            self.assertEqual(len(rows), 4)
            self.assertEqual(rows[0]["content"], "表格")
            self.assertFalse(enterprise.recall(con, 2, "同步延迟"))

    def test_cancel_resume_and_restart(self):
        with store.db() as con:
            job = plans.submit(
                con,
                1,
                "report",
                "审核",
                dict(week="2026-W12", reach=10, orders=1, outside=1),
            )
        plans.execute(plans.claim())
        stale = plans.claim()
        with store.db() as con:
            plans.action(con, 1, job, "cancel")
            plans.action(con, 1, job, "resume")
        current = plans.claim()
        plans.execute(stale)
        with store.db() as con:
            self.assertEqual(
                tuple(con.execute("SELECT state,step FROM plans").fetchone()),
                ("running", 1),
            )
        store.initialize()
        self.assertEqual(current["step"], 1)
        plans.execute(plans.claim())
        plans.execute(plans.claim())
        with store.db() as con:
            self.assertFalse(con.execute("SELECT * FROM reports").fetchone())
            plans.action(con, 1, job, "approve")
            self.assertEqual(con.execute("SELECT orders FROM reports").fetchone()[0], 1)
            with self.assertRaises(HTTPException):
                plans.action(con, 1, job, "approve")

    def test_dedup_priority_and_retry(self):
        with store.db() as con:
            plans.submit(con, 1, "cover", "a", {"image": 1, "title": "a"})
            job = plans.submit(con, 1, "cover", "b", {"image": 2, "title": "b"}, 1)
            self.assertEqual(
                plans.submit(con, 1, "cover", "b", {"title": "b", "image": 2}), job
            )
        for n in range(3):
            row = plans.claim()
            self.assertEqual(row["id"], job)
            plans.retry(row)
            with store.db() as con:
                state, attempt, due = con.execute(
                    "SELECT state,attempt,due FROM plans WHERE id=?", (job,)
                ).fetchone()
                self.assertEqual(state, "failed" if n == 2 else "queued")
                self.assertEqual(attempt, n + 1)
                self.assertGreater(due, 0)
                con.execute("UPDATE plans SET due=0")
        with store.db() as con:
            plans.action(con, 1, job, "resume")
        plans.execute(plans.claim())
        self.assertTrue((store.DATA / (job + ".svg")).exists())

    def test_map_response_and_conflicts(self):
        with patch.object(travel, "MAP_KEY", "test"), patch.object(
            travel.http.client, "HTTPSConnection"
        ) as conn:
            response = conn.return_value.getresponse.return_value
            response.read.return_value = (
                b'{"route":{"paths":[{"distance":"1520","duration":"367"}]}}'
            )
            self.assertEqual(travel.leg((1, 1), (2, 2), True), (1.52, 7))
            response.read.return_value = b"{}"
            with self.assertRaises(HTTPException):
                travel.leg((1, 1), (2, 2), True)
        with self.assertRaises(HTTPException):
            travel.itinerary(
                travel.Route(
                    name="夜游",
                    stops=[
                        dict(name=x, time="23:50", stay=10)
                        for x in list(travel.POIS)[:2]
                    ],
                )
            )

    def test_ai_output_and_shared_quota(self):
        body = main.Outline(title="酒店", images=[0, 1, 2], ai=True)
        with patch.object(main, "KEY", "test"), patch.object(main, "complete") as call:
            call.return_value = (200, {"answer": '["早","午","晚"]'})
            self.assertEqual(main.outline(body, {"id": 1})["lines"], ["早", "午", "晚"])
            call.return_value = (200, {"answer": "[]"})
            with self.assertRaises(HTTPException):
                main.outline(body, {"id": 1})
            with store.db() as con:
                con.execute("UPDATE usage SET calls=10")
            with self.assertRaises(HTTPException) as raised:
                main.assistant(
                    main.Question(question="总结", ai=True),
                    {"id": 1, "preference": "列表"},
                )
            self.assertEqual(raised.exception.status_code, 429)

    def test_third_shot_interruption(self):
        from threading import Thread
        import time

        user = {"id": 1}
        story = main.Story(
            title="断点测试", shots=[dict(image=i, text=str(i)) for i in range(3)]
        )
        job = main.enqueue(story, user)["id"]
        actual = video.ffmpeg
        calls = []

        def encode(*args):
            calls.append(args[-1])
            if len(calls) == 3:
                raise RuntimeError("模拟第三个镜头失败")
            return actual(*args)

        def wait_for(state):
            for _ in range(300):
                with store.db() as con:
                    row = con.execute(
                        "SELECT * FROM jobs WHERE id=?", (job,)
                    ).fetchone()
                if row["status"] == state:
                    return row
                time.sleep(0.1)
            self.fail(f"expected {state}, got {row['status']}")

        video.stop.clear()
        with patch.object(video, "ffmpeg", side_effect=encode), self.assertLogs(
            level="ERROR"
        ):
            worker = Thread(target=video.worker, daemon=True)
            worker.start()
            try:
                self.assertEqual(wait_for("failed")["progress"], 2)
                main.change(job, "resume", user)
                self.assertEqual(wait_for("done")["reused"], 2)
                self.assertTrue((store.DATA / job / "movie.mp4").stat().st_size > 0)
            finally:
                video.stop.set()
                worker.join(5)
                video.stop.clear()
