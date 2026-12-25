"""My files: import the owner's own PDFs, EPUBs, Word and Markdown files. Stays on this computer."""
from __future__ import annotations

import hashlib
import re
import shutil
from pathlib import Path

from . import db, fulltext

SUPPORTED = set(fulltext.EXTRACTORS)


def _sha(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def _lang(text: str) -> str | None:
    if not text.strip():
        return None
    cjk = len(re.findall(r"[\u4e00-\u9fff]", text))
    return "zh" if cjk > len(text) * 0.15 else "en"


def import_file(con, cfg, path: str | Path, original_name: str | None = None) -> dict:
    """Copy into data/mine, extract text, register as a work of kind 'mine'.

    Title and author come from the file's own metadata or file name for now; AI cataloguing (segment B)
    drafts the rest for the owner to confirm.
    """
    src = Path(path)
    if src.suffix.lower() not in SUPPORTED:
        raise ValueError(f"unsupported file type: {src.suffix}")
    digest = _sha(src)
    hit = con.execute("SELECT work_id FROM records WHERE source='mine' AND source_id=?", (digest,)).fetchone()
    if hit:
        return {"work_id": hit["work_id"], "duplicate": True}
    name = original_name or src.name
    dest = cfg.mine / f"{digest[:12]}{src.suffix.lower()}"
    if src.resolve() != dest.resolve():
        shutil.copyfile(src, dest)
    meta, chunks = fulltext.extract(dest)
    title = (meta.get("title") or "").strip() or Path(name).stem
    authors = [a.strip() for a in re.split(r"[;；,，]|\band\b", meta.get("author") or "") if a.strip()]
    sample = " ".join(t for _, t in chunks[:20])
    work_id = db.upsert(con, {
        "source": "mine", "source_id": digest, "tier": "A", "kind": "mine",
        "title": title, "authors": authors, "year": None, "lang": meta.get("language") or _lang(sample),
        "subjects": [], "abstract": sample[:400], "isbn": [], "doi": None,
        "url": None, "read_url": None, "license": "owner's own file", "local_path": str(dest),
    })
    db.add_chunks(con, work_id, chunks)
    con.commit()
    return {"work_id": work_id, "duplicate": False, "title": title, "chunks": len(chunks), "file": name}


def scan_folder(con, cfg, folder: str | Path) -> list[dict]:
    """Watch-folder pass: import every supported file not imported yet."""
    out = []
    for p in sorted(Path(folder).rglob("*")):
        if p.is_file() and p.suffix.lower() in SUPPORTED and not p.name.startswith("~$"):
            try:
                out.append(import_file(con, cfg, p))
            except Exception as e:  # one bad file must not stop the rest
                out.append({"file": p.name, "error": str(e)})
    return out
