FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 ZF_DATA=/data
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=secret,id=pip_ca if [ -f /run/secrets/pip_ca ]; then export PIP_CERT=/run/secrets/pip_ca; fi; pip install --no-cache-dir -r requirements.txt
RUN useradd --uid 10001 --create-home studio && mkdir /data && chown studio /data
COPY --chown=studio preview.py ./
COPY --chown=studio backend backend
COPY --chown=studio web web
COPY --chown=studio public public
USER studio
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=4s --start-period=8s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health',timeout=3)"
CMD ["python","-m","uvicorn","backend.main:app","--host","0.0.0.0","--port","8000"]
