"""Headless trial of the built item pages: no errors on load, nothing ticks by itself, and every task's demo ticks it.
python vlab/tools/trial.py [ITEM ...]   (pages are taken from WQLAB_HOME/pages; build them first with `python -m wqlab build`)"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import mjroute  # noqa: E402

HOME = Path(os.environ.get("WQLAB_HOME", Path.home() / "wenquest-vlab" / "data"))


def trial(page, path: Path) -> list[str]:
    bad = []
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(path.as_uri())
    page.wait_for_function("window.WQ && WQ.status", timeout=15000)
    page.wait_for_timeout(4000 if 'data-physics="1"' in path.read_text(encoding="utf-8")[:3000] else 2500)
    st = page.evaluate("WQ.status()")
    if st["errors"] or errs:
        bad.append(f"errors on load: {st['errors'] or errs}")
    for lid, lab in st["labs"].items():
        if lab["broken"]:
            bad.append(f"{lid}: broken")
        ticked = [t for t, ok in lab["tasks"].items() if ok]
        if ticked:
            bad.append(f"{lid}: ticked without any action: {ticked}")
        for tid in lab["tasks"]:
            page.evaluate(f"WQ.reset({json.dumps(lid)})")
            page.evaluate("WQ.speed = 20")
            wait = page.evaluate(f"WQ.demo({json.dumps(lid)}, {json.dumps(tid)})")
            page.wait_for_timeout(int(min(float(wait or 5), 12) * 1000 / 4) + 600)
            ok = page.evaluate(f"WQ.status().labs[{json.dumps(lid)}].tasks[{json.dumps(tid)}]")
            if not ok:
                bad.append(f"{lid}: demo of task {tid} does not tick it")
        e2 = page.evaluate("WQ.status().errors")
        if e2:
            bad.append(f"{lid}: errors while running demos: {e2}")
    return bad


def main(items: list[str]) -> int:
    files = sorted((HOME / "pages").glob("*.html"))
    if items:
        files = [f for f in files if f.stem in items]
    fails = 0
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome" if Path("/usr/bin/google-chrome").exists() else None)
        for f in files:
            pg = b.new_page(viewport={"width": 1280, "height": 900})
            mjroute.attach(pg)
            bad = trial(pg, f)
            pg.close()
            print(("OK   " if not bad else "FAIL ") + f.stem + ("" if not bad else "\n  " + "\n  ".join(bad)))
            fails += bool(bad)
        b.close()
    print(f"{len(files) - fails}/{len(files)} pages pass")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
