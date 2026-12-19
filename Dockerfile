FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
RUN useradd -r -u 10001 emo && mkdir -p /data && chown emo /data
USER emo
ENV EMO_STORAGE=/data WORKERS=2
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s CMD python -c "import os, urllib.request as u; u.urlopen('http://localhost:%s/healthz' % os.environ.get('PORT', '8000'))"
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers ${WORKERS}"]
