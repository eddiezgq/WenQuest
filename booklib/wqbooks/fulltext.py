"""Text extraction for PDF, EPUB, DOCX, Markdown and plain text, cut into ~600-character chunks with a location."""
from __future__ import annotations

import re
from pathlib import Path

CHUNK = 600


def _split(text: str, loc: str) -> list[tuple[str, str]]:
    paras = [p.strip() for p in re.split(r"\n\s*\n|\r\n\s*\r\n", text) if p.strip()]
    out, buf = [], ""
    for p in paras:
        p = re.sub(r"[ \t]*\n[ \t]*", " ", p)
        if buf and len(buf) + len(p) > CHUNK:
            out.append((loc, buf))
            buf = ""
        while len(p) > CHUNK * 2:
            out.append((loc, p[:CHUNK]))
            p = p[CHUNK:]
        buf = (buf + "\n" + p).strip()
    if buf:
        out.append((loc, buf))
    return out


def pdf(path: Path) -> tuple[dict, list[tuple[str, str]]]:
    import pymupdf as fitz
    doc = fitz.open(path)
    meta = {"title": (doc.metadata or {}).get("title") or "", "author": (doc.metadata or {}).get("author") or "",
            "pages": doc.page_count}
    chunks = []
    for i, page in enumerate(doc):
        chunks += _split(page.get_text("text"), f"p.{i + 1}")
    first = doc[0].get_text("text")[:3000] if doc.page_count else ""
    meta["first_page"] = first
    return meta, chunks


def epub(path: Path) -> tuple[dict, list[tuple[str, str]]]:
    import ebooklib
    from ebooklib import epub as E
    from lxml import html as H
    book = E.read_epub(str(path), options={"ignore_ncx": True})

    def md(name):
        v = book.get_metadata("DC", name)
        return v[0][0] if v else ""
    meta = {"title": md("title"), "author": md("creator"), "language": md("language")}
    chunks, first = [], ""
    for n, item in enumerate(book.get_items_of_type(ebooklib.ITEM_DOCUMENT)):
        try:
            tree = H.fromstring(item.get_content())
        except Exception:
            continue
        heading = (tree.xpath("string((//h1|//h2|//h3)[1])") or "").strip()
        text = "\n\n".join(e.text_content() for e in tree.xpath("//p|//h1|//h2|//h3|//li|//pre"))
        if not first and text.strip():
            first = text[:3000]
        chunks += _split(text, heading[:60] or f"section {n + 1}")
    meta["first_page"] = first
    return meta, chunks


def docx(path: Path) -> tuple[dict, list[tuple[str, str]]]:
    import docx as D
    d = D.Document(str(path))
    cp = d.core_properties
    text = "\n\n".join(p.text for p in d.paragraphs)
    return {"title": cp.title or "", "author": cp.author or "", "first_page": text[:3000]}, _split(text, "doc")


def plain(path: Path) -> tuple[dict, list[tuple[str, str]]]:
    text = path.read_text(encoding="utf-8", errors="replace")
    title = ""
    m = re.search(r"^#\s+(.+)$", text, re.MULTILINE)
    if m:
        title = m.group(1).strip()
    chunks, loc = [], "start"
    for part in re.split(r"(?m)^(#{1,3}\s+.+)$", text):
        if re.match(r"#{1,3}\s+", part):
            loc = part.lstrip("#").strip()[:60]
        else:
            chunks += _split(part, loc)
    return {"title": title, "author": "", "first_page": text[:3000]}, chunks


EXTRACTORS = {".pdf": pdf, ".epub": epub, ".docx": docx, ".md": plain, ".markdown": plain, ".txt": plain}


def extract(path: str | Path) -> tuple[dict, list[tuple[str, str]]]:
    p = Path(path)
    fn = EXTRACTORS.get(p.suffix.lower())
    if not fn:
        raise ValueError(f"unsupported file type: {p.suffix}")
    return fn(p)
