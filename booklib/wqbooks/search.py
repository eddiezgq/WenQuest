"""Hybrid search: keyword (FTS5 trigram, LIKE for 1–2 character terms) + meaning (vectors) + inside full texts,
merged by reciprocal rank fusion (RRF)."""
from __future__ import annotations

import json
import re
import threading

import numpy as np

from . import db, embed

RRF_K = 60
FILTERS = ("source", "kind", "lang", "tier", "readable", "year_from", "year_to", "since")


def tokens(q: str) -> list[str]:
    return [t for t in re.split(r"[\s,，;；]+", q.strip()) if t]


def _fts_phrase(t: str) -> str:
    return '"' + t.replace('"', '""') + '"'


def _filter_sql(f: dict) -> tuple[str, list]:
    sql, args = [], []
    if f.get("kind"):
        sql.append("w.kind = ?")
        args.append(f["kind"])
    if f.get("lang"):
        sql.append("w.lang = ?")
        args.append(f["lang"])
    if f.get("year_from"):
        sql.append("w.year >= ?")
        args.append(int(f["year_from"]))
    if f.get("year_to"):
        sql.append("w.year <= ?")
        args.append(int(f["year_to"]))
    if f.get("since"):
        sql.append("w.created >= ?")
        args.append(float(f["since"]))
    if f.get("source"):
        sql.append("EXISTS (SELECT 1 FROM records r WHERE r.work_id=w.id AND r.source=?)")
        args.append(f["source"])
    if f.get("tier"):
        sql.append("EXISTS (SELECT 1 FROM records r WHERE r.work_id=w.id AND r.tier=?)")
        args.append(f["tier"])
    if f.get("readable"):
        sql.append("EXISTS (SELECT 1 FROM records r WHERE r.work_id=w.id AND r.tier='A' "
                   "AND (r.local_path IS NOT NULL OR r.read_url IS NOT NULL))")
    return (" AND " + " AND ".join(sql)) if sql else "", args


def keyword(con, q: str, f: dict, limit: int = 100) -> list[int]:
    toks = tokens(q)
    if not toks:
        return []
    long_ = [t for t in toks if len(t) >= 3]
    short = [t for t in toks if len(t) < 3]
    fsql, fargs = _filter_sql(f)
    like = "".join(" AND (w.title LIKE ? OR w.authors LIKE ? OR w.subjects LIKE ? OR w.abstract LIKE ?)" for _ in short)
    largs = [a for t in short for a in (f"%{t}%",) * 4]
    if long_:
        match = " AND ".join(_fts_phrase(t) for t in long_)
        sql = ("SELECT w.id FROM works_fts JOIN works w ON w.id = works_fts.rowid "
               f"WHERE works_fts MATCH ?{like}{fsql} ORDER BY bm25(works_fts, 10.0, 3.0, 1.0, 2.0) LIMIT ?")
        args = [match, *largs, *fargs, limit]
    else:
        sql = (f"SELECT w.id FROM works w WHERE 1=1{like}{fsql} "
               "ORDER BY (CASE WHEN w.title LIKE ? THEN 0 ELSE 1 END), w.id LIMIT ?")
        args = [*largs, *fargs, f"%{short[0]}%", limit]
    return [r[0] for r in con.execute(sql, args)]


def inside(con, q: str, f: dict, limit: int = 50) -> tuple[list[int], dict[int, dict]]:
    """Hits inside full texts (books we hold and the owner's files). Returns work ids and the best passage."""
    toks = tokens(q)
    long_ = [t for t in toks if len(t) >= 3]
    fsql, fargs = _filter_sql(f)
    if long_:
        sql = ("SELECT c.work_id, c.loc, c.text FROM chunks_fts JOIN chunks c ON c.id=chunks_fts.rowid "
               f"JOIN works w ON w.id=c.work_id WHERE chunks_fts MATCH ?{fsql} ORDER BY bm25(chunks_fts) LIMIT ?")
        rows = con.execute(sql, [" AND ".join(_fts_phrase(t) for t in long_), *fargs, limit * 4]).fetchall()
    elif toks:
        like = " AND ".join("c.text LIKE ?" for _ in toks)
        sql = (f"SELECT c.work_id, c.loc, c.text FROM chunks c JOIN works w ON w.id=c.work_id WHERE {like}{fsql} LIMIT ?")
        rows = con.execute(sql, [*(f"%{t}%" for t in toks), *fargs, limit * 4]).fetchall()
    else:
        return [], {}
    order, best = [], {}
    for r in rows:
        if r["work_id"] not in best:
            best[r["work_id"]] = {"loc": r["loc"], "text": snippet(r["text"], toks)}
            order.append(r["work_id"])
    return order[:limit], best


