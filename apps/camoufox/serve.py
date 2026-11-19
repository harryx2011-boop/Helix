"""Helix's camoufox rung: run `camoufox server` headless with WebRTC blocked; prints its ws endpoint."""

import os
import sys
import threading

from camoufox.server import launch_server


def _exit_with_parent() -> None:
    sys.stdin.read()
    os._exit(0)


threading.Thread(target=_exit_with_parent, daemon=True).start()
launch_server(
    headless=os.environ.get("HELIX_CAMOUFOX_HEADLESS", "1") != "0",
    block_webrtc=True,
)
