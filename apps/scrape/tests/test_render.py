"""/render: the browser rung on Scrapling's patched Chromium.

Most tests swap the browser session for a recorder, so they check what is asked of the
browser without launching one. The `browser` tests at the end drive the real Chromium and
are skipped when none is installed.
"""

from __future__ import annotations

import asyncio
import http.server
import threading
import time
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, ClassVar

import pytest

from helix_scrape import render as render_module
from helix_scrape.chrome import max_renders
from helix_scrape.models import RenderIdentity, RenderRequest, RenderResponse, Screen
from helix_scrape.render import chromium_path, close_warm_browsers, render
from helix_scrape.warm import WarmPool, warm_idle_s


@dataclass
class _Page:
    status: int = 200
    headers: dict[str, str] = field(default_factory=lambda: {"content-type": "text/html"})
    html_content: str = "<html><body>rendered</body></html>"
    url: str = "https://example.com/"
    cookies: tuple[dict[str, Any], ...] = ()


class _Recorder:
    """Stands in for AsyncStealthySession and keeps the options it was opened with."""

    opened: ClassVar[list[dict[str, Any]]] = []
    fetched: ClassVar[list[dict[str, Any]]] = []
    closed: ClassVar[list[str]] = []
    page = _Page()
    delay_s = 0.0
    error: Exception | None = None

    # Document responses the fake page emits, in order (redirects and a solved challenge
    # load more than one).
    documents: ClassVar[list[dict[str, str]]] = []
    # Main-frame navigations the fake page emits as requests (the first URL, then hops).
    navigations: ClassVar[list[str]] = []
    # host:port the fake browser opens through the guard proxy (CONNECT), page or not.
    connects: ClassVar[list[str]] = []
    # Sessions fetching at once, and the most there ever were.
    active = 0
    peak = 0
    _lock = threading.Lock()

    def __init__(self, **kwargs: Any) -> None:
        _Recorder.opened.append(kwargs)
        self._kwargs = kwargs

    async def __aenter__(self) -> _Recorder:
        return self

    async def __aexit__(self, *_: object) -> None:
        _Recorder.closed.append(str(self._kwargs.get("user_data_dir", "")))

    async def close_pages(self) -> None:
        return None

    async def fetch(self, url: str, **options: Any) -> _Page:
        _Recorder.fetched.append(options)
        options = {**self._kwargs, **options}
        with _Recorder._lock:
            _Recorder.active += 1
            _Recorder.peak = max(_Recorder.peak, _Recorder.active)
        try:
            if self.delay_s:
                await asyncio.sleep(self.delay_s)
        finally:
            with _Recorder._lock:
                _Recorder.active -= 1
        fake = _FakeBrowserPage()
        setup = options.get("page_setup")
        if setup is not None:
            await setup(fake)
        for target in self.navigations:
            fake.emit("request", _FakeRequest(fake.main_frame, target))
        for authority in self.connects:
            await _connect_through(self._kwargs["proxy"], authority)
        if self.error:
            raise self.error
        for headers in self.documents:
            fake.emit("response", _FakeResponse(fake.main_frame, headers))
        return self.page


async def _connect_through(proxy: str, authority: str) -> None:
    host, _, port = proxy.removeprefix("http://").rpartition(":")
    reader, writer = await asyncio.open_connection(host, int(port))
    writer.write(f"CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\n\r\n".encode())
    await writer.drain()
    await reader.read()
    writer.close()


class _FakeRequest:
    resource_type = "document"

    def __init__(self, frame: object, url: str) -> None:
        self.frame = frame
        self.url = url

    def is_navigation_request(self) -> bool:
        return True


class _FakeResponse:
    def __init__(self, frame: object, headers: dict[str, str]) -> None:
        self.frame = frame
        self.headers = headers
        self.request = type("R", (), {"resource_type": "document"})()


class _FakeContext:
    added: ClassVar[list[dict[str, Any]]] = []

    async def add_cookies(self, cookies: list[dict[str, Any]]) -> None:
        _FakeContext.added.extend(cookies)


class _FakeBrowserPage:
    def __init__(self) -> None:
        self.main_frame = object()
        self.context = _FakeContext()
        self._handlers: dict[str, list[Any]] = {}

    def on(self, event: str, handler: Any) -> None:
        self._handlers.setdefault(event, []).append(handler)

    def emit(self, event: str, payload: object) -> None:
        for handler in self._handlers.get(event, []):
            handler(payload)


