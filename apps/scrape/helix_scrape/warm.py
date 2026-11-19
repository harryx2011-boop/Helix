"""Warm browsers for /render: one per host, kept open on one shared loop (warm-browser spec)."""

from __future__ import annotations

import asyncio
import concurrent.futures
import contextlib
import os
import sys
import threading
import time
from collections.abc import Awaitable, Callable, Coroutine, Hashable, Mapping
from dataclasses import dataclass, field
from typing import Any, TypeVar

T = TypeVar("T")

IDLE_ENV = "HELIX_SCRAPE_WARM_IDLE_S"
_DEFAULT_IDLE_S = 120.0
_CLOSE_TIMEOUT_S = 10.0


def warm_idle_s(env: Mapping[str, str] = os.environ) -> float:
    try:
        value = float(env[IDLE_ENV])
    except (KeyError, ValueError):
        return _DEFAULT_IDLE_S
    return max(value, 0.0)


class BrowserLoop:
    def __init__(self) -> None:
        self._loop: asyncio.AbstractEventLoop | None = None
        self._lock = threading.Lock()

    @property
    def started(self) -> bool:
        return self._loop is not None

    def submit(self, work: Coroutine[Any, Any, T]) -> concurrent.futures.Future[T]:
        return asyncio.run_coroutine_threadsafe(work, self._running())

    def run(self, work: Coroutine[Any, Any, T], *, timeout_s: float) -> T:
        return self.submit(work).result(timeout_s)

    def _running(self) -> asyncio.AbstractEventLoop:
        with self._lock:
            if self._loop is None:
                loop = _new_loop()
                thread = threading.Thread(
                    target=loop.run_forever, name="helix-warm-browsers", daemon=True
                )
                thread.start()
                self._loop = loop
            return self._loop


def _new_loop() -> asyncio.AbstractEventLoop:
    if sys.platform == "win32":
        return asyncio.ProactorEventLoop()
    return asyncio.new_event_loop()


@dataclass(eq=False)
class Warm:
    key: Hashable
    stack: contextlib.AsyncExitStack = field(default_factory=contextlib.AsyncExitStack)
    session: Any = None
    guard: Any = None
    on_challenge: Callable[[int], None] | None = None
    busy: bool = True
    uses: int = 0
    used_at: float = field(default_factory=time.monotonic)

    def record_challenge(self, ms: int) -> None:
        if self.on_challenge is not None:
            self.on_challenge(ms)


Opener = Callable[[Warm], Awaitable[None]]


class WarmPool:
    def __init__(self, cap: Callable[[], int], idle_s: Callable[[], float]) -> None:
        self._cap = cap
        self._idle_s = idle_s
        self._browsers: dict[str, Warm] = {}
        self._closing: dict[str, asyncio.Future[None]] = {}

    async def lease(self, host: str, key: Hashable, open_browser: Opener) -> Warm:
        await self._settle(host)
        warm = self._browsers.get(host)
        if warm is not None and warm.key != key:
            await self.discard(host)
            warm = None
        if warm is None:
            await self._make_room()
            warm = await self._open(host, key, open_browser)
        warm.busy = True
        warm.uses += 1
        return warm

    def release(self, host: str, warm: Warm) -> None:
        warm.busy = False
        warm.used_at = time.monotonic()
        loop = asyncio.get_running_loop()
        loop.call_later(self._idle_s(), self._expire, host, warm, warm.uses)

    def discard_soon(self, host: str) -> None:
        warm = self._browsers.pop(host, None)
        if warm is not None:
            self._closing[host] = asyncio.ensure_future(self._close(host, warm))

    async def discard(self, host: str) -> None:
        self.discard_soon(host)
        await self._settle(host)

    async def close_all(self) -> None:
        for host in list(self._browsers):
            self.discard_soon(host)
        for host in list(self._closing):
            await self._settle(host)

    async def _open(self, host: str, key: Hashable, open_browser: Opener) -> Warm:
        warm = Warm(key=key)
        self._browsers[host] = warm
        try:
            await open_browser(warm)
        except BaseException:
            if self._browsers.get(host) is warm:
                del self._browsers[host]
            with contextlib.suppress(Exception):
                await warm.stack.aclose()
            raise
        return warm

    async def _make_room(self) -> None:
        while len(self._browsers) >= self._cap():
            idle = [(warm.used_at, host) for host, warm in self._browsers.items() if not warm.busy]
            if not idle:
                return
            await self.discard(min(idle)[1])

    def _expire(self, host: str, warm: Warm, uses: int) -> None:
        if self._browsers.get(host) is warm and not warm.busy and warm.uses == uses:
            self.discard_soon(host)

    async def _settle(self, host: str) -> None:
        closing = self._closing.get(host)
        if closing is not None:
            await asyncio.shield(closing)

    async def _close(self, host: str, warm: Warm) -> None:
        try:
            with contextlib.suppress(Exception):
                await asyncio.wait_for(warm.stack.aclose(), _CLOSE_TIMEOUT_S)
        finally:
            self._closing.pop(host, None)
