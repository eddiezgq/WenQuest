"""Evidence for AI answers, and the code check that every sentence has a source and every quote is verbatim."""
from __future__ import annotations

import json
import re
import unicodedata

from .. import search

MAX_EVIDENCE_CHARS = 900


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKC", s or "")
    s = re.sub(r"-\s*\n\s*", "", s)                 # hyphenated line breaks in PDFs
    s = s.replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
    return re.sub(r"\s+", " ", s).strip().lower()


def chunk_hits(con, terms: list[str], work_ids: list[int] | None = None, k: int = 12, per_work: int = 3) -> list[dict]:
    """Passages from full texts we hold. Score = how many distinct terms a passage contains, then FTS order."""
    terms = [t for t in dict.fromkeys(t.strip() for t in terms) if t]
    if not terms:
        return []
    wsql, wargs = "", []
    if work_ids:
        wsql = f" AND c.work_id IN ({','.join('?' * len(work_ids))})"
        wargs = list(work_ids)
    found: dict[int, dict] = {}
    for rank_base, t in enumerate(terms):
        if len(t) >= 3:
            rows = con.execute(
                "SELECT c.id, c.work_id, c.seq, c.loc, c.text FROM chunks_fts JOIN chunks c ON c.id=chunks_fts.rowid "
                f"WHERE chunks_fts MATCH ?{wsql} ORDER BY bm25(chunks_fts) LIMIT 60", [search._fts_phrase(t), *wargs]).fetchall()
        else:
            rows = con.execute(f"SELECT c.id, c.work_id, c.seq, c.loc, c.text FROM chunks c WHERE c.text LIKE ?{wsql} LIMIT 60",
                               [f"%{t}%", *wargs]).fetchall()
        for pos, r in enumerate(rows):
            h = found.setdefault(r["id"], {"chunk_id": r["id"], "work_id": r["work_id"], "seq": r["seq"], "loc": r["loc"],
                                           "text": r["text"], "terms": set(), "best": 1e9})
            h["terms"].add(t)
            h["best"] = min(h["best"], pos + rank_base * 0.01)
    ranked = sorted(found.values(), key=lambda h: (-len(h["terms"]), h["best"]))
    out, per = [], {}
    for h in ranked:
        if per.get(h["work_id"], 0) >= per_work:
            continue
        per[h["work_id"]] = per.get(h["work_id"], 0) + 1
        h["terms"] = sorted(h["terms"])
        out.append(h)
        if len(out) >= k:
            break
    return out


def catalog_hits(con, terms: list[str], exclude: set[int], k: int = 5) -> list[dict]:
    lists = [search.keyword(con, t, {}, limit=20) for t in terms if t]
    out = []
    for wid, _ in search.rrf(*lists):
        if wid in exclude:
            continue
        w = con.execute("SELECT id, title, authors, year, abstract FROM works WHERE id=?", (wid,)).fetchone()
        if not w:
            continue
        authors = ", ".join(json.loads(w["authors"])[:3])
        text = f"{w['title']}. {authors} ({w['year'] or 'n.d.'}). {(w['abstract'] or '')[:600]}"
        out.append({"work_id": wid, "seq": None, "loc": "catalogue", "text": text, "kind": "catalog"})
        if len(out) >= k:
            break
    return out


def number(con, items: list[dict]) -> list[dict]:
    """Give evidence items their [n] numbers and attach work title and a readable record (for jump links)."""
    out = []
    for i, it in enumerate(items, 1):
        w = con.execute("SELECT title FROM works WHERE id=?", (it["work_id"],)).fetchone()
        rec = con.execute("SELECT id, source, tier FROM records WHERE work_id=? ORDER BY (local_path IS NULL), tier LIMIT 1",
                          (it["work_id"],)).fetchone()
        out.append({"n": i, "kind": it.get("kind", "fulltext"), "work_id": it["work_id"], "title": w["title"] if w else "",
                    "loc": it["loc"], "seq": it.get("seq"), "record_id": rec["id"] if rec else None,
                    "source": rec["source"] if rec else None, "text": it["text"][:MAX_EVIDENCE_CHARS]})
    return out


def prompt_block(ev: list[dict]) -> str:
    return "\n\n".join(f"[{e['n']}] ({'full text' if e['kind'] == 'fulltext' else 'catalogue record'}) "
                       f"《{e['title']}》 {e['loc']}\n{e['text']}" for e in ev)


def verify(sentences: list[dict], ev: list[dict], full_texts: dict[int, str] | None = None) -> tuple[list[dict], list[dict]]:
    """Keep a sentence only if it cites existing evidence and each quote is found verbatim in a cited item.

    full_texts lets a quote match anywhere in the cited passage's full chunk (evidence text is trimmed for the prompt).
    Returns (kept, removed-with-reason).
    """
    by_n = {e["n"]: e for e in ev}
    kept, removed = [], []
    for s in sentences:
        text = (s.get("text") or "").strip()
        cites = [c for c in s.get("cites") or [] if isinstance(c, int)]
        if not text:
            continue
        if not cites:
            removed.append({"text": text, "reason": "no source"})
            continue
        bad = [c for c in cites if c not in by_n]
        if bad:
            removed.append({"text": text, "reason": f"cites missing evidence {bad}"})
            continue
        quotes = [q for q in s.get("quotes") or [] if q and q.strip()]
        ok = True
        for q in quotes:
            nq = _norm(q)
            pools = [_norm((full_texts or {}).get(c) or by_n[c]["text"]) for c in cites]
            if not any(nq in p for p in pools):
                ok = False
                removed.append({"text": text, "reason": f"quote not found verbatim: {q[:80]}"})
                break
        if ok:
            kept.append({"text": text, "cites": cites, "quotes": quotes})
    return kept, removed


SENTENCES_SCHEMA = {
    "type": "array",
    "items": {
        "type": "object",
        "properties": {
            "text": {"type": "string", "description": "one sentence of the answer, in the reader's language"},
            "cites": {"type": "array", "items": {"type": "integer"}, "description": "evidence numbers this sentence rests on"},
            "quotes": {"type": "array", "items": {"type": "string"},
                       "description": "exact words copied from the cited evidence, if the sentence quotes it; else empty"},
        },
        "required": ["text", "cites", "quotes"],
    },
}
