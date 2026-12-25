"""Local web app (127.0.0.1 only): the portal, the catalogue API and the built lab pages."""
from __future__ import annotations

import os
import re
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles

from . import __version__, pages, registry

STATIC = Path(__file__).parent / "static"
ROOT = Path(__file__).resolve().parents[2]
ITEM = re.compile(r"^[A-Z]\d{1,2}-\d{1,2}$")


def data_dir() -> Path:
    d = os.environ.get("WQLAB_HOME")
    return Path(d) if d else Path.home() / "wenquest-vlab" / "data"


def create(root: Path = ROOT, data: Path | None = None) -> FastAPI:
    cat = registry.load(root)
    out = (data or data_dir()) / "pages"
    built = pages.build(cat, out)
    app = FastAPI(title="WenQuest Virtual Lab", version=__version__)
    app.state.cat, app.state.built = cat, built
    app.mount("/static", StaticFiles(directory=STATIC), name="static")

    def shell():
        html = (STATIC / "index.html").read_text(encoding="utf-8")
        html = re.sub(r'(/static/app\.(?:js|css))"', rf'\1?v={__version__}"', html)
        return HTMLResponse(html, headers={"Cache-Control": "no-store"})

    @app.get("/")
    def home():
        return shell()

    @app.get("/api/catalog")
    def catalog():
        """Tiers → labs (with status counts) → items, without guides."""
        def item_view(it):
            return {k: it[k] for k in ("id", "name", "name_en", "hours", "kind", "status", "note")} | \
                   {"playable": (out / f"{it['id']}.html").exists()}
        tiers = [{"id": t["id"], "name": t["name"], "name_en": t["name_en"],
                  "labs": [{k: lab[k] for k in ("id", "name", "name_en", "benchmark", "basis", "plan_status", "counts")}
                           | {"items": [item_view(it) for it in lab["items"]]} for lab in t["labs"]]} for t in cat.tiers]
        n = len(cat.items)
        done = sum(1 for it in cat.items.values() if it["status"] == "done")
        return {"version": __version__, "labs": len(cat.labs), "items": n, "done": done, "tiers": tiers}

    @app.get("/api/item/{iid}")
    def item(iid: str):
        if not ITEM.match(iid) or iid not in cat.items:
            raise HTTPException(404, "no such item")
        it = cat.items[iid]
        lab = cat.labs[it["lab"]]
        return {"item": {k: it[k] for k in ("id", "name", "name_en", "hours", "kind", "status", "note", "from")},
                "lab": {k: lab[k] for k in ("id", "name", "name_en", "benchmark", "basis")},
                "guide": pages.guide(cat, iid), "playable": (out / f"{iid}.html").exists()}

    @app.get("/lab/{iid}")
    def lab_page(iid: str):
        p = out / f"{iid}.html"
        if not ITEM.match(iid) or not p.exists():
            raise HTTPException(404, "this item has no interactive lab yet")
        html = p.read_text(encoding="utf-8")
        return HTMLResponse(html, headers={"Content-Security-Policy": pages.page_csp(cat, html), "Cache-Control": "no-store"})

    return app
