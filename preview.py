"""Local-only zf demo with an optional DeepSeek chat endpoint."""
import argparse
import getpass
import http.client
import json
import os
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import BoundedSemaphore

MODEL = "deepseek-flash"
LIMIT = BoundedSemaphore(2)
ERRORS = {401: "密钥无效，请重启服务并重新输入。",
          402: "账户余额不足，请检查 DeepSeek 账户。",
          429: "请求频率过高，请稍后再试。"}
PROMPT = (
    "你是郑福的 zf 演示助手。用简洁中文回答，支持运营周报、排障、旅游营销文案和追问。"
    "以下是本地模拟数据，仅作事实参考。以最新状态为准，订单缺失不能当成零。"
    "不虚构数据，不声称已执行任务、生成文件或访问企业系统。"
)

def read_key(path):
    if not path.exists():
        return ""
    try:
        line = path.read_text(encoding="utf-8-sig").strip()
    except (OSError, UnicodeError):
        sys.exit("请检查 DeepSeek配置.txt 的读取权限及 UTF-8 编码。")
    name, sep, value = line.partition("=")
    if name.strip() != "DEEPSEEK_API_KEY" or not sep:
        sys.exit("配置格式错误。请在 DEEPSEEK_API_KEY= 后填写密钥。")
    return value.strip()


def messages(data):
    if not isinstance(data, dict):
        raise ValueError
    turns, snapshot = data.get("turns"), data.get("snapshot")
    if not isinstance(snapshot, str) or len(snapshot) > 1200:
        raise ValueError
    if not isinstance(turns, list) or not 1 <= len(turns) <= 7 or len(turns) % 2 == 0:
        raise ValueError
    result = [{"role": "system", "content": PROMPT},
              {"role": "user", "content": "当前工作台数据\n" + snapshot}]
    for i, text in enumerate(turns):
        if not isinstance(text, str) or not text.strip() or len(text) > (2500 if i % 2 else 300):
            raise ValueError
        result.append({"role": "assistant" if i % 2 else "user", "content": text})
    return result

def complete(key, history):
    conn = http.client.HTTPSConnection("api.deepseek.com", timeout=35)
    try:
        payload = {"model": MODEL, "messages": history, "stream": False,
                   "thinking": {"type": "disabled"}, "max_tokens": 600}
        conn.request("POST", "/chat/completions", json.dumps(payload).encode(),
                     {"Content-Type": "application/json", "Authorization": "Bearer " + key})
        response = conn.getresponse()
        if response.status != 200:
            return 502, {"error": ERRORS.get(response.status, "DeepSeek 暂时不可用，请稍后再试。")}
        answer = json.loads(response.read(262144))["choices"][0]["message"]["content"]
        if not isinstance(answer, str) or not answer.strip():
            raise ValueError
        return 200, {"answer": answer.strip()}
    except TimeoutError:
        return 504, {"error": "DeepSeek 响应超时，请稍后重试。"}
    except (OSError, http.client.HTTPException, ValueError, KeyError, IndexError, TypeError):
        return 502, {"error": "无法获取 DeepSeek 回复，请检查网络或稍后重试。"}
    finally:
        conn.close()

class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(Path(__file__).parent / "public"), **kwargs)

    def translate_path(self, path):
        filename = super().translate_path(path)
        if path.split("?")[0].rstrip("/") in ("/about", "/mobile"):
            return filename.rstrip("/") + ".html"
        return filename

    def reply(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/chat":
            return self.send_error(404)
        host = self.headers.get("Host")
        port = self.server.server_port
        if host not in (f"127.0.0.1:{port}", f"localhost:{port}") or self.headers.get("Origin") != "http://" + host:
            return self.reply(403, {"error": "只允许本地工作台调用。"})
        if not self.server.api_key:
            return self.reply(503, {"error": "未配置密钥，请用 python preview.py --deepseek 启动。"})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 49152 or self.headers.get_content_type() != "application/json":
                raise ValueError
            history = messages(json.loads(self.rfile.read(size)))
        except (ValueError, RecursionError):
            return self.reply(400, {"error": "消息无效，请缩短问题后重试。"})
        if not LIMIT.acquire(False):
            return self.reply(429, {"error": "当前请求较多，请稍后再试。"})
        try:
            self.reply(*complete(self.server.api_key, history))
        finally:
            LIMIT.release()

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--deepseek", action="store_true")
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", 18761), Preview) as server:
        server.api_key = ""
        url = "http://127.0.0.1:18761/"
        if args.deepseek:
            key = read_key(Path(__file__).with_name("DeepSeek配置.txt"))
            key = key or os.getenv("DEEPSEEK_API_KEY", "").strip()
            if not key and sys.stdin.isatty():
                key = getpass.getpass("DeepSeek API Key (hidden): ").strip()
            if not key or not key.isascii() or not key.isprintable() or " " in key:
                sys.exit("需要有效的 DeepSeek API Key。")
            server.api_key = key
            url += "?deepseek=1#inbox"
        print(url, flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
