"""The browser tier: /render on Scrapling's `AsyncStealthySession`.

Scrapling 0.5 has no plain (non-stealth) browser, so its session is always used
(docs/adr/0001-scrapling.md). What stays opt-in is behaviour a site would notice: `stealth`
adds canvas noise (headless only), a WebRTC lock and a search referer, and `solve_cloudflare`
clicks through a challenge. Neither is ever turned on here by default.

With Google Chrome installed the browser is headed real Chrome, window off-screen, one
persistent profile per host, nothing injected (`chrome.py`). Otherwise it runs on the
Chromium Helix stages for Playwright, headless, with the caller's identity applied. A
headless render gets its own browser and closes it; a headed one keeps its host's profile
(cookies, storage) for the next, and renders of one host take turns. A headed browser stays
open for its host's next render until it sits idle (`warm.py`, docs/specs/warm-browser.md).

Security: unless the operator allowed private addresses, every connection the browser
makes goes through `GuardProxy`, which applies `/fetch`'s rule (resolve once, refuse any
private answer, connect to the checked addresses) to the page, each redirect hop and every
subresource. The page host is checked before a browser starts, and the final URL again
after it stops.

Error text follows the /fetch contract: the API classifies it by substring.
"""

from __future__ import annotations

import asyncio
import contextlib
import os
import sys
import time
from collections.abc import Awaitable, Callable, Coroutine
from pathlib import Path
from typing import Any

from helix_scrape.chrome import (
    challenge_budget_ms,
    chrome_candidates,
    chromium_path,
    find_chrome,
    headed_enabled,
    headed_options,
    max_renders,
    profile_dir,
    profile_lock,
    scrapling_flags,
    slot_gate,
    with_challenge_budget,
)
from helix_scrape.fetcher import _is_literal, _parse, max_body_bytes
from helix_scrape.guard import is_private_host, lookup_public
from helix_scrape.guard_proxy import GuardProxy, Lookup
from helix_scrape.identity import present, session_options
from helix_scrape.models import RenderRequest, RenderResponse
from helix_scrape.render_record import (
    PRIVATE,
    REDIRECTED_PRIVATE,
    LastDocument,
    authority,
    cookie_param,
    describe_error,
    ended_somewhere_refused,
)
from helix_scrape.warm import BrowserLoop, Warm, WarmPool, warm_idle_s

# Replaced by tests; the guard resolves through it.
LOOKUP: Lookup = lookup_public

# Seconds past the deadline before the caller stops waiting on a browser that will not close.
_CLOSE_GRACE_S = 5

BROWSERS = BrowserLoop()
_POOL = WarmPool(cap=max_renders, idle_s=warm_idle_s)


def _session_class() -> Any:
    from scrapling.fetchers import AsyncStealthySession

    return AsyncStealthySession


def _chrome_path() -> str | None:
    return find_chrome(chrome_candidates(os.environ, sys.platform))


def _page_setup(req: RenderRequest, last: LastDocument, add_cookies: bool = False) -> Any:
    async def setup(page: Any) -> None:
        await last.setup(page)
        if add_cookies and req.cookies:
            await page.context.add_cookies([cookie_param(c, req.url) for c in req.cookies])
        if req.identity is None:
            return
        try:
            last.identity_session = await present(page, req.identity)
        except Exception:
            # The browser's own identity goes out instead; `profile_used` stays absent, as the
            # pool reports a profile it could not apply.
            return
        last.profile_used = req.identity.id

    return setup


def _browser_kind(req: RenderRequest, profile: Path | None, block_webrtc: bool) -> dict[str, Any]:
    if profile is not None:
        headed = headed_options(profile, scrapling_flags(), block_webrtc=block_webrtc)
        return {**headed, "hide_canvas": False}
    return {
        **(session_options(req.identity) if req.identity else {}),
        "executable_path": chromium_path(),
        "headless": True,
        "hide_canvas": req.stealth,
    }


def _launch_options(
    req: RenderRequest, guard: GuardProxy | None, profile: Path | None
) -> dict[str, Any]:
    # WebRTC's STUN is UDP, which no HTTP proxy carries: unlocked, a page reaches
    # loopback and LAN around the guard and shows the real address behind a proxy.
    block_webrtc = req.stealth or guard is not None or bool(req.proxy)
    return {
        **_browser_kind(req, profile, block_webrtc),
        "retries": 1,
        "block_webrtc": block_webrtc,
        "block_ads": req.block_ads,
        "proxy": guard.url if guard else req.proxy,
    }


