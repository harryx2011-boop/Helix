"""WarmPool and BrowserLoop: warm browsers for /render (docs/specs/warm-browser.md)."""

from __future__ import annotations

import asyncio
import contextlib
import threading
from collections.abc import Awaitable, Callable

from helix_scrape.warm import BrowserLoop, Warm, WarmPool, warm_idle_s


def test_the_idle_setting_defaults_to_two_minutes_and_zero_turns_it_off() -> None:
    assert warm_idle_s({}) == 120
    assert warm_idle_s({"HELIX_SCRAPE_WARM_IDLE_S": "0"}) == 0
    assert warm_idle_s({"HELIX_SCRAPE_WARM_IDLE_S": "-5"}) == 0
    assert warm_idle_s({"HELIX_SCRAPE_WARM_IDLE_S": "soon"}) == 120
    assert warm_idle_s({"HELIX_SCRAPE_WARM_IDLE_S": "2.5"}) == 2.5


def test_the_browser_loop_runs_work_on_its_own_thread() -> None:
    loop = BrowserLoop()
    assert not loop.started

    async def where() -> str:
        return threading.current_thread().name

    assert loop.run(where(), timeout_s=5) != threading.current_thread().name
    assert loop.started


def _opener(name: str, events: list[str]) -> Callable[[Warm], Awaitable[None]]:
    async def open_browser(warm: Warm) -> None:
        events.append(f"open {name}")

        async def close() -> None:
            await asyncio.sleep(0.1)
            events.append(f"closed {name}")

        warm.stack.push_async_callback(close)

    return open_browser


async def test_s45_a_new_browser_opens_only_after_the_old_one_for_its_host_closed() -> None:
    events: list[str] = []
    pool = WarmPool(cap=lambda: 2, idle_s=lambda: 60)
    await pool.lease("host", "a", _opener("a", events))
    pool.discard_soon("host")
    await pool.lease("host", "a", _opener("b", events))
    assert events == ["open a", "closed a", "open b"]
    await pool.close_all()
    assert events[-1] == "closed b"


async def test_a_browser_that_fails_to_open_is_not_kept() -> None:
    pool = WarmPool(cap=lambda: 2, idle_s=lambda: 60)

    async def broken(warm: Warm) -> None:
        raise RuntimeError("chrome did not start")

    with contextlib.suppress(RuntimeError):
        await pool.lease("host", "a", broken)
    events: list[str] = []
    await pool.lease("host", "a", _opener("a", events))
    assert events == ["open a"]
    await pool.close_all()
