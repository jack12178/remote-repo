"""Serve the static demo locally with clean HTML routes."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(Path(__file__).parent / "public"), **kwargs)

    def translate_path(self, path):
        filename = super().translate_path(path)
        if path.split("?")[0].rstrip("/") in ("/about", "/mobile"):
            return filename.rstrip("/") + ".html"
        return filename

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 18761), Preview).serve_forever()
