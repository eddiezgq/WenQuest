"""Local web app. Listens on 127.0.0.1 only."""
from __future__ import annotations

import json
import re
import shutil
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import __version__, config, db, embed, getfile, live, mine, search, sources
from .harvest import run as harvest_run
from .harvest.http import Fetcher

STATIC = Path(__file__).parent / "static"
MEDIA = {".pdf": "application/pdf", ".epub": "application/epub+zip", ".md": "text/markdown; charset=utf-8",
         ".txt": "text/plain; charset=utf-8",
         ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}


def create(cfg: config.Config | None = None, embedder=None, fetcher=None, live_fetcher=None) -> FastAPI:
    cfg = cfg or config.load()
    con = db.connect(cfg.db_path)
    lock = threading.RLock()
    index = search.VecIndex()
    emb = embedder if embedder is not None else embed.load(cfg.models)
    jobs: dict[str, dict] = {}
    app = FastAPI(title="WenQuest Library", version=__version__)
    app.mount("/static", StaticFiles(directory=STATIC), name="static")

    def page(name):
        return HTMLResponse((STATIC / name).read_text(encoding="utf-8"))

    @app.get("/")
    def home():
        return page("index.html")

    @app.get("/reader")
    def reader():
        return page("reader.html")

    @app.get("/api/search")
    def api_search(q: str = "", kind: str = "", lang: str = "", source: str = "", tier: str = "",
                   readable: bool = False, year_from: int | None = None, year_to: int | None = None, page: int = 1):
        t0 = time.perf_counter()
        with lock:
            res = search.search(con, q, {"kind": kind, "lang": lang, "source": source, "tier": tier,
                                         "readable": readable, "year_from": year_from, "year_to": year_to},
                                index=index, embedder=emb, page=max(page, 1))
        res["ms"] = round((time.perf_counter() - t0) * 1000)
        res["entries"] = live.entries(q) if q else []
        return res

    @app.get("/api/live")
    def api_live(q: str):
        f = live_fetcher or Fetcher(min_interval=0.2, retries=0, timeout=8)
        calls = {"wikisource_zh": lambda: live.wikisource(f, q, "zh"),
                 "wikisource_en": lambda: live.wikisource(f, q, "en"),
                 "openalex": lambda: live.openalex(f, q)}
        out = {}
        with ThreadPoolExecutor(3) as ex:
            futs = {k: ex.submit(fn) for k, fn in calls.items()}
            for k, fu in futs.items():
                try:
                    out[k] = {"ok": True, "items": fu.result(timeout=10)}
                except Exception as e:
                    out[k] = {"ok": False, "error": f"{type(e).__name__}"}
        return out

    @app.get("/api/work/{work_id}")
    def api_work(work_id: int):
        with lock:
            w = db.work(con, work_id)
            if not w:
                raise HTTPException(404)
            for r in w["records"]:
                r["source_name"] = sources.name(r["source"])
                r["local"] = bool(r["local_path"] and Path(r["local_path"]).exists())
                r["ext"] = Path(r["local_path"]).suffix.lower() if r["local"] else None
                r.pop("local_path", None)
            pos = con.execute("SELECT position FROM reading WHERE work_id=?", (work_id,)).fetchone()
            w["position"] = pos["position"] if pos else None
            toc = [dict(x) for x in con.execute(
                "SELECT loc, MIN(seq) AS seq FROM chunks WHERE work_id=? GROUP BY loc ORDER BY seq LIMIT 400", (work_id,))]
            w["toc"] = [] if all(re.fullmatch(r"p\.\d+", x["loc"] or "") for x in toc) else toc  # page numbers are no contents
        return w

    @app.post("/api/fetch/{record_id}")
    def api_fetch(record_id: int):
        try:
            with lock:
                return getfile.fetch(con, cfg, record_id, fetcher or Fetcher(min_interval=2.0))
        except PermissionError as e:
            raise HTTPException(403, str(e)) from e
        except (ValueError, KeyError) as e:
            raise HTTPException(400, str(e)) from e

    @app.get("/files/{record_id}")
    def api_file(record_id: int):
        with lock:
            r = con.execute("SELECT tier, local_path FROM records WHERE id=?", (record_id,)).fetchone()
        if not r or r["tier"] != "A" or not r["local_path"] or not Path(r["local_path"]).exists():
            raise HTTPException(404)
        p = Path(r["local_path"])
        return FileResponse(p, media_type=MEDIA.get(p.suffix.lower(), "application/octet-stream"))

    @app.get("/api/text/{work_id}")
    def api_text(work_id: int):
        """Extracted text by passage, for formats the browser cannot show directly (Word) and for Markdown."""
        with lock:
            ok = con.execute("SELECT 1 FROM records WHERE work_id=? AND tier='A'", (work_id,)).fetchone()
            if not ok:
                raise HTTPException(403, "full text is only shown for tier-A works")
            return [dict(r) for r in con.execute("SELECT seq, loc, text FROM chunks WHERE work_id=? ORDER BY seq", (work_id,))]

    @app.put("/api/reading/{work_id}")
    async def api_reading(work_id: int, req: Request):
        body = await req.json()
        with lock:
            con.execute("INSERT OR REPLACE INTO reading(work_id, position, updated) VALUES(?,?,?)",
                        (work_id, json.dumps(body.get("position")), time.time()))
            con.commit()
        return {"ok": True}

    @app.get("/api/recent")
    def api_recent():
        with lock:
            rows = con.execute("SELECT w.id, w.title, w.authors, r.updated FROM reading r JOIN works w ON w.id=r.work_id "
                               "ORDER BY r.updated DESC LIMIT 12").fetchall()
        return [{"id": r["id"], "title": r["title"], "authors": json.loads(r["authors"])[:2]} for r in rows]

    @app.get("/api/notes/{work_id}")
    def api_notes(work_id: int):
        with lock:
            return [dict(r) for r in con.execute("SELECT * FROM notes WHERE work_id=? ORDER BY created", (work_id,))]

    @app.post("/api/notes/{work_id}")
    async def api_add_note(work_id: int, req: Request):
        b = await req.json()
        if b.get("kind") not in ("highlight", "note", "bookmark"):
            raise HTTPException(400, "kind must be highlight, note or bookmark")
        with lock:
            cur = con.execute("INSERT INTO notes(work_id,kind,loc,quote,note,color,created) VALUES(?,?,?,?,?,?,?)",
                              (work_id, b["kind"], b.get("loc"), b.get("quote"), b.get("note"), b.get("color"), time.time()))
            con.commit()
        return {"id": cur.lastrowid}

    @app.delete("/api/notes/{work_id}/{note_id}")
    def api_del_note(work_id: int, note_id: int):
        with lock:
            con.execute("DELETE FROM notes WHERE id=? AND work_id=?", (note_id, work_id))
            con.commit()
        return {"ok": True}

    @app.get("/api/mine")
    def api_mine():
        with lock:
            ids = [r[0] for r in con.execute("SELECT id FROM works WHERE kind='mine' ORDER BY updated DESC LIMIT 500")]
            out = []
            for wid in ids:
                w = db.work(con, wid)
                out.append({"id": wid, "title": w["title"], "authors": w["authors"][:4], "year": w["year"],
                            "kind": w["kind"], "lang": w["lang"], "abstract": (w["abstract"] or "")[:200],
                            "sources": [{"source": "mine", "tier": "A"}], "why": [], "passage": None})
        return out

    @app.post("/api/import")
    async def api_import(files: list[UploadFile] = File(...)):
        out = []
        for uf in files:
            suffix = Path(uf.filename or "").suffix.lower()
            if suffix not in mine.SUPPORTED:
                out.append({"file": uf.filename, "error": f"unsupported type {suffix}"})
                continue
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                shutil.copyfileobj(uf.file, tmp)
            try:
                with lock:
                    res = mine.import_file(con, cfg, tmp.name, original_name=uf.filename)
                    if not res["duplicate"]:
                        embed.build(con, emb, kinds=("mine",), log=lambda *_: None)
                out.append(res)
            except Exception as e:
                out.append({"file": uf.filename, "error": str(e)})
            finally:
                Path(tmp.name).unlink(missing_ok=True)
        return out

    @app.post("/api/scan")
    async def api_scan(req: Request):
        folder = (await req.json()).get("folder", "")
        if not folder or not Path(folder).is_dir():
            raise HTTPException(400, "folder not found")
        with lock:
            res = mine.scan_folder(con, cfg, folder)
            embed.build(con, emb, kinds=("mine",), log=lambda *_: None)
        return res

    @app.get("/api/admin")
    def api_admin():
        with lock:
            states = {r["source"]: dict(r) for r in con.execute("SELECT * FROM harvest_state")}
            counts = {r[0]: r[1] for r in con.execute("SELECT source, COUNT(*) FROM records GROUP BY source")}
            nworks = con.execute("SELECT COUNT(*) FROM works").fetchone()[0]
            nvec = con.execute("SELECT COUNT(*) FROM vec_works").fetchone()[0]
            nchunks = con.execute("SELECT COUNT(*) FROM chunks").fetchone()[0]
        reg = sources.registry()
        rows = []
        for sid, s in reg.items():
            rows.append({"id": sid, "name": s["name"], "tier": sources.tier(sid), "harvestable": sid in harvest_run.HARVESTABLE,
                         "records": counts.get(sid, 0), "state": states.get(sid), "job": jobs.get(sid),
                         "probe": s.get("probe")})
        rows.append({"id": "mine", "name": sources.name("mine"), "tier": "A", "harvestable": False,
                     "records": counts.get("mine", 0), "state": None, "job": None})
        size = sum(f.stat().st_size for f in cfg.data.rglob("*") if f.is_file())
        return {"version": __version__, "works": nworks, "vectors": nvec, "chunks": nchunks,
                "embedder": getattr(emb, "name", "none"), "data_dir": str(cfg.data), "disk_bytes": size,
                "sources": rows}

    @app.post("/api/harvest/{source}")
    def api_harvest(source: str, full: bool = False):
        if source not in harvest_run.HARVESTABLE:
            raise HTTPException(400, "no harvester for this source")
        if jobs.get(source, {}).get("running"):
            return jobs[source]
        job = jobs[source] = {"running": True, "log": [], "started": time.time()}

        def work():
            c2 = db.connect(cfg.db_path)
            try:
                harvest_run.run(c2, source, fetcher=fetcher, full=full,
                                log=lambda m: job["log"].append(str(m)[-300:]) or job["log"].__delitem__(slice(0, -20)))
                embed.build(c2, emb, log=lambda m: job["log"].append(str(m)))
                job["ok"] = True
            except Exception as e:
                job["ok"] = False
                job["error"] = f"{type(e).__name__}: {e}"[:300]
            finally:
                job["running"] = False
                c2.close()
        threading.Thread(target=work, daemon=True).start()
        return job

    @app.exception_handler(Exception)
    async def err(_req, exc):  # keep the page alive, show the reason
        return JSONResponse({"error": f"{type(exc).__name__}: {exc}"}, status_code=500)

    app.state.con = con
    app.state.cfg = cfg
    return app
