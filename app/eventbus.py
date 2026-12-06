"""Publish/subscribe bus for the live fleet stream.

InMemoryBus works in one process (development, tests). RedisBus lets many API workers/containers share the same
stream, so the system can scale horizontally. Choose with EMO_REDIS_URL.
"""
from __future__ import annotations

import asyncio
from typing import Optional


class Subscription:
    def __init__(self, bus: "InMemoryBus", channel: str):
        self.bus, self.channel, self.q = bus, channel, asyncio.Queue(maxsize=50)

    async def get(self) -> str:
        return await self.q.get()

    def push(self, msg: str) -> None:
        if self.q.full():                  # slow consumer: drop the oldest frame, keep the stream live
            try:
                self.q.get_nowait()
            except asyncio.QueueEmpty:
                pass
        self.q.put_nowait(msg)

    async def close(self) -> None:
        await self.bus.unsubscribe(self)


class InMemoryBus:
    def __init__(self):
        self.subs: dict[str, set[Subscription]] = {}
        self._latest: dict[str, str] = {}

    async def publish(self, channel: str, msg: str) -> None:
        self._latest[channel] = msg
        for s in list(self.subs.get(channel, ())):
            s.push(msg)

    async def subscribe(self, channel: str) -> Subscription:
        s = Subscription(self, channel)
        self.subs.setdefault(channel, set()).add(s)
        return s

    async def unsubscribe(self, s: Subscription) -> None:
        self.subs.get(s.channel, set()).discard(s)

    async def latest(self, channel: str) -> Optional[str]:
        return self._latest.get(channel)

    async def close(self) -> None:
        pass


class RedisBus(InMemoryBus):
    """Fan-out through Redis pub/sub. Each process forwards Redis messages to its local subscribers."""

    def __init__(self, url: str):
        super().__init__()
        import redis.asyncio as aioredis
        self.r = aioredis.from_url(url, decode_responses=True)
        self._task: Optional[asyncio.Task] = None
        self._channels: set[str] = set()
        self._pubsub = None

    async def _listen(self):
        async for m in self._pubsub.listen():
            if m.get("type") == "message":
                for s in list(self.subs.get(m["channel"], ())):
                    s.push(m["data"])

    async def publish(self, channel: str, msg: str) -> None:
        await self.r.set(f"emo:latest:{channel}", msg, ex=300)
        await self.r.publish(f"emo:{channel}", msg)

    async def subscribe(self, channel: str) -> Subscription:
        if self._pubsub is None:
            self._pubsub = self.r.pubsub()
            await self._pubsub.subscribe(f"emo:{channel}")
            self._task = asyncio.create_task(self._listen())
        elif channel not in self._channels:
            await self._pubsub.subscribe(f"emo:{channel}")
        self._channels.add(channel)
        s = Subscription(self, f"emo:{channel}")
        self.subs.setdefault(f"emo:{channel}", set()).add(s)
        return s

    async def latest(self, channel: str) -> Optional[str]:
        return await self.r.get(f"emo:latest:{channel}")

    async def ping(self) -> bool:
        return bool(await self.r.ping())

    async def close(self) -> None:
        if self._task:
            self._task.cancel()
        await self.r.aclose()


def make_bus(redis_url: str = "") -> InMemoryBus:
    return RedisBus(redis_url) if redis_url else InMemoryBus()
