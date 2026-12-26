"""Serve MuJoCo's WebAssembly build to file:// lab pages in the headless checks (第 207 轮 R3): the lab kit loads it from
https://wq.local/vendor/npm/@mujoco/mujoco@<version>/ when the page is not on http(s). Folder: WQLAB_MUJOCO, else
<repo>/vendor/mujoco/<version> (as installed)."""
from __future__ import annotations

import os
from pathlib import Path

VERSION = "3.14.0"
PREFIX = f"https://wq.local/vendor/npm/@mujoco/mujoco@{VERSION}/"
TYPES = {"mujoco.js": "text/javascript", "mujoco.wasm": "application/wasm"}


def folder() -> Path:
    d = os.environ.get("WQLAB_MUJOCO")
    return Path(d) if d else Path(__file__).resolve().parents[2] / "vendor" / "mujoco" / VERSION


def attach(page) -> None:
    def handle(route):
        name = route.request.url[len(PREFIX):].split("?")[0]
        f = folder() / name
        if name in TYPES and f.is_file():
            route.fulfill(status=200, body=f.read_bytes(), headers={"Content-Type": TYPES[name], "Access-Control-Allow-Origin": "*"})
        else:
            route.fulfill(status=404, body=b"no MuJoCo here")
    page.route(PREFIX + "*", handle)
