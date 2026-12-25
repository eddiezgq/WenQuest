"""Command line: python -m wqbooks serve | harvest <source> | import <path> | vectors | model"""
from __future__ import annotations

import argparse
import hashlib
import sys
import webbrowser

from . import config, db, embed, mine
from .harvest import run as harvest_run


def _sha(path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for b in iter(lambda: fh.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def main(argv=None):
    p = argparse.ArgumentParser(prog="wqbooks", description="WenQuest Library (personal edition)")
    p.add_argument("--home", help="data folder (default ~/wenquest-library)")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--port", type=int, default=8765)
    s.add_argument("--no-browser", action="store_true")
    h = sub.add_parser("harvest")
    h.add_argument("source", help="source id, or 'all'")
    h.add_argument("--full", action="store_true")
    h.add_argument("--max-pages", type=int)
    i = sub.add_parser("import")
    i.add_argument("path")
    sub.add_parser("vectors")
    bk = sub.add_parser("backup", help="copy the database and my files to backups/, keep the newest 4")
    bk.add_argument("--keep", type=int, default=4)
    m = sub.add_parser("model", help="download local models: meaning search (130 MB); --voice adds read-aloud (350 MB)")
    m.add_argument("--voice", action="store_true")
    a = p.parse_args(argv)
    cfg = config.load(a.home)
    if sys.stdout is None or sys.stderr is None:   # pythonw (desktop icon, scheduled task): log to a file
        name = "server" if a.cmd == "serve" else a.cmd
        sys.stdout = sys.stderr = open(cfg.home / "logs" / f"{name}.log", "a", encoding="utf-8", buffering=1)
        import datetime as _dt
        print(f"--- {_dt.datetime.now():%Y-%m-%d %H:%M} {a.cmd} ---")
    try:
        _run(a, cfg)
    except SystemExit:
        raise
    except BaseException:
        import traceback
        traceback.print_exc()          # lands in the log file when there is no console
        raise


def _run(a, cfg):
    if a.cmd == "serve":
        import socket
        url = f"http://127.0.0.1:{a.port}/"
        with socket.socket() as sk:
            busy = sk.connect_ex(("127.0.0.1", a.port)) == 0
        if busy:                       # already running (icon double-clicked twice): just open the page
            if not a.no_browser:
                webbrowser.open(url)
            return
        import threading

        import uvicorn

        from .app import create
        app = create(cfg)
        if not a.no_browser:
            threading.Timer(1.5, lambda: webbrowser.open(url)).start()
        print(f"serving {url}")
        uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning", log_config=None)
    elif a.cmd == "harvest":
        from .lock import Busy, FileLock
        con = db.connect(cfg.db_path)
        todo = harvest_run.HARVESTABLE if a.source == "all" else [a.source]
        bad = ran = 0
        try:
            emb = embed.load(cfg.models)
        except Exception as e:   # no model yet: keyword search still works; vectors are built on a later run
            print(f"vectors skipped: {e}", file=sys.stderr)
            emb = None
        for src in todo:      # one lock per source: a long arXiv run does not block the quick journal lists
            try:
                with FileLock(cfg.home / "logs" / f"harvest-{src}.lock"):
                    ran += 1
                    harvest_run.run(con, src, full=a.full, max_pages=a.max_pages)
                if emb is not None:   # meaning search for books as each source finishes, not after arXiv's hours
                    embed.build(con, emb)
            except Busy:
                print(f"{src}: already being harvested by another run; skipped")
            except Exception as e:
                bad += 1
                print(f"{src}: failed ({e}); will retry next run", file=sys.stderr)
        if emb is not None:
            embed.build(con, emb)
        sys.exit(1 if ran and bad == ran else 0)
    elif a.cmd == "import":
        con = db.connect(cfg.db_path)
        from pathlib import Path
        res = mine.scan_folder(con, cfg, a.path) if Path(a.path).is_dir() else [mine.import_file(con, cfg, a.path)]
        embed.build(con, embed.load(cfg.models), kinds=("mine",))
        for r in res:
            print(r)
    elif a.cmd == "backup":
        import datetime as dt
        import shutil
        import sqlite3
        dest = cfg.home / "backups" / dt.datetime.now().strftime("%Y%m%d-%H%M")
        dest.mkdir(parents=True, exist_ok=True)
        src = sqlite3.connect(cfg.db_path)
        out = sqlite3.connect(dest / "library.db")
        src.backup(out)                # consistent copy even while the app is running
        out.close()
        src.close()
        if any(cfg.mine.iterdir()):
            shutil.copytree(cfg.mine, dest / "mine", dirs_exist_ok=True)
        olds = sorted(p for p in (cfg.home / "backups").iterdir() if p.is_dir())
        for p in olds[:-a.keep]:
            shutil.rmtree(p, ignore_errors=True)
        print("backup:", dest)
    elif a.cmd == "vectors":
        con = db.connect(cfg.db_path)
        print(embed.build(con, embed.load(cfg.models)))
    elif a.cmd == "model":
        from . import tts
        from .harvest.http import Fetcher
        f = Fetcher(min_interval=0, timeout=600)
        sets = [(cfg.models / "minilm", embed.MODEL_FILES)]
        if a.voice:
            sets.append((cfg.models / "kokoro", tts.MODEL_FILES))
        for folder, files in sets:
            folder.mkdir(parents=True, exist_ok=True)
            for name, (url, sha) in files.items():
                dest = folder / name
                if dest.exists() and _sha(dest) == sha:
                    continue
                part = dest.parent / (dest.name + ".part")
                print("downloading", name)
                f.download(url, part)
                if _sha(part) != sha:
                    part.unlink(missing_ok=True)
                    raise SystemExit(f"{name}: checksum mismatch")
                part.replace(dest)
        print("models ready")


if __name__ == "__main__":
    main()
