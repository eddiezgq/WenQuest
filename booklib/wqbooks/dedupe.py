"""Rule-based keys that decide when two records are the same work (ISBN, DOI, title + first author)."""
from __future__ import annotations

import re
import unicodedata

_ARTICLES = re.compile(r"^(the|a|an|le|la|les|der|die|das)\s+")
_PUNCT = re.compile(r"[\W_]+", re.UNICODE)


def norm_title(t: str) -> str:
    t = unicodedata.normalize("NFKC", t or "").lower().strip()
    t = re.split(r"\s*[:：]\s*", t, maxsplit=1)[0] if len(t) > 40 else t  # drop long subtitles
    t = _ARTICLES.sub("", t)
    return _PUNCT.sub("", t)


def surname(author: str) -> str:
    a = unicodedata.normalize("NFKC", author or "").strip()
    if not a:
        return ""
    if re.search(r"[\u4e00-\u9fff]", a):
        return _PUNCT.sub("", a)
    if "," in a:
        a = a.split(",")[0]
    else:
        a = a.split()[-1]
    return _PUNCT.sub("", a.lower())


def isbn13(s: str) -> str | None:
    d = re.sub(r"[^0-9Xx]", "", s or "").upper()
    if len(d) == 13 and d.isdigit():
        return d
    if len(d) == 10:
        core = "978" + d[:9]
        total = sum(int(c) * (1 if i % 2 == 0 else 3) for i, c in enumerate(core))
        return core + str((10 - total % 10) % 10)
    return None


def norm_doi(s: str | None) -> str | None:
    if not s:
        return None
    s = s.strip().lower()
    s = re.sub(r"^(https?://(dx\.)?doi\.org/|doi:)", "", s)
    return s if s.startswith("10.") else None


def keys(rec: dict) -> set[str]:
    out: set[str] = set()
    for i in rec.get("isbn") or []:
        k = isbn13(i)
        if k:
            out.add("isbn:" + k)
    d = norm_doi(rec.get("doi"))
    if d:
        out.add("doi:" + d)
    t = norm_title(rec.get("title", ""))
    authors = rec.get("authors") or []
    if t and authors:
        out.add(f"ta:{t}|{surname(authors[0])}")
    return out
