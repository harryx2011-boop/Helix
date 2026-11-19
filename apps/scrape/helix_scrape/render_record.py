"""What one /render saw of its page, and how a failed render is worded for the API."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlsplit

from helix_scrape.chrome import ChallengeTimeoutError
from helix_scrape.guard import is_private_host
from helix_scrape.guard_proxy import GuardProxy
from helix_scrape.models import CookieIn, RenderRequest

PRIVATE = "private or local address, which this instance does not fetch"
REDIRECTED_PRIVATE = "request failed: redirected to a private or local address"
_FORBIDDEN = re.compile(r"unreachable|service|fetch failed", re.IGNORECASE)


class LastDocument:
    def __init__(self) -> None:
        self.headers: dict[str, str] | None = None
        self.navigated: set[str] = set()
        self.profile_used: str | None = None
        self.identity_session: Any = None
        self.challenge_ms: int | None = None
        self.guard: GuardProxy | None = None

    def record_challenge(self, ms: int) -> None:
        self.challenge_ms = ms

    async def setup(self, page: Any) -> None:
        def on_request(request: Any) -> None:
            if request.is_navigation_request() and request.frame == page.main_frame:
                self.navigated.add(authority(str(request.url)))

        def on_response(response: Any) -> None:
            if response.request.resource_type == "document" and response.frame == page.main_frame:
                self.headers = {str(k).lower(): str(v) for k, v in dict(response.headers).items()}

        page.on("request", on_request)
        page.on("response", on_response)


def authority(url: str) -> str:
    parts = urlsplit(url)
    return f"{parts.hostname}:{parts.port or (443 if parts.scheme == 'https' else 80)}"


def cookie_param(cookie: CookieIn, url: str) -> dict[str, Any]:
    out: dict[str, Any] = {"name": cookie.name, "value": cookie.value}
    if cookie.domain:
        out["domain"] = cookie.domain
        out["path"] = cookie.path or "/"
    else:
        out["url"] = url
    if cookie.secure is not None:
        out["secure"] = cookie.secure
    if cookie.http_only is not None:
        out["httpOnly"] = cookie.http_only
    return out


def _scrub(text: str) -> str:
    return _FORBIDDEN.sub("-", text)


def describe_error(error: BaseException, req: RenderRequest, last: LastDocument) -> str:
    text = str(error).split("\n", 1)[0].strip()
    code = re.search(r"net::ERR_[A-Z_]+", text)
    name = code.group(0) if code else ""
    guard = last.guard
    if isinstance(error, ChallengeTimeoutError):
        return str(error)
    if guard and name in ("net::ERR_TUNNEL_CONNECTION_FAILED", "net::ERR_PROXY_CONNECTION_FAILED"):
        path = last.navigated | {authority(req.url)}
        if path.intersection(guard.refused):
            return REDIRECTED_PRIVATE
        if path.intersection(guard.unresolved):
            return "connection failed: dns error: name did not resolve"
    if isinstance(error, TimeoutError) or re.search(r"Timeout \d+ms exceeded", text):
        return f"timeout after {req.timeout_ms}ms"
    if name == "net::ERR_NAME_NOT_RESOLVED":
        return "connection failed: dns error: name not resolved"
    if name:
        return _scrub(f"connection failed: {name}")
    return _scrub(f"request failed: {text}")


def ended_somewhere_refused(final_url: str, req: RenderRequest, guard: GuardProxy | None) -> bool:
    parts = urlsplit(final_url)
    if not req.allow_private and is_private_host(parts.hostname):
        return True
    if guard is None or not parts.hostname:
        return False
    return authority(final_url) in guard.refused
