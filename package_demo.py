"""Create a Windows demo bundle using a blank key file every time."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

with ZipFile("zf-deepseek.zip", "w", compression=ZIP_DEFLATED) as archive:
    for name in ["preview.py", "start-deepseek.bat", "使用说明.txt"]:
        archive.write(name, "zf/" + name)
    archive.writestr("zf/DeepSeek配置.txt", b"DEEPSEEK_API_KEY=\r\n")
    for path in Path("public").rglob("*"):
        if path.is_file() and path.suffix in {".html", ".css", ".js", ".jpg", ".svg"}:
            archive.write(path, "zf/" + path.as_posix())
    archive.write("public/lucide-license.txt", "zf/public/lucide-license.txt")
