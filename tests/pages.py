"""Smoke-test the generated Pages artifact under a GitHub-style subpath."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    copytree(Path(__file__).resolve().parents[1] / 'docs', Path(tmp) / 'remote-repo')
    handler = partial(SimpleHTTPRequestHandler, directory=tmp)
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}/remote-repo/'
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        p = browser.new_page()
        p.set_default_timeout(3500)
        errors = []
        p.on('pageerror', lambda err: errors.append(str(err)))
        p.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        for width in [1440, 390]:
            p.set_viewport_size({'width':width, 'height':950})
            p.goto(base)
            p.evaluate('localStorage.clear()')
            p.reload()
            p.locator('.hero').first.click()
            p.locator('.hero').click()
            p.wait_for_selector('.stream')
            assert not p.locator('[data-act="mode 1"]').count()
            p.goto(base+'mobile/#memory')
            p.wait_for_selector('body.mobile [name=pref]')
            p.fill('[name=pref]', '本周请用列表')
            p.press('[name=pref]', 'Enter')
            p.get_by_text('周报使用列表', exact=True).first.wait_for()
            p.goto(base+'#report')
            p.get_by_text('02　运营周报 · 列表').wait_for()
            p.goto(base+'about/')
            p.get_by_text('我的实习工作').wait_for()
            p.locator('.hero').last.click()
            p.locator('.hero').click()
            p.get_by_text('更换首镜素材').click()
            p.fill('[name=query]', '泳池 夜景')
            p.press('[name=query]', 'Enter')
            assert p.locator('figure').count() == 1
            p.get_by_text('用作首镜').click()
            p.get_by_text('查看视频分镜').click()
            p.click('[data-act=retry]')
            p.get_by_text('生成 2 镜，复用 1 镜，已送审', exact=True).wait_for()
            p.click('[data-act=approve]')
            with p.expect_download() as event:
                p.click('[data-act=srt]')
            assert '00:00:15,000' in event.value.path().read_text()
            assert p.url.startswith(base)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth && [...document.images].every(im=>im.naturalWidth)')
            assert not errors, errors
            print('Pages OK', width)
        browser.close()
        server.shutdown()
