"""Local web app (127.0.0.1 only): the portal, the catalogue API and the built lab pages."""
from __future__ import annotations

import os
import re
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import __version__, cam_api, pages, records, registry, robot_api

STATIC = Path(__file__).parent / "static"
ROOT = Path(__file__).resolve().parents[2]
ITEM = re.compile(r"^[A-Z]\d{1,2}-\d{1,2}$")
# MuJoCo's WebAssembly build for physics labs (第 207 轮 R3): the lab kit loads it from this path on the page's own
# origin; install.ps1 puts the two files in <app>/vendor/mujoco/<version>/ (WQLAB_MUJOCO overrides the folder)
MJ_VERSION = "3.14.0"
MJ_TYPES = {"mujoco.js": "text/javascript", "mujoco.wasm": "application/wasm"}


def mujoco_dir(root: Path = ROOT) -> Path:
    d = os.environ.get("WQLAB_MUJOCO")
    return Path(d) if d else root / "vendor" / "mujoco" / MJ_VERSION


def data_dir() -> Path:
    d = os.environ.get("WQLAB_HOME")
    return Path(d) if d else Path.home() / "wenquest-vlab" / "data"


def create(root: Path = ROOT, data: Path | None = None) -> FastAPI:
    cat = registry.load(root)
    out = (data or data_dir()) / "pages"
    built = pages.build(cat, out)
    app = FastAPI(title="WenQuest Virtual Lab", version=__version__)
    app.state.cat, app.state.built = cat, built
    recs = records.Records(out.parent)
    app.state.records = recs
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

    @app.get(f"/vendor/npm/@mujoco/mujoco@{MJ_VERSION}/{{name}}")
    def mujoco(name: str):
        f = mujoco_dir(root) / name
        if name not in MJ_TYPES or not f.is_file():
            raise HTTPException(404, "MuJoCo is not installed (run the installer again)")
        return FileResponse(f, media_type=MJ_TYPES[name], headers={"Cache-Control": "max-age=86400"})

    # ---------- 实验记录（第 207 轮 E 段）----------
    # 写操作要求自定义请求头 X-WQLab：别的网站的页面发不出带这个头的请求（浏览器先预检，本服务不放行）
    def local_only(req: Request):
        if req.headers.get("x-wqlab") != "1":
            raise HTTPException(403, "local portal only")

    def known(iid: str):
        if not ITEM.match(iid) or iid not in cat.items:
            raise HTTPException(404, "no such item")

    @app.get("/api/records/{iid}")
    def list_records(iid: str):
        known(iid)
        t = recs.ticket(iid)
        return {"records": recs.list(iid), "platform": t["p"] if t else None}

    @app.post("/api/records/{iid}")
    async def add_record(iid: str, req: Request):
        local_only(req)
        known(iid)
        body = await req.json()
        if not isinstance(body, dict) or body.get("type") != "wq-lab-record":
            raise HTTPException(400, "not a lab record")
        return recs.add(iid, body)

    @app.delete("/api/records/{iid}")
    def clear_records(iid: str, req: Request):
        local_only(req)
        known(iid)
        recs.clear(iid)
        return {"ok": True}

    @app.get("/api/records/{iid}/export")
    def export_records(iid: str):
        known(iid)
        name = f"{iid}-records.wqlab"
        return JSONResponse(recs.export(iid, __version__), headers={"Content-Disposition": f'attachment; filename="{name}"'})

    @app.post("/api/tickets/{iid}")
    async def set_ticket(iid: str, req: Request):
        local_only(req)
        known(iid)
        body = await req.json()
        if not recs.set_ticket(iid, str(body.get("t", "")), str(body.get("p", ""))):
            raise HTTPException(400, "ticket refused")
        return {"ok": True}

    # 数控与 CAM 实验室（第 210 轮）：按学生输入的刀长、工件零点调用问渠 CAM 整机仿真；计算在本机、不联网
    # ---- robot labs (第 212 轮): laser tracker readings and identification with the factory's calibration model
    def _robot(fn, *a):
        from starlette.concurrency import run_in_threadpool
        return run_in_threadpool(fn, *a)

    @app.get("/api/robot/nominal")
    async def robot_nominal():
        return await _robot(robot_api.nominal)

    async def _body(req: Request) -> dict:
        local_only(req)
        b = await req.json()
        if not isinstance(b, dict):
            raise HTTPException(400, "bad input")
        return b

    @app.post("/api/robot/measure")
    async def robot_measure(req: Request):
        body = await _body(req)
        return await _robot(robot_api.measure, str(body["serial"]), [float(v) for v in body["q"]], int(body.get("k", 0)), body.get("zero"))

    @app.post("/api/robot/nest")
    async def robot_nest(req: Request):
        body = await _body(req)
        if body.get("nest") not in robot_api.NESTS:
            raise HTTPException(404, "no such nest")
        return await _robot(robot_api.nest, body["nest"], int(body.get("k", 0)))

    @app.post("/api/robot/poses")
    async def robot_poses(req: Request):
        body = await _body(req)
        n = max(6, min(60, int(body.get("n", 30))))
        return {"poses": await _robot(robot_api.poses, str(body["serial"]), n, "cluster" if body.get("spread") == "cluster" else "full")}

    @app.post("/api/robot/identify")
    async def robot_identify(req: Request):
        body = await _body(req)
        return await _robot(robot_api.identify, body["Q"], body["M"], body.get("tool"))

    @app.post("/api/robot/verify_poses")
    async def robot_verify_poses(req: Request):
        body = await _body(req)
        return {"poses": await _robot(robot_api.verify_poses, str(body["serial"]))}

    @app.post("/api/robot/verify")
    async def robot_verify(req: Request):
        body = await _body(req)
        return await _robot(robot_api.verify, str(body["serial"]), body["M"], body.get("p"), body.get("tool"))

    @app.post("/api/robot/test_info")
    async def robot_test_info(req: Request):
        body = await _body(req)
        return await _robot(robot_api.factory_test_info, str(body["serial"]))

    @app.post("/api/robot/iso_read")
    async def robot_iso_read(req: Request):
        b = await _body(req)
        return await _robot(robot_api.iso_read, str(b["serial"]), b["q"], int(b["pose"]), int(b["cycle"]), str(b["mode"]),
                            float(b.get("still", 0)), b.get("zero"))

    @app.post("/api/robot/runin")
    async def robot_runin(req: Request):
        b = await _body(req)
        return await _robot(robot_api.runin, str(b["serial"]), float(b.get("payload", 0)))

    @app.post("/api/robot/brake")
    async def robot_brake(req: Request):
        b = await _body(req)
        return await _robot(robot_api.brake, str(b["serial"]), int(b["joint"]), b.get("worn"), bool(b.get("replaced")))

    @app.get("/api/cam/program/{job}")
    async def cam_program(job: str):
        if job not in cam_api.JOBS:
            raise HTTPException(404, "no such job")
        from starlette.concurrency import run_in_threadpool
        return await run_in_threadpool(cam_api.program, job)

    @app.post("/api/cam/run/{job}")
    async def cam_run(job: str, req: Request):
        local_only(req)
        if job not in cam_api.JOBS:
            raise HTTPException(404, "no such job")
        body = await req.json()
        if not isinstance(body, dict):
            raise HTTPException(400, "bad input")
        from starlette.concurrency import run_in_threadpool
        return await run_in_threadpool(cam_api.run, job, body)

    return app
