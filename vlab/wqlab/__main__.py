"""python -m wqlab serve [--port 8766] [--no-browser] | build | check"""
from __future__ import annotations

import argparse
import sys
import threading
import webbrowser


def main(argv=None):
    ap = argparse.ArgumentParser(prog="wqlab")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--port", type=int, default=8766)
    s.add_argument("--no-browser", action="store_true")
    sub.add_parser("build")
    a = ap.parse_args(argv)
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
