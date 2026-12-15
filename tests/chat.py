"""Run from the repository root. No real API requests or credentials."""
import json
import sys
from pathlib import Path
from threading import Thread
from unittest.mock import patch
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import preview

with patch('preview.http.client.HTTPSConnection') as http, preview.ThreadingHTTPServer(
        ('127.0.0.1', 0), preview.Preview) as server, sync_playwright() as pw:
    server.api_key = 'test-placeholder'
    Thread(target=server.serve_forever, daemon=True).start()
    conn = http.return_value
    response = conn.getresponse.return_value
    response.status = 200
    response.read.return_value = json.dumps({'choices':[{'message':{'content':'模拟接口回复 <i>测试</i>'}}]}).encode()
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p = browser.new_page()
    p.set_default_timeout(3000)
    p.on('pageerror', lambda e:print(e))
    url = f'http://127.0.0.1:{server.server_port}/?deepseek=1#inbox'
    p.goto(url)
    def send(text):
        p.fill('[name=q]',text)
        p.press('[name=q]','Enter')
    send('帮我总结周报')
    p.locator('.answer').last.get_by_text('模拟接口回复').or_(p.get_by_text('模拟接口回复',exact=False)).first.wait_for()
    assert not p.locator('.answer i').count()
    assert http.call_args.args[0] == 'api.deepseek.com'
    assert conn.request.call_args.args[1] == '/chat/completions'
    send('再精简些')
    p.locator('.answer').nth(2).wait_for()
    body = json.loads(conn.request.call_args.args[2])
    assert body['model'] == 'deepseek-flash'
    assert '订单未到' in body['messages'][1]['content']
    assert body['messages'][-3]['content'] == '帮我总结周报'
    assert body['messages'][-1]['content'] == '再精简些'
    assert server.api_key not in p.content()
    p.set_viewport_size({'width':390,'height':850})
    response.status = 401
    send('测试')
    p.get_by_text('密钥无效',exact=False).first.wait_for()
    response.status = 200
    p.click('[data-act=retryChat]')
    p.locator('.answer').nth(3).wait_for()
    server.api_key = ''
    send('没有密钥')
    p.get_by_text('未配置密钥',exact=False).first.wait_for()
    p.click('[data-act="mode 0"]')
    send('周报')
    p.locator('.answer').nth(4).wait_for()
    assert conn.request.call_count == 4
    browser.close()
    server.shutdown()
    print('DeepSeek mock OK')
