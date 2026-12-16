"""Single durable worker. Cache successful clips per user and mux editable captions."""

import hashlib
import json
import logging
import os
import shutil
import subprocess
from threading import Event

from .store import DATA, PHOTOS, db

stop = Event()


def ffmpeg(*args):
    binary = shutil.which("ffmpeg")
    if not binary:
        from imageio_ffmpeg import get_ffmpeg_exe

        binary = get_ffmpeg_exe()
    subprocess.run(
        [binary, "-nostdin", "-v", "error", "-y", *map(str, args)],
        check=True,
        timeout=60,
        stdout=subprocess.DEVNULL,
    )


def captions(shots):
    def stamp(i):
        return f"00:00:{i*5:02d},000"

    return (
        "\n\n".join(
            f"{i+1}\n{stamp(i)} --> {stamp(i+1)}\n{s['text']}"
            for i, s in enumerate(shots)
        )
        + "\n"
    )


def checkpoint(job, count, reused):
    with db() as con:
        return (
            con.execute(
                "UPDATE jobs SET progress=?,reused=? WHERE id=? AND status='running'",
                (count, reused, job),
            ).rowcount
            == 1
        )


def render(row):
    job = row["id"]
    folder = DATA / job
    cache = DATA / f"clips-{row['user']}"
    for path in (folder, cache):
        path.mkdir(exist_ok=True)
    shots = json.loads(row["shots"])
    clips, reused = [], 0
    for i, shot in enumerate(shots):
        if not checkpoint(job, i, reused):
            return
        image = PHOTOS[shot["image"]]
        # Captions are muxed separately. Text edits never invalidate image clips.
        digest = hashlib.sha256(b"720p-25fps-5s-v1" + image.read_bytes()).hexdigest()
        clip = cache / (digest + ".mp4")
        if clip.exists():
            reused += 1
        else:
            tmp = cache / "partial.mp4"
            ffmpeg(
                "-loop",
                "1",
                "-framerate",
                "25",
                "-i",
                image,
                "-t",
                "5",
                "-vf",
                "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1",
                "-c:v",
                "libx264",
                "-threads",
                "2",
                "-preset",
                "veryfast",
                "-pix_fmt",
                "yuv420p",
                tmp,
            )
            os.replace(tmp, clip)
        clips.append(f"file '../{cache.name}/{clip.name}'")
    if not checkpoint(job, 3, reused):
        return
    index, subtitle = folder / "clips.txt", folder / "subtitles.srt"
    index.write_text("\n".join(clips), encoding="utf8")
    subtitle.write_text(captions(shots), encoding="utf8")
    ffmpeg(
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        index,
        "-i",
        subtitle,
        "-map",
        "0:v",
        "-map",
        "1:s",
        "-c:v",
        "copy",
        "-c:s",
        "mov_text",
        "-metadata:s:s:0",
        "language=zho",
        "-disposition:s:0",
        "default",
        "-movflags",
        "+faststart",
        folder / "movie.mp4",
    )
    with db() as con:
        con.execute(
            "UPDATE jobs SET status='done' WHERE id=? AND status='running'", (job,)
        )


def worker():
    while not stop.is_set():
        with db() as con:
            row = con.execute(
                "SELECT * FROM jobs WHERE status='queued' ORDER BY created,rowid LIMIT 1"
            ).fetchone()
            if (
                row
                and not con.execute(
                    "UPDATE jobs SET status='running' WHERE id=? AND status='queued'",
                    (row["id"],),
                ).rowcount
            ):
                continue
        if not row:
            stop.wait(0.4)
            continue
        try:
            render(row)
        except Exception:
            logging.exception("Render failed for %s", row["id"])
            with db() as con:
                con.execute(
                    "UPDATE jobs SET status='failed',error='合成失败，请检查 FFmpeg 和磁盘空间' WHERE id=? AND status='running'",
                    (row["id"],),
                )