@pytest.fixture
def recorder(monkeypatch: pytest.MonkeyPatch) -> Iterator[type[_Recorder]]:
    _Recorder.opened = []
    _Recorder.fetched = []
    _Recorder.closed = []
    _FakeContext.added = []
    _Recorder.page = _Page()
    _Recorder.delay_s = 0.0
    _Recorder.error = None
    _Recorder.documents = []
    _Recorder.navigations = []
    _Recorder.connects = []
    _Recorder.active = 0
    _Recorder.peak = 0
    monkeypatch.setattr(render_module, "_session_class", lambda: _Recorder)

    async def public(host: str, port: int) -> list[str]:
        return ["93.184.215.14"]

    monkeypatch.setattr(render_module, "LOOKUP", public)
    yield _Recorder


# --- the private-address guard -------------------------------------------------------


@pytest.mark.parametrize(
    "url", ["http://127.0.0.1:8080/", "http://localhost/admin", "http://[::1]/", "http://10.1.2.3/"]
)
async def test_a_private_page_host_is_refused_before_a_browser_starts(
    recorder: type[_Recorder], url: str
) -> None:
    result = await render(RenderRequest(url=url))
    assert not result.success
    assert result.error == "private or local address, which this instance does not fetch"
    assert recorder.opened == []


async def test_a_name_that_resolves_privately_is_refused_before_a_browser_starts(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    async def private(host: str, port: int) -> list[str]:
        raise ValueError("resolves to a private or local address (192.168.0.4)")

    monkeypatch.setattr(render_module, "LOOKUP", private)
    result = await render(RenderRequest(url="https://intranet.example/"))
    assert not result.success
    assert result.error is not None and "private or local address" in result.error
    assert recorder.opened == []


async def test_every_browser_connection_goes_through_the_guard(recorder: type[_Recorder]) -> None:
    await render(RenderRequest(url="https://example.com/"))
    proxy = recorder.opened[0]["proxy"]
    assert proxy.startswith("http://127.0.0.1:")


async def test_a_page_that_ends_on_a_refused_host_is_a_failure(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    recorder.page = _Page(url="http://localhost:9/secret", html_content="<p>secret</p>")
    result = await render(RenderRequest(url="https://example.com/"))
    assert not result.success
    assert result.error == "request failed: redirected to a private or local address"
    assert result.body is None


_TUNNEL_FAILED = RuntimeError(
    "Page.goto: net::ERR_TUNNEL_CONNECTION_FAILED at https://example.com/"
)


async def test_a_refused_subresource_does_not_explain_an_unrelated_tunnel_failure(
    recorder: type[_Recorder],
) -> None:
    recorder.navigations = ["https://example.com/"]
    recorder.connects = ["localhost:443"]  # an image or script the guard refused
    recorder.error = _TUNNEL_FAILED
    result = await render(RenderRequest(url="https://example.com/"))
    assert result.error == "connection failed: net::ERR_TUNNEL_CONNECTION_FAILED"


async def test_a_main_frame_redirect_the_guard_refused_is_named(
    recorder: type[_Recorder],
) -> None:
    recorder.navigations = ["https://example.com/", "https://localhost/admin"]
    recorder.connects = ["localhost:443"]
    recorder.error = _TUNNEL_FAILED
    result = await render(RenderRequest(url="https://example.com/"))
    assert result.error == "request failed: redirected to a private or local address"


async def test_an_unresolved_subresource_does_not_explain_an_unrelated_tunnel_failure(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    async def lookup(host: str, port: int) -> list[str]:
        if host == "cdn.invalid":
            raise ConnectionError("name did not resolve")
        return ["93.184.215.14"]

    monkeypatch.setattr(render_module, "LOOKUP", lookup)
    recorder.navigations = ["https://example.com/"]
    recorder.connects = ["cdn.invalid:443"]
    recorder.error = _TUNNEL_FAILED
    result = await render(RenderRequest(url="https://example.com/"))
    assert result.error == "connection failed: net::ERR_TUNNEL_CONNECTION_FAILED"


async def test_a_caller_proxy_is_used_as_given(recorder: type[_Recorder]) -> None:
    await render(RenderRequest(url="https://example.com/", proxy="http://proxy.example:8080"))
    assert recorder.opened[0]["proxy"] == "http://proxy.example:8080"


async def test_allow_private_runs_without_the_guard(recorder: type[_Recorder]) -> None:
    result = await render(RenderRequest(url="http://127.0.0.1:9/", allow_private=True))
    assert result.success
    assert recorder.opened[0].get("proxy") is None


# --- options ---------------------------------------------------------------------------


async def test_without_stealth_the_extra_masking_is_off(recorder: type[_Recorder]) -> None:
    await render(RenderRequest(url="https://example.com/"))
    opened = recorder.opened[0]
    assert opened["solve_cloudflare"] is False
    assert opened["hide_canvas"] is False
    assert opened["google_search"] is False


async def test_webrtc_cannot_go_around_the_guard(recorder: type[_Recorder]) -> None:
    # WebRTC sends STUN over UDP, which no HTTP proxy carries: without the lock a page
    # reaches loopback and LAN addresses the guard never sees.
    await render(RenderRequest(url="https://example.com/"))
    assert recorder.opened[0]["block_webrtc"] is True


async def test_webrtc_cannot_leak_the_real_address_behind_a_caller_proxy(
    recorder: type[_Recorder],
) -> None:
    await render(RenderRequest(url="https://example.com/", proxy="http://proxy.example:8080"))
    assert recorder.opened[0]["block_webrtc"] is True


async def test_webrtc_is_left_alone_with_no_guard_and_no_proxy(recorder: type[_Recorder]) -> None:
    await render(RenderRequest(url="http://127.0.0.1:9/", allow_private=True))
    assert recorder.opened[0]["block_webrtc"] is False


async def test_stealth_turns_on_the_extra_masking_but_not_the_solver(
    recorder: type[_Recorder],
) -> None:
    await render(RenderRequest(url="https://example.com/", stealth=True))
    opened = recorder.opened[0]
    assert opened["hide_canvas"] is True
    assert opened["block_webrtc"] is True
    assert opened["google_search"] is True
    assert opened["solve_cloudflare"] is False


async def test_the_solver_runs_only_when_asked(recorder: type[_Recorder]) -> None:
    await render(RenderRequest(url="https://example.com/", solve_cloudflare=True))
    assert recorder.opened[0]["solve_cloudflare"] is True


async def test_wait_and_resource_options_reach_the_browser(recorder: type[_Recorder]) -> None:
    await render(
        RenderRequest(
            url="https://example.com/",
            wait_ms=750,
            wait_selector="#app li",
            network_idle=True,
            block_ads=True,
            disable_resources=True,
            headers={"Accept-Language": "de-DE"},
            timeout_ms=12_000,
        )
    )
    opened = recorder.opened[0]
    assert opened["wait"] == 750
    assert opened["wait_selector"] == "#app li"
    assert opened["network_idle"] is True
    assert opened["block_ads"] is True
    assert opened["disable_resources"] is True
    assert opened["extra_headers"] == {"Accept-Language": "de-DE"}
    assert opened["timeout"] <= 12_000


async def test_cookies_go_in_and_come_back_out(recorder: type[_Recorder]) -> None:
    recorder.page = _Page(
        cookies=({"name": "cf_clearance", "value": "abc", "domain": ".example.com", "path": "/"},)
    )
    result = await render(
        RenderRequest(
            url="https://example.com/",
            cookies=[{"name": "session", "value": "s1"}],
        )
    )
    sent = recorder.opened[0]["cookies"]
    assert sent == [{"name": "session", "value": "s1", "url": "https://example.com/"}]
    assert result.cookies[0]["name"] == "cf_clearance"


async def test_a_rendered_page_comes_back_in_the_fetch_shape(recorder: type[_Recorder]) -> None:
    result = await render(RenderRequest(url="https://example.com/"))
    assert result.success
    assert result.status == 200
    assert result.body == "<html><body>rendered</body></html>"
    assert result.final_url == "https://example.com/"
    assert result.headers["content-type"] == "text/html"


async def test_headers_come_from_the_page_that_was_returned(recorder: type[_Recorder]) -> None:
    # Scrapling reports the first response's headers with the last one's status: after a
    # solved challenge that pairs the 403's cf-mitigated header with a 200, which the API
    # then reads as a challenge.
    recorder.page = _Page(headers={"cf-mitigated": "challenge", "content-type": "text/html"})
    recorder.documents = [
        {"cf-mitigated": "challenge", "content-type": "text/html"},
        {"content-type": "text/html; charset=utf-8", "etag": "abc"},
    ]
    result = await render(RenderRequest(url="https://example.com/", solve_cloudflare=True))
    assert "cf-mitigated" not in result.headers
    assert result.headers["etag"] == "abc"


# --- a caller's profile ----------------------------------------------------------------


def _profile() -> RenderIdentity:
    return RenderIdentity(
        id="chrome-137",
        user_agent="UA-137",
        accept_language="en-GB,en;q=0.9",
        timezone="Europe/London",
        init_script="window.__helix = 1;",
    )


async def test_a_profile_identity_reaches_the_browser_and_is_reported(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    presented: list[str] = []

    async def present(page: object, identity: RenderIdentity) -> object:
        presented.append(identity.id)
        return object()

    monkeypatch.setattr(render_module, "present", present)
    result = await render(RenderRequest(url="https://example.com/", identity=_profile()))
    assert result.success
    assert result.profile_used == "chrome-137"
    assert presented == ["chrome-137"]
    options = recorder.opened[0]
    assert options["useragent"] == "UA-137"
    assert options["locale"] == "en-GB"
    assert options["timezone_id"] == "Europe/London"


async def test_without_a_profile_no_identity_is_claimed(recorder: type[_Recorder]) -> None:
    result = await render(RenderRequest(url="https://example.com/"))
    assert result.profile_used is None
    assert "useragent" not in recorder.opened[0]


async def test_a_profile_that_could_not_be_presented_is_not_reported(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    async def present(page: object, identity: RenderIdentity) -> object:
        raise RuntimeError("no CDP session")

    monkeypatch.setattr(render_module, "present", present)
    result = await render(RenderRequest(url="https://example.com/", identity=_profile()))
    assert result.profile_used is None


# --- browser slots ---------------------------------------------------------------------


def test_a_closed_loops_browser_gate_is_freed(monkeypatch: pytest.MonkeyPatch) -> None:
    import gc
    import weakref

    monkeypatch.setenv("HELIX_SCRAPE_MAX_RENDERS", "1")

    async def gate() -> asyncio.Semaphore:
        # A wait binds the semaphore to its loop (`_loop`), the reference that kept it alive.
        slots = render_module.slot_gate()
        await slots.acquire()
        waiter = asyncio.ensure_future(slots.acquire())
        await asyncio.sleep(0)
        slots.release()
        await waiter
        slots.release()
        return slots

    gates = []
    for _ in range(3):
        loop = asyncio.new_event_loop()
        gates.append(weakref.ref(loop.run_until_complete(gate())))
        loop.close()
    del loop
    gc.collect()
    assert [g() for g in gates] == [None, None, None]


async def test_renders_waiting_for_a_browser_hold_no_worker_thread(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    # /fetch resolves names on the default executor (loop.getaddrinfo); renders queued for a
    # browser must not use up its threads while they wait.
    monkeypatch.setenv("HELIX_SCRAPE_MAX_RENDERS", "2")
    loop = asyncio.get_running_loop()
    loop.set_default_executor(ThreadPoolExecutor(max_workers=3))
    recorder.delay_s = 1.0
    renders = [
        asyncio.create_task(render(RenderRequest(url="https://example.com/"))) for _ in range(4)
    ]
    await asyncio.sleep(0.2)
    try:
        assert await asyncio.wait_for(asyncio.to_thread(lambda: "resolved"), 0.5) == "resolved"
    finally:
        await asyncio.gather(*renders)


async def test_no_more_browsers_run_than_the_cap(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HELIX_SCRAPE_MAX_RENDERS", "2")
    recorder.delay_s = 0.3
    results = await asyncio.gather(
        *(render(RenderRequest(url="https://example.com/")) for _ in range(5))
    )
    assert all(r.success for r in results)
    assert recorder.peak == 2


async def test_a_render_that_never_gets_a_browser_times_out(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HELIX_SCRAPE_MAX_RENDERS", "2")
    recorder.delay_s = 2.0
    busy = [
        asyncio.create_task(render(RenderRequest(url="https://example.com/"))) for _ in range(2)
    ]
    await asyncio.sleep(0.2)
    result = await render(RenderRequest(url="https://example.com/", timeout_ms=300))
    await asyncio.gather(*busy)
    assert result.error == "timeout after 300ms (waiting for a free browser)"


async def test_s5_a_browser_that_never_closes_frees_its_slot_after_the_grace(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    # Two hung renders used to lock /render until a restart (audit 2026-11-11).
    monkeypatch.setenv("HELIX_SCRAPE_MAX_RENDERS", "1")
    monkeypatch.setattr(render_module, "_CLOSE_GRACE_S", 0.2)
    unstick = threading.Event()
    hung = {"left": 1}

    class _Stuck(_Recorder):
        async def fetch(self, url: str, **options: Any) -> _Page:
            if hung["left"]:
                await asyncio.sleep(10)
            return await super().fetch(url, **options)

        async def __aexit__(self, *_: object) -> None:
            if hung["left"]:
                hung["left"] = 0
                unstick.wait(10)

    monkeypatch.setattr(render_module, "_session_class", lambda: _Stuck)
    try:
        first = await render(RenderRequest(url="https://example.com/", timeout_ms=300))
        assert first.error == "timeout after 300ms"
        second = await render(RenderRequest(url="https://example.com/", timeout_ms=2_000))
        assert second.success, second.error
    finally:
        unstick.set()


@pytest.fixture(autouse=True)
def _headless_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HELIX_SCRAPE_HEADED", "0")


@pytest.fixture(autouse=True)
def _fresh_warm_pool(monkeypatch: pytest.MonkeyPatch) -> Iterator[WarmPool]:
    pool = WarmPool(cap=max_renders, idle_s=warm_idle_s)
    monkeypatch.setattr(render_module, "_POOL", pool)
    yield pool
    render_module.BROWSERS.run(pool.close_all(), timeout_s=10)


@pytest.fixture
def headed(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Path:
    monkeypatch.delenv("HELIX_SCRAPE_HEADED")
    monkeypatch.setenv("DISPLAY", ":0")
    monkeypatch.setenv("HELIX_SCRAPE_PROFILE_DIR", str(tmp_path))
    monkeypatch.setattr(render_module, "_chrome_path", lambda: "C:/chrome/chrome.exe")
    return tmp_path


async def test_s6_headed_chrome_is_real_chrome_off_screen_on_a_host_profile(
    recorder: type[_Recorder], headed: Path
) -> None:
    result = await render(RenderRequest(url="https://shop.example.com/a"))
    assert result.success, result.error
    options = recorder.opened[0]
    assert options["real_chrome"] is True
    assert options["headless"] is False
    assert "executable_path" not in options
    assert options["user_data_dir"] == str(headed / "shop.example.com")
    assert "--window-position=-32000,-32000" in options["additional_args"]["args"]
    assert options["hide_canvas"] is False


async def test_s6_headed_chrome_injects_no_identity(
    recorder: type[_Recorder], headed: Path
) -> None:
    result = await render(RenderRequest(url="https://example.com/", identity=_profile()))
    assert result.profile_used is None
    options = recorder.opened[0]
    for key in ("useragent", "locale", "timezone_id", "init_script"):
        assert key not in options


async def test_s6_headed_chrome_keeps_the_guard_and_the_webrtc_lock(
    recorder: type[_Recorder], headed: Path
) -> None:
    await render(RenderRequest(url="https://example.com/"))
    options = recorder.opened[0]
    assert options["proxy"].startswith("http://127.0.0.1:")
    assert options["block_webrtc"] is True
    assert "--force-webrtc-ip-handling-policy" in options["additional_args"]["args"]


async def test_s7_without_chrome_the_headless_staged_chromium_and_identity_remain(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("HELIX_SCRAPE_HEADED")
    monkeypatch.setattr(render_module, "_chrome_path", lambda: None)
    result = await render(RenderRequest(url="https://example.com/", identity=_profile()))
    options = recorder.opened[0]
    assert options["headless"] is True
    assert "real_chrome" not in options and "user_data_dir" not in options
    assert options["useragent"] == "UA-137"
    assert result.success, result.error


async def test_s8_renders_of_one_host_wait_for_each_other_and_other_hosts_run_alongside(
    recorder: type[_Recorder], headed: Path
) -> None:
    recorder.delay_s = 0.3
    await asyncio.gather(
        render(RenderRequest(url="https://same.example/a")),
        render(RenderRequest(url="https://same.example/b")),
    )
    assert recorder.peak == 1
    recorder.peak = 0
    await asyncio.gather(
        render(RenderRequest(url="https://one.example/")),
        render(RenderRequest(url="https://two.example/")),
    )
    assert recorder.peak == 2


async def test_s8_a_render_stuck_behind_its_host_times_out_and_frees_the_host_for_later(
    recorder: type[_Recorder], headed: Path
) -> None:
    recorder.delay_s = 0.6
    first, second = await asyncio.gather(
        render(RenderRequest(url="https://same.example/a", timeout_ms=5_000)),
        render(RenderRequest(url="https://same.example/b", timeout_ms=300)),
    )
    assert first.success
    assert second.error == "timeout after 300ms (waiting for a free browser)"
    recorder.delay_s = 0
    assert (await render(RenderRequest(url="https://same.example/c"))).success


class _Solving(_Recorder):
    nap = 5.0

    async def _cloudflare_solver(self, page: object, _attempts: int = 0) -> None:
        await asyncio.sleep(self.nap)

    async def fetch(self, url: str, **options: Any) -> _Page:
        if {**self._kwargs, **options}["solve_cloudflare"]:
            await self._cloudflare_solver(object())
        return await super().fetch(url, **options)


async def test_s9_a_challenge_that_is_not_solved_in_the_budget_fails_with_the_time_spent(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    import re

    monkeypatch.setenv("HELIX_SCRAPE_CHALLENGE_BUDGET_MS", "250")
    monkeypatch.setattr(render_module, "_session_class", lambda: _Solving)
    result = await render(
        RenderRequest(url="https://example.com/", solve_cloudflare=True, timeout_ms=10_000)
    )
    assert not result.success
    match = re.fullmatch(r"challenge: not solved within (\d+)ms", result.error or "")
    assert match, result.error
    assert result.challenge_ms == int(match.group(1)) >= 250
    assert result.timing_ms < 3_000


async def test_s9_a_solved_challenge_reports_the_time_it_took(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(_Solving, "nap", 0.05)
    monkeypatch.setattr(render_module, "_session_class", lambda: _Solving)
    result = await render(RenderRequest(url="https://example.com/", solve_cloudflare=True))
    assert result.success, result.error
    assert result.challenge_ms is not None and 40 <= result.challenge_ms < 2_000


async def test_s9_no_challenge_time_is_reported_when_solving_was_not_asked(
    recorder: type[_Recorder], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(render_module, "_session_class", lambda: _Solving)
    result = await render(RenderRequest(url="https://example.com/"))
    assert result.success, result.error
    assert result.challenge_ms is None


# --- deadline and errors ---------------------------------------------------------------


async def test_the_deadline_is_hard_even_while_the_solver_runs(recorder: type[_Recorder]) -> None:
    recorder.delay_s = 10
    started = time.monotonic()
    result = await render(
        RenderRequest(url="https://example.com/", solve_cloudflare=True, timeout_ms=1_000)
    )
    assert time.monotonic() - started < 4
    assert not result.success
    assert result.error is not None
    assert result.error.startswith("timeout after 1000ms")
    assert "challenge" in result.error


@pytest.mark.parametrize(
    ("raised", "expected"),
    [
        ("Page.goto: Timeout 30000ms exceeded.\nCall log:", "timeout after 30000ms"),
        ("Page.goto: net::ERR_NAME_NOT_RESOLVED at https://x.invalid/", "connection failed: dns"),
        ("Page.goto: net::ERR_SSL_PROTOCOL_ERROR at https://x/", "connection failed: net::ERR_SSL"),
    ],
)
async def test_browser_errors_keep_the_prefixes_the_api_classifies(
    recorder: type[_Recorder], raised: str, expected: str
) -> None:
    recorder.error = RuntimeError(raised)
    result = await render(RenderRequest(url="https://example.com/"))
    assert result.error is not None
    assert result.error.startswith(expected)


async def test_error_text_never_trips_the_services_down_classifier(
    recorder: type[_Recorder],
) -> None:
    recorder.error = RuntimeError("Page.goto: net::ERR_ADDRESS_UNREACHABLE (service fetch failed)")
    result = await render(RenderRequest(url="https://example.com/"))
    text = (result.error or "").lower()
    assert result.error and not any(w in text for w in ("unreachable", "service", "fetch failed"))


# --- finding Chromium ------------------------------------------------------------------


def test_the_newest_staged_chromium_is_used(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    for rev in ("1234", "1248", "999"):
        exe = tmp_path / f"chromium-{rev}" / "chrome-win64" / "chrome.exe"
        exe.parent.mkdir(parents=True)
        exe.write_bytes(b"")
    (tmp_path / "chromium_headless_shell-2000").mkdir()
    monkeypatch.delenv("HELIX_CHROMIUM_PATH", raising=False)
    monkeypatch.setenv("PLAYWRIGHT_BROWSERS_PATH", str(tmp_path))
    found = chromium_path()
    assert found is not None
    assert Path(found).parts[-3] == "chromium-1248"


def test_an_explicit_chromium_path_wins(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HELIX_CHROMIUM_PATH", "C:/chrome/chrome.exe")
    assert chromium_path() == "C:/chrome/chrome.exe"


# --- the real browser ------------------------------------------------------------------

browser = pytest.mark.skipif(chromium_path() is None, reason="no staged Chromium")


class _Site(http.server.BaseHTTPRequestHandler):
    hits: ClassVar[list[str]] = []
    target = ""

    def log_message(self, *args: object) -> None:
        pass

    def do_GET(self) -> None:
        _Site.hits.append(self.path)
        if self.path == "/hop":
            self.send_response(302)
            self.send_header("location", _Site.target)
            self.end_headers()
            return
        body = (
            b"<html><body><div id=app></div><script>"
            b"document.getElementById('app').textContent='made by script'</script></body></html>"
        )
        self.send_response(200)
        self.send_header("content-type", "text/html")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


@pytest.fixture
def site() -> Iterator[int]:
    _Site.hits = []
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Site)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server.server_address[1]
    server.shutdown()


@browser
async def test_browser_a_redirect_to_a_private_address_is_never_requested(
    site: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    # public.test stands in for a public host that answers with a 302 to localhost.
    async def lookup(host: str, port: int) -> list[str]:
        if host == "public.test":
            return ["127.0.0.1"]
        raise ValueError("private or local address")

    monkeypatch.setattr(render_module, "LOOKUP", lookup)
    _Site.target = f"http://localhost:{site}/secret"
    result = await render(RenderRequest(url=f"http://public.test:{site}/hop", timeout_ms=20_000))
    assert not result.success
    assert result.error == "request failed: redirected to a private or local address"
    assert "/secret" not in _Site.hits


@browser
async def test_browser_renders_what_the_script_builds(site: int) -> None:
    result = await render(
        RenderRequest(url=f"http://127.0.0.1:{site}/page", allow_private=True, timeout_ms=20_000)
    )
    assert result.success, result.error
    assert result.body is not None and "made by script" in result.body


class _Probe(http.server.BaseHTTPRequestHandler):
    seen: ClassVar[dict[str, str]] = {}

    def log_message(self, *args: object) -> None:
        pass

    def do_GET(self) -> None:
        _Probe.seen = {k.lower(): v for k, v in self.headers.items()}
        body = (
            b"<html><body><pre id=out></pre><script>"
            b"const d = navigator.userAgentData;"
            b"document.getElementById('out').textContent = JSON.stringify({"
            b"ua: navigator.userAgent,"
            b"brands: d ? d.brands.map(b => b.brand + '/' + b.version) : null,"
            b"tz: Intl.DateTimeFormat().resolvedOptions().timeZone, screen: screen.width,"
            b"marker: window.__helix || null});"
            b"</script></body></html>"
        )
        self.send_response(200)
        self.send_header("content-type", "text/html")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


@browser
async def test_browser_presents_the_profile_to_the_server_and_the_page() -> None:
    import json
    import re

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Probe)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    ua = (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36"
    )
    try:
        result = await render(
            RenderRequest(
                url=f"http://127.0.0.1:{server.server_address[1]}/probe",
                allow_private=True,
                timeout_ms=20_000,
                identity=RenderIdentity(
                    id="chrome-137",
                    user_agent=ua,
                    accept_language="en-GB,en-US;q=0.9,en;q=0.8",
                    timezone="Europe/London",
                    screen=Screen(width=1728, height=1117),
                    init_script="window.__helix = 'set';",
                ),
            )
        )
    finally:
        server.shutdown()
    assert result.success, result.error
    assert result.profile_used == "chrome-137"
    sent = _Probe.seen
    assert sent["user-agent"] == ua
    assert sent["accept-language"] == "en-GB,en-US;q=0.9,en;q=0.8"
    assert 'v="137"' in sent["sec-ch-ua"]
    assert sent["sec-ch-ua-platform"] == '"macOS"'
    match = re.search(r"<pre id=\"?out\"?>(.*?)</pre>", result.body or "", re.S)
    assert match, (result.body or "")[:300]
    page = json.loads(match.group(1).replace("&quot;", '"'))
    assert page["ua"] == ua
    assert all(b.endswith("/137") or b.startswith("Not") for b in page["brands"])
    assert page["tz"] == "Europe/London"
    assert page["screen"] == 1728
    assert page["marker"] == "set"


def test_s9_the_response_carries_challenge_ms_only_when_there_is_one() -> None:
    assert "challenge_ms" not in RenderResponse.failure("x", 1).model_dump()
    assert "challenge_ms" not in RenderResponse.failure("x", 1).model_dump_json()
    solved = RenderResponse(success=True, challenge_ms=900)
    assert solved.model_dump()["challenge_ms"] == 900


async def _render_ok(url: str, **options: Any) -> None:
    result = await render(RenderRequest(url=url, **options))
    assert result.success, result.error


async def test_s35_renders_of_one_host_reuse_one_warm_browser(
    recorder: type[_Recorder], headed: Path
) -> None:
    await _render_ok("https://same.example/a")
    await _render_ok("https://same.example/b")
    assert len(recorder.opened) == 1
    assert recorder.closed == []


async def test_s36_a_name_an_earlier_render_could_not_resolve_is_not_blamed_later(
    recorder: type[_Recorder], headed: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def lookup(host: str, port: int) -> list[str]:
        if host == "gone.example":
            raise ConnectionError("name did not resolve")
        return ["93.184.215.14"]

    monkeypatch.setattr(render_module, "LOOKUP", lookup)
    recorder.connects = ["gone.example:443"]
    await _render_ok("https://same.example/a")
    recorder.connects = []
    recorder.navigations = ["https://gone.example/"]
    recorder.error = RuntimeError("page.goto: net::ERR_TUNNEL_CONNECTION_FAILED")
    result = await render(RenderRequest(url="https://same.example/b"))
    assert result.error == "connection failed: net::ERR_TUNNEL_CONNECTION_FAILED"
    assert len(recorder.opened) == 1


async def test_s37_a_failed_render_closes_its_browser_and_the_next_opens_a_fresh_one(
    recorder: type[_Recorder], headed: Path
) -> None:
    recorder.error = RuntimeError("page.goto: net::ERR_CONNECTION_RESET")
    assert not (await render(RenderRequest(url="https://same.example/a"))).success
    recorder.error = None
    await _render_ok("https://same.example/b")
    assert len(recorder.opened) == 2
    assert len(recorder.closed) == 1


async def test_s38_an_idle_warm_browser_closes_after_the_idle_time(
    recorder: type[_Recorder], headed: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HELIX_SCRAPE_WARM_IDLE_S", "0.2")
    await _render_ok("https://same.example/a")
    assert recorder.closed == []
    await asyncio.sleep(0.6)
    assert len(recorder.closed) == 1


async def test_s39_past_the_cap_the_least_recently_used_idle_browser_closes(
    recorder: type[_Recorder], headed: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HELIX_SCRAPE_MAX_RENDERS", "2")
    for host in ("one", "two", "one", "three"):
        await _render_ok(f"https://{host}.example/")
    assert [Path(folder).name for folder in recorder.closed] == ["two.example"]
    assert len(recorder.opened) == 3


async def test_s40_other_launch_options_replace_the_warm_browser(
    recorder: type[_Recorder], headed: Path
) -> None:
    await _render_ok("https://same.example/a")
    await _render_ok("https://same.example/b", proxy="http://proxy.example:8080")
    assert len(recorder.opened) == 2
    assert len(recorder.closed) == 1
    assert recorder.opened[1]["proxy"] == "http://proxy.example:8080"


async def test_s41_with_warm_browsers_off_each_render_opens_and_closes_its_own(
    recorder: type[_Recorder], headed: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HELIX_SCRAPE_WARM_IDLE_S", "0")
    await _render_ok("https://same.example/a")
    await _render_ok("https://same.example/b")
    assert len(recorder.opened) == 2
    assert len(recorder.closed) == 2


async def test_s42_headless_renders_never_share_a_browser(recorder: type[_Recorder]) -> None:
    await _render_ok("https://same.example/a")
    await _render_ok("https://same.example/b")
    assert len(recorder.opened) == 2
    assert len(recorder.closed) == 2


async def test_s43_per_request_options_reach_the_fetch_and_not_the_launch(
    recorder: type[_Recorder], headed: Path
) -> None:
    await _render_ok(
        "https://same.example/a",
        wait_ms=750,
        network_idle=True,
        headers={"Accept-Language": "de-DE"},
        cookies=[{"name": "session", "value": "s1"}],
    )
    launch, fetched = recorder.opened[0], recorder.fetched[0]
    for key in ("wait", "network_idle", "extra_headers", "page_setup", "cookies", "timeout"):
        assert key not in launch, key
    assert fetched["wait"] == 750
    assert fetched["network_idle"] is True
    assert fetched["extra_headers"] == {"Accept-Language": "de-DE"}
    assert _FakeContext.added == [
        {"name": "session", "value": "s1", "url": "https://same.example/a"}
    ]


async def test_s44_a_warm_render_keeps_the_challenge_budget(
    recorder: type[_Recorder], headed: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HELIX_SCRAPE_CHALLENGE_BUDGET_MS", "250")
    monkeypatch.setattr(render_module, "_session_class", lambda: _Solving)
    result = await render(
        RenderRequest(url="https://same.example/", solve_cloudflare=True, timeout_ms=10_000)
    )
    assert (result.error or "").startswith("challenge: not solved within ")
    assert result.challenge_ms is not None and result.challenge_ms >= 250


async def test_s46_shutdown_closes_every_warm_browser(
    recorder: type[_Recorder], headed: Path
) -> None:
    await _render_ok("https://one.example/")
    await _render_ok("https://two.example/")
    await close_warm_browsers()
    assert len(recorder.closed) == 2
