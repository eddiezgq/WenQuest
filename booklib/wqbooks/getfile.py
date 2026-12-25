"""Bring a tier-A full text onto this computer (on demand), then index it for search inside the book."""
from __future__ import annotations

import re
from pathlib import Path

from . import db, fulltext

DIRECT = re.compile(r"\.(pdf|epub)(\?.*)?$", re.IGNORECASE)
MAGIC = {"pdf": b"%PDF", "epub": b"PK"}


class SourceBlocked(Exception):
    """The source site refused or answered with a web page instead of the file
    (e.g. OAPEN's Anubis anti-bot check, 403/429/5xx). We never try to get past such checks:
    the reader opens the book on the source's site in the browser instead."""


def fetch(con, cfg, record_id: int, fetcher) -> dict:
    r = con.execute("SELECT * FROM records WHERE id=?", (record_id,)).fetchone()
    if not r:
        raise KeyError("no such record")
    if r["tier"] != "A":
        raise PermissionError("only tier-A (free to redistribute) texts are kept on this computer")
    if r["local_path"] and Path(r["local_path"]).exists():
        return {"local_path": r["local_path"], "cached": True}
    url = r["read_url"] or ""
    if not DIRECT.search(url) and r["source"] == "oapen":
        url = oapen_pdf(con, r, fetcher) or url
    if not DIRECT.search(url):
        raise ValueError("this source does not give a direct file; open it on the source's site")
    ext = DIRECT.search(url).group(1).lower()
    dest = cfg.fulltext / r["source"] / f"{re.sub(r'[^A-Za-z0-9_.-]', '_', r['source_id'])}.{ext}"
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    try:
        fetcher.download(url, tmp)
        with open(tmp, "rb") as f:
            head = f.read(8)
    except SourceBlocked:
        tmp.unlink(missing_ok=True)
        raise
    except Exception as e:  # HTTP error after the fetcher's retries
        tmp.unlink(missing_ok=True)
        raise SourceBlocked(str(e)) from e
    if not head.startswith(MAGIC[ext]):  # an HTML page (anti-bot check, error page), not the file
        tmp.unlink(missing_ok=True)
        raise SourceBlocked("source answered with a web page, not the file")
    tmp.replace(dest)
    con.execute("UPDATE records SET local_path=? WHERE id=?", (str(dest), record_id))
    try:
        _, chunks = fulltext.extract(dest)
        db.add_chunks(con, r["work_id"], chunks)
    except Exception:
        chunks = []
    con.commit()
    return {"local_path": str(dest), "cached": False, "chunks": len(chunks)}


def oapen_pdf(con, r, fetcher) -> str | None:
    """OAPEN's own OAI records carry no file link. Use the OAPEN file link that DOAB gives for the same book,
    or read it from the OAPEN book page (citation_pdf_url / bitstream link)."""
    for (u,) in con.execute("SELECT read_url FROM records WHERE work_id=? AND read_url LIKE 'https://library.oapen.org/bitstream/%'",
                            (r["work_id"],)):
        if DIRECT.search(u or ""):
            return u
    if not hasattr(fetcher, "get"):
        return None
    try:   # OAPEN's OAI in the 'xoai' format lists the files of a book, and OAI answers everywhere
        xml = fetcher.get("https://library.oapen.org/oai/request",
                          {"verb": "GetRecord", "metadataPrefix": "xoai", "identifier": r["source_id"]}).decode("utf-8", "replace")
        m = re.search(r"https://library\.oapen\.org/bitstream/[^<\"\s]+?\.pdf(?=[<\"\s])", xml)
        if m:
            return m.group(0)
    except Exception:
        pass
    if not r["url"]:
        return None
    try:
        html = fetcher.get(r["url"]).decode("utf-8", "replace")
    except Exception:
        return None
    m = re.search(r'name="citation_pdf_url"\s+content="([^"]+)"', html) or \
        re.search(r'href="(/bitstream/handle/[^"]+\.pdf)[^"]*"', html)
    if not m:
        return None
    u = m.group(1)
    return u if u.startswith("http") else "https://library.oapen.org" + u
