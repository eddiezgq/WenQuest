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
    m = sub.add_parser("model", help="download local models: meaning search (130 MB); --voice adds read-aloud (350 MB)")
    m.add_argument("--voice", action="store_true")
    a = p.parse_args(argv)
    cfg = config.load(a.home)

    if a.cmd == "serve":
        import uvicorn

        from .app import create
        app = create(cfg)
        if not a.no_browser:
            webbrowser.open(f"http://127.0.0.1:{a.port}/")
        uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning")
    elif a.cmd == "harvest":
        con = db.connect(cfg.db_path)
        todo = harvest_run.HARVESTABLE if a.source == "all" else [a.source]
        bad = 0
        for src in todo:
            try:
                harvest_run.run(con, src, full=a.full, max_pages=a.max_pages)
            except Exception as e:
                bad += 1
                print(f"{src}: failed ({e}); will retry next run", file=sys.stderr)
        embed.build(con, embed.load(cfg.models))
        sys.exit(1 if bad == len(todo) else 0)
    elif a.cmd == "import":
        con = db.connect(cfg.db_path)
        from pathlib import Path
        res = mine.scan_folder(con, cfg, a.path) if Path(a.path).is_dir() else [mine.import_file(con, cfg, a.path)]
        embed.build(con, embed.load(cfg.models), kinds=("mine",))
        for r in res:
            print(r)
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
