"""End-to-end acceptance test. Use a disposable dev database; creates one account."""

import json
import os
import secrets
import subprocess
from playwright.sync_api import sync_playwright

base = os.getenv("ZF_URL", "http://127.0.0.1:18762")
name = "test_" + secrets.token_hex(4)
password = secrets.token_urlsafe()
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    p = b.new_page(viewport={"width": 1400, "height": 900})
    p.set_default_timeout(60000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def shot(n):
        if os.getenv("ZF_SCREENSHOTS"):
            p.screenshot(path="guides/server-" + n + ".png", full_page=True)

    def click(t):
        p.get_by_role("button", name=t, exact=True).first.click()

    def fill(k, t):
        p.fill('[name="' + k + '"]', t)

    def login():
        fill("name", name)
        fill("password", password)
        if p.locator("[name=invite]").count():
            fill("invite", os.getenv("ZF_INVITE", ""))

    def see(t):
        p.get_by_text(t, exact=True).first.wait_for()

    p.goto(base)
    see("登录工作台")
    shot("login")
    click("首次使用，创建账号")
    p.wait_for_selector("#auth[data-mode=register]")
    login()
    click("注册并进入")
    fill("week", "2026-W21")
    fill("reach", "100")
    click("保存周报")
    see("待补")
    click("编辑")
    fill("orders", "0")
    click("保存周报")
    see("0.0%")
    fill("week", "2026-W22")
    fill("reach", "200")
    fill("orders", "23")
    click("保存周报")
    see("11.5%")
    click("生成周报")
    p.locator(".answer").wait_for()
    assert "11.5%" in p.locator(".answer").inner_text()
    shot("report")
    with p.expect_download() as download:
        click("导出 CSV")
    assert "2026-W22,200,23,11.5%" in download.value.path().read_text()
    click("酒店短片")
    p.fill("#query", "泳池 夜景")
    p.locator("#gallery button").click()
    fill("line1", "试住体验")
    p.fill("#query", "")
    p.wait_for_selector("#gallery img")
    p.wait_for_selector("#notice", state="hidden")
    p.evaluate("window.scrollTo(0,0)")
    shot("story")
    click("提交合成任务")
    see("已完成")
    url = p.locator('[download="hotel.mp4"]').first.get_attribute("href")
    click("播放")
    p.wait_for_function('document.querySelector("video").readyState > 0')
    assert 14.9 < p.locator("video").evaluate("(v)=>v.duration") < 15.1
    with p.expect_download() as dl:
        p.locator('[download="hotel.mp4"]').first.click()
    probe = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_streams",
                "-of",
                "json",
                str(dl.value.path()),
            ]
        )
    )
    assert [s["codec_name"] for s in probe["streams"]] == ["h264", "mov_text"]
    with p.expect_download() as sub:
        p.locator('[download="hotel.srt"]').first.click()
    assert "试住体验" in sub.value.path().read_text()
    assert b.new_context().request.get(base + url).status == 401
    click("复制编辑")
    fill("line0", "换一段字幕")
    click("提交合成任务")
    p.locator(".job").first.get_by_text("已完成", exact=True).wait_for()
    assert "复用 3 段" in p.locator(".job").first.inner_text()
    click("退出")
    login()
    click("登录")
    see("11.5%")
    p.set_viewport_size({"width": 375, "height": 850})
    for tab in ["运营周报", "酒店短片", "任务记录"]:
        click(tab)
        p.wait_for_timeout(250)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), tab
    assert p.locator(".job").count() == 2
    assert not errors, errors
    print("OK: account, reports, CSV, chat, MP4, SRT, cache reuse, mobile")
    b.close()
