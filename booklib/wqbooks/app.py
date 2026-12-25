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
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from . import __version__, cite, config, db, embed, getfile, journals, live, mine, search, sources, subjects, tts
from .ai import catalog as ai_catalog
from .ai import librarian, plans, reading
from .ai import llm as L
from .ai.understand import understand
from .harvest import run as harvest_run
from .harvest.http import Fetcher

STATIC = Path(__file__).parent / "static"
MEDIA = {".pdf": "application/pdf", ".epub": "application/epub+zip", ".md": "text/markdown; charset=utf-8",
         ".txt": "text/plain; charset=utf-8",
         ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}


def create(cfg: config.Config | None = None, embedder=None, fetcher=None, live_fetcher=None, llm_client=None) -> FastAPI:
    cfg = cfg or config.load()
    con = db.connect(cfg.db_path)
    lock = threading.RLock()
    index = search.VecIndex()
    emb = embedder if embedder is not None else embed.load(cfg.models)
    jobs: dict[str, dict] = {}
    llm = L.LLM(con, client=llm_client)
    speaker = tts.Speaker(cfg.models / "kokoro")
    app = FastAPI(title="WenQuest Library", version=__version__)
    app.mount("/static", StaticFiles(directory=STATIC), name="static")

    def page(name):
        """HTML is never cached, and asset links carry the version, so an update shows at once."""
        html = (STATIC / name).read_text(encoding="utf-8")
        html = re.sub(r'(/static/(?:app\.js|app\.css|vendor/[\w.-]+))"', rf'\1?v={__version__}"', html)
        return HTMLResponse(html, headers={"Cache-Control": "no-store"})

    @app.get("/")
    def home():
        return page("index.html")

    @app.get("/ask")
    def ask_page():
        return page("index.html")

    # ---------------- subjects, subscriptions ----------------
    @app.get("/api/subjects")
    def api_subjects():
        with lock:
            return subjects.overview(con)

    @app.get("/api/subjects/{sid}")
    def api_subject(sid: str):
        try:
            with lock:
                return subjects.guide(con, sid)
        except KeyError as e:
            raise HTTPException(404) from e

    @app.get("/api/subs")
    def api_subs():
        with lock:
            return subjects.subs(con)

    @app.post("/api/subs")
    async def api_sub_add(req: Request):
        b = await req.json()
        terms = [t.strip() for t in b.get("terms") or [] if t.strip()]
        if b.get("kind") == "journal":
            try:
                with lock:
                    return {"id": subjects.subscribe(con, b.get("topic") or b.get("target", ""), [b.get("target", "")],
                                                     kind="journal", target=b.get("target"))}
            except ValueError as e:
                raise HTTPException(400, str(e)) from e
        try:
            with lock:
                if not terms and llm.available:          # AI widens the topic to both languages
                    try:
                        terms = understand(con, llm, b.get("topic", ""))["terms"]
                    except Exception:
                        terms = []
                return {"id": subjects.subscribe(con, b.get("topic", ""), terms or None)}
        except ValueError as e:
            raise HTTPException(400, str(e)) from e

    @app.delete("/api/subs/{sub_id}")
    def api_sub_del(sub_id: int):
        with lock:
            subjects.unsubscribe(con, sub_id)
        return {"ok": True}

    @app.get("/api/arrivals")
    def api_arrivals(days: float = 1.0, reasons: bool = True):
        with lock:
            out = subjects.new_arrivals(con, days=days)
        if reasons and llm.available:
            for s in out:
                try:
                    with lock:
                        why = plans.arrival_reasons(con, llm, s["topic"], s["items"])
                    for it in s["items"]:
                        it["why"] = why.get(it["id"])
                except Exception as e:
                    s["reason_error"] = f"{type(e).__name__}"
        return out

    # ---------------- journals ----------------
    @app.get("/api/journals")
    def api_journals(q: str = "", subject: str = "", lang: str = "", source: str = "", page: int = 1):
        try:
            with lock:
                return journals.find(con, q, subject, lang, source, max(page, 1))
        except KeyError as e:
            raise HTTPException(404, "unknown subject") from e

    @app.get("/api/journals/{key:path}")
    def api_journal(key: str, live_latest: bool = True):
        with lock:
            d = journals.detail(con, key)
        if not d:
            raise HTTPException(404)
        d["live"], d["live_error"] = [], None
        if live_latest:
            try:
                d["live"] = journals.openalex_latest(live_fetcher or Fetcher(min_interval=0.2, retries=0, timeout=8), d)
            except Exception as e:
                d["live_error"] = type(e).__name__
        return d

    # ---------------- shelves, notes, citations ----------------
    @app.get("/api/shelves")
    def api_shelves():
        with lock:
            return [dict(r) for r in con.execute(
                "SELECT s.id, s.name, COUNT(i.work_id) AS n FROM shelves s LEFT JOIN shelf_items i ON i.shelf_id=s.id "
                "GROUP BY s.id ORDER BY s.name")]

    @app.post("/api/shelves")
    async def api_shelf_add(req: Request):
        name = ((await req.json()).get("name") or "").strip()[:80]
        if not name:
            raise HTTPException(400, "empty name")
        with lock:
            con.execute("INSERT OR IGNORE INTO shelves(name, created) VALUES(?,?)", (name, time.time()))
            con.commit()
            return dict(con.execute("SELECT id, name FROM shelves WHERE name=?", (name,)).fetchone())

    @app.put("/api/shelves/{shelf_id}")
    async def api_shelf_rename(shelf_id: int, req: Request):
        name = ((await req.json()).get("name") or "").strip()[:80]
        if not name:
            raise HTTPException(400, "empty name")
        with lock:
            con.execute("UPDATE shelves SET name=? WHERE id=?", (name, shelf_id))
            con.commit()
        return {"ok": True}

    @app.delete("/api/shelves/{shelf_id}")
    def api_shelf_del(shelf_id: int):
        with lock:
            con.execute("DELETE FROM shelf_items WHERE shelf_id=?", (shelf_id,))
            con.execute("DELETE FROM shelves WHERE id=?", (shelf_id,))
            con.commit()
        return {"ok": True}

    @app.get("/api/shelves/{shelf_id}")
    def api_shelf(shelf_id: int):
        with lock:
            sh = con.execute("SELECT id, name FROM shelves WHERE id=?", (shelf_id,)).fetchone()
            if not sh:
                raise HTTPException(404)
            items = []
            for r in con.execute("SELECT work_id, note FROM shelf_items WHERE shelf_id=? ORDER BY added", (shelf_id,)):
                w = db.work(con, r["work_id"])
                if w:
                    items.append({"id": w["id"], "title": w["title"], "authors": w["authors"][:4], "year": w["year"],
                                  "kind": w["kind"], "lang": w["lang"], "abstract": (w["abstract"] or "")[:200],
                                  "sources": [{"source": x["source"], "tier": x["tier"]} for x in w["records"]],
                                  "why": [], "passage": None, "note": r["note"]})
            return {"id": sh["id"], "name": sh["name"], "items": items}

    @app.post("/api/shelves/{shelf_id}/items")
    async def api_shelf_item_add(shelf_id: int, req: Request):
        b = await req.json()
        ids = [int(x) for x in (b.get("work_ids") or [b.get("work_id")]) if x]
        with lock:
            if not con.execute("SELECT 1 FROM shelves WHERE id=?", (shelf_id,)).fetchone():
                raise HTTPException(404)
            for wid in ids:
                con.execute("INSERT OR IGNORE INTO shelf_items(shelf_id, work_id, note, added) VALUES(?,?,?,?)",
                            (shelf_id, wid, b.get("note"), time.time()))
            con.commit()
        return {"ok": True, "added": len(ids)}

    @app.delete("/api/shelves/{shelf_id}/items/{work_id}")
    def api_shelf_item_del(shelf_id: int, work_id: int):
        with lock:
            con.execute("DELETE FROM shelf_items WHERE shelf_id=? AND work_id=?", (shelf_id, work_id))
            con.commit()
        return {"ok": True}

    @app.get("/api/cite")
    def api_cite(style: str = "gbt7714", ids: str = "", shelf: int | None = None):
        if style not in ("gbt7714", "apa", "ieee", "bibtex", "ris"):
            raise HTTPException(400, "style must be gbt7714, apa, ieee, bibtex or ris")
        with lock:
            wids = [int(x) for x in ids.split(",") if x.strip().isdigit()]
            if shelf:
                wids += [r[0] for r in con.execute("SELECT work_id FROM shelf_items WHERE shelf_id=? ORDER BY added",
                                                   (shelf,))]
            works = [w for w in (db.work(con, i) for i in dict.fromkeys(wids)) if w]
        text = cite.format_list(works, style)
        ext = {"bibtex": "bib", "ris": "ris"}.get(style, "txt")
        mt = {"ris": "application/x-research-info-systems", "bibtex": "application/x-bibtex"}.get(style, "text/plain")
        return Response(text, media_type=mt + "; charset=utf-8",
                        headers={"Content-Disposition": f'inline; filename="references.{ext}"'})

    @app.get("/api/notes-export")
    def api_notes_export(work_id: int | None = None):
        with lock:
            q = "SELECT n.*, w.title FROM notes n JOIN works w ON w.id=n.work_id"
            rows = con.execute(q + (" WHERE n.work_id=?" if work_id else "") + " ORDER BY w.title, n.created",
                               (work_id,) if work_id else ()).fetchall()
        md, cur = ["# 读书笔记 / Reading notes", ""], None
        for r in rows:
            if r["title"] != cur:
                cur = r["title"]
                md += [f"## {cur}", ""]
            loc = json.loads(r["loc"]) if r["loc"] else {}
            where = f"p.{loc['page']}" if loc.get("page") else (f"§{loc['seq']}" if loc.get("seq") is not None else "")
            if r["quote"]:
                md.append(f"> {r['quote']}" + (f"  （{where}）" if where else ""))
            if r["note"]:
                md.append(f"- {r['note']}")
            if r["kind"] == "bookmark" and not r["quote"]:
                md.append(f"- 书签 {where}")
            md.append("")
        return PlainTextResponse("\n".join(md), media_type="text/markdown; charset=utf-8")

    # ---------------- read aloud ----------------
    @app.post("/api/tts")
    async def api_tts(req: Request):
        b = await req.json()
        if not speaker.available:
            raise HTTPException(503, "voice model not installed; run: python -m wqbooks model --voice")
        try:
            data = await run_in_threadpool(speaker.wav, b.get("text", ""), b.get("lang"), float(b.get("speed") or 1.0))
        except ValueError as e:
            raise HTTPException(400, str(e)) from e
        return Response(data, media_type="audio/wav")

    @app.get("/api/tts/status")
    def api_tts_status():
        return {"available": speaker.available}

    @app.get("/reader")
    def reader():
        return page("reader.html")

    @app.get("/api/search")
    def api_search(q: str = "", kind: str = "", lang: str = "", source: str = "", tier: str = "",
                   readable: bool = False, year_from: int | None = None, year_to: int | None = None, page: int = 1,
                   ai: bool = False, terms: str = ""):
        t0 = time.perf_counter()
        f = {"kind": kind, "lang": lang, "source": source, "tier": tier, "readable": readable,
             "year_from": year_from, "year_to": year_to}
        plan, ai_error = None, None
        term_list = [t.strip() for t in terms.split("|") if t.strip()]   # terms edited by the reader win
        if ai and q and not term_list:
            try:
                with lock:
                    plan = understand(con, llm, q)
                term_list = plan["terms"]
                for k, v in plan["filters"].items():
                    if not f.get(k):
                        f[k] = v
            except (L.NoKey, L.CapReached) as e:
                ai_error = str(e)
            except Exception as e:  # AI trouble must not stop plain search
                ai_error = f"{type(e).__name__}: {e}"[:200]
        with lock:
            res = search.search(con, q, f, index=index, embedder=emb, page=max(page, 1), terms=term_list)
        res["plan"] = plan or ({"intent": "", "terms": term_list, "filters": {}} if term_list else None)
        res["ai_error"] = ai_error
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
                r["can_get"] = (r["tier"] == "A" and not r["local"]
                                and (bool(getfile.DIRECT.search(r["read_url"] or "")) or r["source"] == "oapen"))
                r.pop("local_path", None)
            pos = con.execute("SELECT position FROM reading WHERE work_id=?", (work_id,)).fetchone()
            w["position"] = pos["position"] if pos else None
            if w.get("journal"):
                jr = con.execute("SELECT title FROM journals WHERE key=?", (w["journal"],)).fetchone()
                w["journal_title"] = jr[0] if jr else w.get("container")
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
        except getfile.SourceBlocked as e:
            raise HTTPException(502, "source_blocked") from e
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
                if not res["duplicate"] and llm.available:   # AI drafts the catalogue record; the owner confirms
                    try:
                        with lock:
                            res["catalog"] = ai_catalog.draft(con, llm, res["work_id"], file_name=uf.filename or "")
                    except Exception as e:
                        res["catalog_error"] = f"{type(e).__name__}: {e}"[:200]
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
        for jl, nm in (("doaj_journals", "DOAJ 期刊清单 / journal list"), ("pmc_journals", "PubMed Central 期刊清单 / journal list")):
            with lock:
                jn = con.execute("SELECT COUNT(*) FROM journals WHERE source=?", (jl.split("_")[0],)).fetchone()[0]
            rows.append({"id": jl, "name": nm, "tier": "B", "harvestable": True, "records": jn, "state": states.get(jl),
                         "job": jobs.get(jl)})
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
            from .lock import Busy, FileLock
            c2 = db.connect(cfg.db_path)
            try:
                with FileLock(cfg.home / "logs" / f"harvest-{source}.lock"):
                    harvest_run.run(c2, source, fetcher=fetcher, full=full,
                                    log=lambda m: job["log"].append(str(m)[-300:]) or job["log"].__delitem__(slice(0, -20)))
                    embed.build(c2, emb, log=lambda m: job["log"].append(str(m)))
                job["ok"] = True
            except Busy:
                job["ok"] = False
                job["error"] = "另一个收割正在进行，稍后再试 / another harvest is running"
            except Exception as e:
                job["ok"] = False
                job["error"] = f"{type(e).__name__}: {e}"[:300]
            finally:
                job["running"] = False
                c2.close()
        threading.Thread(target=work, daemon=True).start()
        return job

    # ---------------- AI ----------------
    def ai_call(fn):
        try:
            with lock:
                return fn()
        except L.NoKey as e:
            raise HTTPException(400, "没有设置 Claude API 密钥（环境变量 ANTHROPIC_API_KEY） / API key not set") from e
        except L.CapReached as e:
            raise HTTPException(429, f"本月 AI 用量已到上限 / {e}") from e
        except (ValueError, KeyError) as e:
            raise HTTPException(400, str(e)) from e

    @app.get("/api/ai/status")
    def api_ai_status():
        with lock:
            by_feature = {r[0]: round(r[1], 4) for r in con.execute(
                "SELECT feature, SUM(cost) FROM ai_usage WHERE ts>=? GROUP BY feature",
                (time.mktime(time.localtime()[:2] + (1, 0, 0, 0, 0, 0, -1)),))}
            return {"key": llm.available, "month_cost": round(L.month_cost(con), 4),
                    "cap": float(L.setting(con, "monthly_cap_usd")), "model_daily": L.setting(con, "model_daily"),
                    "model_deep": L.setting(con, "model_deep"), "models": list(L.PRICES), "by_feature": by_feature,
                    "calls": con.execute("SELECT COUNT(*) FROM ai_usage").fetchone()[0]}

    @app.put("/api/ai/settings")
    async def api_ai_settings(req: Request):
        body = await req.json()
        return ai_call(lambda: [L.set_setting(con, k, v) for k, v in body.items()] and api_ai_status())

    @app.post("/api/ai/ask")
    async def api_ai_ask(req: Request):
        b = await req.json()
        q = (b.get("question") or "").strip()
        if not q:
            raise HTTPException(400, "empty question")
        ids = [int(x) for x in b.get("work_ids") or []]
        if b.get("mode") == "compare":
            return ai_call(lambda: librarian.compare(con, llm, q, ids))
        return ai_call(lambda: librarian.ask(con, llm, q, ids or None))

    @app.post("/api/ai/path")
    async def api_ai_path(req: Request):
        goal = ((await req.json()).get("goal") or "").strip()
        if not goal:
            raise HTTPException(400, "empty goal")
        return ai_call(lambda: plans.reading_path(con, llm, goal))

    @app.post("/api/ai/review")
    async def api_ai_review(req: Request):
        topic = ((await req.json()).get("topic") or "").strip()
        if not topic:
            raise HTTPException(400, "empty topic")
        return ai_call(lambda: plans.review_start(con, llm, topic))

    @app.get("/api/ai/history")
    def api_ai_history():
        with lock:
            return librarian.history(con)

    @app.get("/api/ai/history/{qa_id}")
    def api_ai_history_one(qa_id: int):
        with lock:
            r = librarian.get(con, qa_id)
        if not r:
            raise HTTPException(404)
        return r

    @app.post("/api/ai/catalog/{work_id}")
    def api_ai_catalog(work_id: int):
        def go():
            name = con.execute("SELECT source_id FROM records WHERE work_id=?", (work_id,)).fetchone()
            return ai_catalog.draft(con, llm, work_id, file_name=name[0] if name else "")
        return ai_call(go)

    @app.get("/api/ai/catalog")
    def api_ai_catalog_pending():
        with lock:
            return ai_catalog.pending(con)

    @app.post("/api/ai/catalog/{work_id}/confirm")
    async def api_ai_catalog_confirm(work_id: int, req: Request):
        fields = await req.json()
        res = ai_call(lambda: ai_catalog.confirm(con, work_id, fields))
        with lock:
            embed.build(con, emb, kinds=("mine",), log=lambda *_: None)
        return res

    @app.post("/api/ai/catalog/{work_id}/reject")
    def api_ai_catalog_reject(work_id: int):
        return ai_call(lambda: ai_catalog.reject(con, work_id) or {"ok": True})

    @app.post("/api/ai/guide")
    async def api_ai_guide(req: Request):
        b = await req.json()
        return ai_call(lambda: reading.guide(con, llm, int(b["work_id"]), b.get("loc"), b.get("page")))

    @app.post("/api/ai/translate")
    async def api_ai_translate(req: Request):
        b = await req.json()
        return ai_call(lambda: reading.translate(con, llm, int(b["work_id"]), int(b["seq"])))

    @app.get("/api/ai/page-seqs/{work_id}/{page}")
    def api_page_seqs(work_id: int, page: int):
        with lock:
            return [r[0] for r in con.execute("SELECT seq FROM chunks WHERE work_id=? AND loc=? ORDER BY seq",
                                              (work_id, f"p.{page}"))]

    @app.post("/api/ai/explain")
    async def api_ai_explain(req: Request):
        b = await req.json()
        return ai_call(lambda: reading.explain(con, llm, int(b["work_id"]), b.get("text", ""), b.get("seq"), b.get("page")))

    @app.exception_handler(Exception)
    async def err(_req, exc):  # keep the page alive, show the reason
        return JSONResponse({"error": f"{type(exc).__name__}: {exc}"}, status_code=500)

    app.state.con = con
    app.state.cfg = cfg
    return app
