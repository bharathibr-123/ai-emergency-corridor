"""Sliding-window per-IP rate limiting (per process; use a gateway or Redis limiter for many workers)."""
from __future__ import annotations

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from . import config

_hits: dict[str, deque] = defaultdict(deque)


def _limit(key: str, limit: int) -> None:
    now, q = time.time(), _hits[key]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "rate limit exceeded")
    q.append(now)


def throttle(request: Request):
    _limit("w:" + (request.client.host if request.client else "?"), config.RATE_LIMIT_PER_MIN)


def throttle_login(request: Request):
    _limit("l:" + (request.client.host if request.client else "?"), 30)
