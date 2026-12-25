"""python -m wqlab serve [--port 8766] [--no-browser] | build | open wqlab://lab/J1-6"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from urllib.parse import urlparse

PORT = 8766
ITEM = re.compile(r"^[A-Z]\d{1,2}-\d{1,2}$")


def target(url: str) -> str:
    """wqlab://lab/J1-6 (from the learning platform) → the portal page to show; anything unknown → home."""
    u = urlparse(url.strip().strip('"'))
    if u.scheme != "wqlab":
        return "#/"
    parts = [p for p in ((u.netloc or "") + (u.path or "")).split("/") if p]
    if len(parts) == 2 and parts[0] in ("lab", "item") and ITEM.match(parts[1]):
        return f"#/item/{parts[1]}"
    return "#/"


def _up(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/catalog", timeout=2) as r:
            return r.status == 200
    except Exception:
        return False


def _log_to_file():
    """pythonw has no console: send output to <home>/logs/server.log."""
    if sys.stdout is not None and sys.stderr is not None:
        return
    from . import app as appmod
    logs = appmod.data_dir().parent / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    f = open(logs / "server.log", "a", encoding="utf-8", buffering=1)
    sys.stdout = sys.stderr = f


def main(argv=None):
    ap = argparse.ArgumentParser(prog="wqlab")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--port", type=int, default=PORT)
    s.add_argument("--no-browser", action="store_true")
    sub.add_parser("build")
    o = sub.add_parser("open", help="open a wqlab:// link (registered with Windows by the installer)")
    o.add_argument("url", nargs="?", default="wqlab://")
    o.add_argument("--port", type=int, default=PORT)
    o.add_argument("--no-browser", action="store_true")
    a = ap.parse_args(argv)
    if a.cmd in ("serve", "open"):
        _log_to_file()
    from . import app as appmod
    from . import pages, registry
    if a.cmd == "build":
        cat = registry.load(appmod.ROOT)
        res = pages.build(cat, appmod.data_dir() / "pages")
        bad = {k: v for k, v in res.items() if v not in ("built", "fresh")}
        print(f"{len(res)} pages, {sum(v == 'built' for v in res.values())} built, {len(bad)} problems")
        for k, v in bad.items():
            print(f"  {k}: {v}", file=sys.stderr)
        sys.exit(1 if bad else 0)
    if a.cmd == "open":
        page = f"http://127.0.0.1:{a.port}/{target(a.url)}"
        if not _up(a.port):
            exe = sys.executable
            if os.name == "nt" and exe.lower().endswith("python.exe"):
                exe = exe[:-10] + "pythonw.exe"
            flags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
            subprocess.Popen([exe, "-m", "wqlab", "serve", "--no-browser", "--port", str(a.port)], cwd=str(appmod.ROOT / "vlab"),
                             creationflags=flags, close_fds=True)
            for _ in range(60):
                if _up(a.port):
                    break
                time.sleep(1)
        print(f"open {page}")
        if not a.no_browser:
            webbrowser.open(page)
        return
    if a.cmd == "serve":
        import uvicorn
        app = appmod.create()
        url = f"http://127.0.0.1:{a.port}/"
        if not a.no_browser:
            threading.Timer(1.5, lambda: webbrowser.open(url)).start()
        print(f"serving {url}")
        uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning", log_config=None)


if __name__ == "__main__":
    main()
