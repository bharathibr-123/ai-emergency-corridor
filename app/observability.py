"""Structured JSON logs, request IDs and Prometheus metrics."""
from __future__ import annotations

import contextvars
import json
import logging
import sys
import time
import uuid

from prometheus_client import CONTENT_TYPE_LATEST, Counter, Gauge, Histogram, generate_latest
from starlette.middleware.base import BaseHTTPMiddleware

request_id_var: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")

HTTP_REQUESTS = Counter("emo_http_requests_total", "HTTP requests", ["method", "path", "status"])
HTTP_LATENCY = Histogram("emo_http_request_seconds", "HTTP latency", ["method", "path"])
PRIORITY = Counter("emo_priority_requests_total", "Signal-priority decisions", ["result"])
AUTH_EVENTS = Counter("emo_auth_events_total", "Login outcomes", ["result"])
SENSOR_OBS = Counter("emo_sensor_observations_total", "Sensor observations", ["kind"])
OPTIMIZER_RUNS = Counter("emo_optimizer_runs_total", "QAOA-vs-classical optimiser runs")
MISSIONS_ACTIVE = Gauge("emo_missions_active", "Missions currently active")
WS_CLIENTS = Gauge("emo_ws_monitors", "Connected monitor sockets")


class JsonFormatter(logging.Formatter):
    def format(self, r: logging.LogRecord) -> str:
        d = {"ts": round(r.created, 3), "level": r.levelname, "logger": r.name, "msg": r.getMessage(),
             "request_id": request_id_var.get()}
        d.update(getattr(r, "extra_fields", {}))
        if r.exc_info:
            d["exc"] = self.formatException(r.exc_info)
        return json.dumps(d)


def setup_logging() -> None:
    h = logging.StreamHandler(sys.stdout)
    h.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers[:] = [h]
    root.setLevel(logging.INFO)
    logging.getLogger("uvicorn.access").disabled = True      # replaced by our access log below


log = logging.getLogger("emo")


class ObservabilityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        rid = request.headers.get("x-request-id") or uuid.uuid4().hex
        request_id_var.set(rid)
        request.state.request_id = rid
        t0 = time.perf_counter()
        status = 500
        try:
            resp = await call_next(request)
            status = resp.status_code
            resp.headers["X-Request-ID"] = rid
            return resp
        finally:
            route = request.scope.get("route")
            path = getattr(route, "path", "unmatched")        # template, not raw URL: keeps label cardinality low
            dt = time.perf_counter() - t0
            HTTP_REQUESTS.labels(request.method, path, str(status)).inc()
            HTTP_LATENCY.labels(request.method, path).observe(dt)
            if path not in ("/metrics", "/healthz"):
                log.info("%s %s -> %s", request.method, request.url.path, status,
                         extra={"extra_fields": {"status": status, "ms": round(dt * 1000, 1)}})


def metrics_response():
    from fastapi import Response
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)