def _fetch_options(req: RenderRequest, last: LastDocument, add_cookies: bool) -> dict[str, Any]:
    return {
        "page_setup": _page_setup(req, last, add_cookies),
        "timeout": req.timeout_ms,
        "wait": req.wait_ms,
        "wait_selector": req.wait_selector,
        "network_idle": req.network_idle,
        "solve_cloudflare": req.solve_cloudflare,
        "google_search": req.stealth,
        "disable_resources": req.disable_resources,
        "extra_headers": req.headers,
    }


def _session_options(
    req: RenderRequest, last: LastDocument, profile: Path | None
) -> dict[str, Any]:
    return {
        **_launch_options(req, last.guard, profile),
        **_fetch_options(req, last, add_cookies=False),
        "cookies": [cookie_param(c, req.url) for c in req.cookies],
    }


def _to_response(
    page: Any, req: RenderRequest, last: LastDocument, started: float
) -> RenderResponse:
    def elapsed() -> int:
        return int((time.monotonic() - started) * 1000)

    final_url = str(page.url)
    guard = last.guard
    if ended_somewhere_refused(final_url, req, guard):
        return RenderResponse.failure(REDIRECTED_PRIVATE, elapsed())
    if guard and authority(final_url) in guard.unresolved:
        return RenderResponse.failure(
            "connection failed: dns error: name did not resolve", elapsed()
        )

    body = str(page.html_content)
    cap = max_body_bytes()
    if len(body.encode("utf-8")) > cap:
        return RenderResponse.failure(f"body exceeds {cap} bytes", elapsed())
    return RenderResponse(
        success=True,
        status=int(page.status),
        headers=last.headers
        if last.headers is not None
        else {str(k).lower(): str(v) for k, v in dict(page.headers).items()},
        body=body,
        final_url=final_url,
        cookies=[dict(c) for c in page.cookies or ()],
        profile_used=last.profile_used,
        challenge_ms=last.challenge_ms,
        timing_ms=elapsed(),
    )


async def _browse(
    req: RenderRequest, last: LastDocument, started: float, profile: Path | None
) -> RenderResponse:
    session_class = _session_class()
    if req.solve_cloudflare:
        session_class = with_challenge_budget(
            session_class, challenge_budget_ms(os.environ), last.record_challenge
        )
    async with session_class(**_session_options(req, last, profile)) as session:
        page = await session.fetch(req.url)
    return _to_response(page, req, last, started)


async def _within_deadline(
    work: Coroutine[Any, Any, RenderResponse],
    req: RenderRequest,
    started: float,
    last: LastDocument,
) -> RenderResponse:
    remaining_s = req.timeout_ms / 1000 - (time.monotonic() - started)
    try:
        return await asyncio.wait_for(work, max(remaining_s, 0.001))
    except TimeoutError:
        error = f"timeout after {req.timeout_ms}ms"
        if req.solve_cloudflare:
            error += " (the Cloudflare challenge was not solved in time)"
        failed = RenderResponse.failure(error, int((time.monotonic() - started) * 1000))
        failed.challenge_ms = last.challenge_ms
        return failed
    except Exception as error:
        failed = RenderResponse.failure(describe_error(error, req, last), 0)
        failed.timing_ms = int((time.monotonic() - started) * 1000)
        failed.challenge_ms = last.challenge_ms
        return failed


async def _render_in_loop(
    req: RenderRequest, started: float, profile: Path | None
) -> RenderResponse:
    last = LastDocument()
    async with contextlib.AsyncExitStack() as stack:
        if not (req.allow_private or req.proxy):
            last.guard = await stack.enter_async_context(GuardProxy(lookup=LOOKUP))
        return await _within_deadline(_browse(req, last, started, profile), req, started, last)
    raise AssertionError("unreachable")  # pragma: no cover


def _render_in_thread(req: RenderRequest, started: float, profile: Path | None) -> RenderResponse:
    """A browser needs subprocess pipes, which the Selector loop uvicorn runs on Windows
    lacks (curl_cffi needs that loop), so each render gets a Proactor loop of its own."""
    if sys.platform == "win32":
        return asyncio.run(
            _render_in_loop(req, started, profile), loop_factory=asyncio.ProactorEventLoop
        )
    return asyncio.run(_render_in_loop(req, started, profile))


def _warm_key(req: RenderRequest, profile: Path) -> tuple[object, ...]:
    return (str(profile), req.allow_private, req.proxy, req.stealth, req.block_ads)