def snippet(text: str, toks: list[str], width: int = 160) -> str:
    low = text.lower()
    pos = min((low.find(t.lower()) for t in toks if low.find(t.lower()) >= 0), default=0)
    start = max(pos - width // 3, 0)
    return ("…" if start else "") + text[start:start + width].replace("\n", " ") + ("…" if start + width < len(text) else "")


class VecIndex:
    """All work vectors in memory (int8 → float32 on load). Reloads when the table grows."""

    def __init__(self):
        self.ids = np.zeros(0, dtype=np.int64)
        self.mat = np.zeros((0, embed.DIM), dtype=np.float32)
        self.count = -1
        self.lock = threading.Lock()

    def refresh(self, con) -> None:
        n = con.execute("SELECT COUNT(*) FROM vec_works").fetchone()[0]
        if n == self.count:
            return
        with self.lock:
            rows = con.execute("SELECT work_id, v FROM vec_works").fetchall()
            self.ids = np.array([r[0] for r in rows], dtype=np.int64)
            self.mat = np.stack([embed.from_blob(r[1]) for r in rows]) if rows else np.zeros((0, embed.DIM), np.float32)
            self.count = n

    def query(self, v: np.ndarray, k: int = 100) -> list[tuple[int, float]]:
        if not len(self.ids):
            return []
        s = self.mat @ v
        k = min(k, len(s))
        top = np.argpartition(-s, k - 1)[:k]
        top = top[np.argsort(-s[top])]
        return [(int(self.ids[i]), float(s[i])) for i in top]


def semantic(con, index: VecIndex, embedder, q: str, f: dict, limit: int = 100, min_score: float = 0.47,
             band: float = 0.12) -> list[int]:
    """Meaning hits: above an absolute floor and within `band` of the best hit (MiniLM scores unrelated text ~0.35)."""
    if not q.strip() or embedder is None:
        return []
    index.refresh(con)
    if isinstance(embedder, embed.HashEmbedder):
        min_score, band = 0.05, 1.0  # test/fallback embedder has a different scale
    raw = index.query(embedder.encode([q])[0], k=limit * 3)
    top = raw[0][1] if raw else 0.0
    hits = [(i, s) for i, s in raw if s >= min_score and s >= top - band]
    if not hits:
        return []
    fsql, fargs = _filter_sql(f)
    ids = [i for i, _ in hits]
    ok = {r[0] for r in con.execute(
        f"SELECT w.id FROM works w WHERE w.id IN ({','.join('?' * len(ids))}){fsql}", [*ids, *fargs])}
    return [i for i in ids if i in ok][:limit]


def rrf(*lists: list[int]) -> list[tuple[int, float]]:
    score: dict[int, float] = {}
    for lst in lists:
        for rank, wid in enumerate(lst):
            score[wid] = score.get(wid, 0.0) + 1.0 / (RRF_K + rank + 1)
    return sorted(score.items(), key=lambda x: -x[1])


def search(con, q: str, f: dict | None = None, index: VecIndex | None = None, embedder=None,
           page: int = 1, size: int = 20, terms: list[str] | None = None) -> dict:
    """terms: extra search terms (from the AI's reading of the request, or edited by the reader). Each runs on its own
    and all lists are merged, so a Chinese request also finds English titles and the other way round."""
    f = {k: v for k, v in (f or {}).items() if k in FILTERS and v not in (None, "", False)}
    variants = list(dict.fromkeys([q, *(terms or [])]))
    kw_lists = [keyword(con, v, f) for v in variants if v.strip()]
    sem_lists = [semantic(con, index, embedder, v, f) for v in variants if v.strip()] if index is not None else []
    ins, passages = [], {}
    for v in variants:
        i, p = inside(con, v, f)
        ins += [x for x in i if x not in ins]
        for k2, val in p.items():
            passages.setdefault(k2, val)
    kw = list(dict.fromkeys(x for lst in kw_lists for x in lst))
    sem = list(dict.fromkeys(x for lst in sem_lists for x in lst))
    merged = rrf(*kw_lists, *sem_lists, ins)
    total = len(merged)
    out = []
    for wid, score in merged[(page - 1) * size: page * size]:
        w = db.work(con, wid)
        if not w:
            continue
        out.append({
            "id": wid, "title": w["title"], "authors": w["authors"][:4], "year": w["year"], "kind": w["kind"],
            "lang": w["lang"], "abstract": (w["abstract"] or "")[:300], "subjects": w["subjects"][:6],
            "sources": [{"source": r["source"], "tier": r["tier"], "license": r["license"], "url": r["url"]}
                        for r in w["records"]],
            "best_tier": w["best_tier"], "readable": w["readable"], "has_fulltext": w["has_fulltext"],
            "passage": passages.get(wid), "score": round(score, 5), "container": w.get("container"), "journal": w.get("journal"),
            "why": [n for n, lst in (("keyword", kw), ("meaning", sem), ("fulltext", ins)) if wid in lst],
        })
    return {"q": q, "filters": f, "total": total, "page": page, "size": size, "results": out,
            "facets": facets(con, [w for w, _ in merged[:500]])}


def facets(con, ids: list[int]) -> dict:
    if not ids:
        return {}
    ph = ",".join("?" * len(ids))
    def count(sql):
        return {r[0]: r[1] for r in con.execute(sql, ids) if r[0]}
    return {
        "kind": count(f"SELECT kind, COUNT(*) FROM works WHERE id IN ({ph}) GROUP BY kind"),
        "lang": count(f"SELECT lang, COUNT(*) FROM works WHERE id IN ({ph}) GROUP BY lang"),
        "source": count(f"SELECT source, COUNT(DISTINCT work_id) FROM records WHERE work_id IN ({ph}) GROUP BY source"),
        "tier": count(f"SELECT tier, COUNT(DISTINCT work_id) FROM records WHERE work_id IN ({ph}) GROUP BY tier"),
    }


def as_json(x) -> str:
    return json.dumps(x, ensure_ascii=False)
