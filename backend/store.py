from contextlib import contextmanager
from pathlib import Path
import os
import sqlite3

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(os.getenv("ZF_DATA", ROOT / "data")).resolve()
PHOTOS = sorted((ROOT / "public/photos").glob("*.jpg"))


@contextmanager
def db():
    con = sqlite3.connect(DATA / "studio.sqlite", timeout=10)
    con.row_factory = sqlite3.Row
    try:
        con.execute("PRAGMA foreign_keys=ON")
        with con:
            yield con
    finally:
        con.close()


def initialize():
    DATA.mkdir(parents=True, exist_ok=True)
    with db() as con:
        con.executescript((ROOT / "backend/schema.sql").read_text(encoding="utf8"))
        if "channel" not in {
            r["name"] for r in con.execute("PRAGMA table_info(messages)")
        }:
            con.execute("ALTER TABLE messages ADD COLUMN channel INTEGER DEFAULT 0")
        con.execute("UPDATE plans SET state='queued' WHERE state='running'")
        con.execute("UPDATE jobs SET status='queued' WHERE status='running'")
        con.execute("DELETE FROM sessions WHERE expires < unixepoch()")