def _warm_opener(req: RenderRequest, profile: Path) -> Callable[[Warm], Awaitable[None]]:
    async def open_browser(warm: Warm) -> None:
        if not (req.allow_private or req.proxy):
            warm.guard = await warm.stack.enter_async_context(GuardProxy(lookup=LOOKUP))
        session_class = with_challenge_budget(
            _session_class(), challenge_budget_ms(os.environ), warm.record_challenge
        )
        launch = session_class(**_launch_options(req, warm.guard, profile))
        warm.session = await warm.stack.enter_async_context(launch)

    return open_browser


async def _browse_warm(
    req: RenderRequest, last: LastDocument, started: float, profile: Path, host: str
) -> RenderResponse:
    warm = await _POOL.lease(host, _warm_key(req, profile), _warm_opener(req, profile))
    last.guard = warm.guard
    if warm.guard is not None:
        warm.guard.refused.clear()
        warm.guard.unresolved.clear()
    warm.on_challenge = last.record_challenge if req.solve_cloudflare else None
    try:
        page = await warm.session.fetch(req.url, **_fetch_options(req, last, add_cookies=True))
        await warm.session.close_pages()
    except BaseException:
        _POOL.discard_soon(host)
        raise
    _POOL.release(host, warm)
    return _to_response(page, req, last, started)


async def _render_warm(
    req: RenderRequest, started: float, profile: Path, host: str
) -> RenderResponse:
    last = LastDocument()
    return await _within_deadline(
        _browse_warm(req, last, started, profile, host), req, started, last
    )


async def close_warm_browsers() -> None:
    if BROWSERS.started:
        await asyncio.wrap_future(BROWSERS.submit(_POOL.close_all()))


async def render(req: RenderRequest) -> RenderResponse:
    started = time.monotonic()

    def elapsed() -> int:
        return int((time.monotonic() - started) * 1000)

    try:
        parts = _parse(req.url)
    except ValueError as error:
        return RenderResponse.failure(f"invalid url: {error}", elapsed())
    host = parts.hostname or ""
    if not req.allow_private:
        if is_private_host(host):
            return RenderResponse.failure(PRIVATE, elapsed())
        # Checked before a browser starts; the guard proxy checks it again on connect.
        if not req.proxy and not _is_literal(host):
            port = parts.port or (443 if parts.scheme == "https" else 80)
            try:
                await LOOKUP(host, port)
            except ValueError as error:
                return RenderResponse.failure(f"{PRIVATE} ({error})", elapsed())
            except ConnectionError as error:
                return RenderResponse.failure(f"connection failed: {error}", elapsed())

    def remaining_s() -> float:
        return req.timeout_ms / 1000 - (time.monotonic() - started)

    waiting = f"timeout after {req.timeout_ms}ms (waiting for a free browser)"
    profile: Path | None = None
    host_lock: asyncio.Lock | None = None
    if headed_enabled(os.environ, sys.platform, _chrome_path()):
        profile = profile_dir(host, os.environ)
        req = req.model_copy(update={"identity": None})
        host_lock = profile_lock(host)
        try:
            await asyncio.wait_for(host_lock.acquire(), max(remaining_s(), 0.001))
        except TimeoutError:
            return RenderResponse.failure(waiting, elapsed())

    def unlock(_: object = None) -> None:
        if host_lock is not None:
            host_lock.release()

    gate = slot_gate()
    try:
        await asyncio.wait_for(gate.acquire(), max(remaining_s(), 0.001))
    except BaseException as error:
        unlock()
        if isinstance(error, TimeoutError):
            return RenderResponse.failure(waiting, elapsed())
        raise
    # The slot is freed when the thread ends or, for a browser that will not close, once the
    # grace past the deadline is spent; two hung renders used to lock /render until a restart.
    # The host's profile stays locked until the thread ends: a browser may still hold it.
    released = False

    def free(_: object = None) -> None:
        nonlocal released
        if not released:
            released = True
            gate.release()

    work: asyncio.Future[RenderResponse]
    if profile is not None and warm_idle_s() > 0:
        work = asyncio.wrap_future(BROWSERS.submit(_render_warm(req, started, profile, host)))
    else:
        work = asyncio.ensure_future(asyncio.to_thread(_render_in_thread, req, started, profile))
    work.add_done_callback(free)
    work.add_done_callback(unlock)
    try:
        return await asyncio.wait_for(asyncio.shield(work), remaining_s() + _CLOSE_GRACE_S)
    except TimeoutError:
        free()
        return RenderResponse.failure(f"timeout after {req.timeout_ms}ms", elapsed())
