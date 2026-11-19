# Camoufox rung

The `camoufox` rung of the fetch ladder: a Firefox build with its own fingerprint, used when a `browser` render is blocked (or when a request sends `tier: "camoufox"`). Spec: `docs/specs/camoufox-rung.md`.

## Install (once, about 2.5 GB)

```sh
uv venv apps/camoufox/.venv --python 3.12
uv pip install --python apps/camoufox/.venv/Scripts/python.exe -r apps/camoufox/requirements.txt   # bin/python on Linux and macOS
apps/camoufox/.venv/Scripts/python.exe -m camoufox fetch
```

The API finds `apps/camoufox/.venv` and `serve.py` on its own at start-up and logs `camoufox rung ready`. Without them it logs `camoufox rung not installed` and the ladder skips the rung.

## Why its own environment

Camoufox 0.5.9 needs Playwright below 1.63; helix-scrape uses 1.65. The API's Node Playwright is 1.62.1, and a remote connection needs the same major.minor, so this environment pins Playwright 1.62.0.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `HELIX_CAMOUFOX_PYTHON` | the venv above | A Python with Camoufox installed |
| `HELIX_CAMOUFOX_IDLE_S` | 300 | Seconds without a render before the server stops |
| `HELIX_CAMOUFOX_HEADLESS` | 1 | 0 shows the Firefox window (debugging) |

`serve.py` exits when the API that started it goes away, so a killed API leaves no Firefox behind.
