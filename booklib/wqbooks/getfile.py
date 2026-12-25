"""Bring a tier-A full text onto this computer (on demand), then index it for search inside the book."""
from __future__ import annotations

import re
from pathlib import Path

from . import db, fulltext

DIRECT = re.compile(r"\.(pdf|epub)(\?.*)?$", re.IGNORECASE)


def fetch(con, cfg, record_id: int, fetcher) -> dict:
    r = con.execute("SELECT * FROM records WHERE id=?", (record_id,)).fetchone()
    if not r:
        raise KeyError("no such record")
    if r["tier"] != "A":
        raise PermissionError("only tier-A (free to redistribute) texts are kept on this computer")
    if r["local_path"] and Path(r["local_path"]).exists():
        return {"local_path": r["local_path"], "cached": True}
    url = r["read_url"] or ""
    if not DIRECT.search(url):
        raise ValueError("this source does not give a direct file; open it on the source's site")
    ext = DIRECT.search(url).group(1).lower()
    dest = cfg.fulltext / r["source"] / f"{re.sub(r'[^A-Za-z0-9_.-]', '_', r['source_id'])}.{ext}"
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    fetcher.download(url, tmp)
    tmp.replace(dest)
    con.execute("UPDATE records SET local_path=? WHERE id=?", (str(dest), record_id))
    try:
        _, chunks = fulltext.extract(dest)
        db.add_chunks(con, r["work_id"], chunks)
    except Exception:
        chunks = []
    con.commit()
    return {"local_path": str(dest), "cached": False, "chunks": len(chunks)}
