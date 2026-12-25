"""Reading aids: chapter guide, side-by-side translation, explain a selection. All cached; all marked as AI."""
from __future__ import annotations

import re

from . import evidence as E
from . import llm as L

GUIDE_TOOL = {
    "name": "chapter_guide",
    "description": "A reading guide for one chapter or section.",
    "input_schema": {
        "type": "object",
        "properties": {
            "summary": {"type": "string", "description": "3-5 sentences, in Chinese"},
            "points": {"type": "array", "items": {"type": "string"}, "description": "3-7 key points, in Chinese"},
            "glossary": {"type": "array", "items": {"type": "object", "properties": {
                "en": {"type": "string"}, "zh": {"type": "string"}, "note": {"type": "string"}},
                "required": ["en", "zh", "note"]}, "description": "terms that appear in the text, English and Chinese"},
            "prereq": {"type": "array", "items": {"type": "string"}, "description": "what to know first, in Chinese"},
        },
        "required": ["summary", "points", "glossary", "prereq"],
    },
}
TRANSLATE_TOOL = {
    "name": "translation",
    "description": "Translate the passage faithfully.",
    "input_schema": {"type": "object", "properties": {"text": {"type": "string"}}, "required": ["text"]},
}
EXPLAIN_TOOL = {
    "name": "explanation",
    "description": "Explain the selected words for a reader, using the surrounding passages.",
    "input_schema": {"type": "object", "properties": {"sentences": E.SENTENCES_SCHEMA}, "required": ["sentences"]},
}


def section_text(con, work_id: int, loc: str | None = None, page: int | None = None, limit: int = 12000) -> tuple[str, str]:
    if page:
        loc = f"p.{page}"
    rows = con.execute("SELECT loc, text FROM chunks WHERE work_id=? AND loc=? ORDER BY seq", (work_id, loc)).fetchall()
    if loc and re.fullmatch(r"p\.\d+", loc):  # a PDF page is short: take the next few pages as the section
        n = int(loc[2:])
        rows = con.execute("SELECT loc, text FROM chunks WHERE work_id=? AND loc IN (%s) ORDER BY seq" %
                           ",".join("?" * 6), (work_id, *[f"p.{i}" for i in range(n, n + 6)])).fetchall()
    return loc or "", "\n\n".join(r[1] for r in rows)[:limit]


def guide(con, llm: L.LLM, work_id: int, loc: str | None = None, page: int | None = None) -> dict:
    loc, text = section_text(con, work_id, loc, page)
    if not text.strip():
        raise ValueError("no text for this section")
    key = [work_id, loc, len(text)]
    c = L.cache_get(con, "guide", key)
    if c:
        return {**c, "cached": True}
    raw = llm.structured("guide", "You write reading guides for a Chinese engineering reader. Use only the given text; "
                         "glossary terms must appear in it.", f"Section: {loc}\n\n{text}", GUIDE_TOOL, max_tokens=2000)
    low = text.lower()
    gl = [g for g in raw.get("glossary") or [] if g.get("en") and (g["en"].lower() in low or (g.get("zh") or "") in text)]
    out = {"loc": loc, "summary": raw.get("summary", ""), "points": raw.get("points") or [], "glossary": gl[:30],
           "prereq": raw.get("prereq") or [], "label": "AI 导读，以原文为准 / AI guide — the original text prevails"}
    L.cache_put(con, "guide", key, out)
    return out


def translate(con, llm: L.LLM, work_id: int, seq: int) -> dict:
    row = con.execute("SELECT text FROM chunks WHERE work_id=? AND seq=?", (work_id, seq)).fetchone()
    if not row:
        raise KeyError("no such passage")
    src = row[0]
    to = "English" if len(re.findall(r"[\u4e00-\u9fff]", src)) > len(src) * 0.15 else "Chinese (simplified)"
    key = [work_id, seq, to, src[:50]]
    c = L.cache_get(con, "translate", key)
    if c:
        return {**c, "cached": True}
    raw = llm.structured("translate", f"Translate into {to}. Keep formulas, symbols and numbers unchanged. "
                         "Technical terms: give the target term, the original in brackets the first time.", src,
                         TRANSLATE_TOOL, max_tokens=2000)
    out = {"seq": seq, "to": to, "text": raw.get("text", ""), "label": "AI 译文，以原文为准 / AI translation — the original prevails"}
    L.cache_put(con, "translate", key, out)
    return out


def explain(con, llm: L.LLM, work_id: int, selection: str, seq: int | None = None, page: int | None = None) -> dict:
    sel = selection.strip()[:1500]
    if not sel:
        raise ValueError("nothing selected")
    if page:
        rows = con.execute("SELECT seq FROM chunks WHERE work_id=? AND loc=? ORDER BY seq LIMIT 1",
                           (work_id, f"p.{page}")).fetchall()
        seq = rows[0][0] if rows else seq
    items = []
    if seq is not None:
        for r in con.execute("SELECT seq, loc, text FROM chunks WHERE work_id=? AND seq BETWEEN ? AND ? ORDER BY seq",
                             (work_id, seq - 2, seq + 2)):
            items.append({"work_id": work_id, "seq": r[0], "loc": r[1], "text": r[2], "kind": "fulltext"})
    items += [dict(h, kind="fulltext") for h in E.chunk_hits(con, [sel[:40]], [work_id], k=4, per_work=4)
              if all(h["seq"] != i["seq"] for i in items)]
    ev = E.number(con, items)
    if not ev:
        raise ValueError("no passages from this book to explain with")
    raw = llm.structured("explain", "Explain the selection to an engineering student, in Chinese, step by step. Use only the "
                         "numbered passages from this book; every sentence cites them. Background you add from "
                         "general knowledge is not allowed.",
                         f"Selected: {sel}\n\nPassages:\n{E.prompt_block(ev)}", EXPLAIN_TOOL, max_tokens=1500)
    full = {e["n"]: con.execute("SELECT text FROM chunks WHERE work_id=? AND seq=?", (work_id, e["seq"])).fetchone()[0]
            for e in ev if e["seq"] is not None}
    kept, removed = E.verify(raw.get("sentences") or [], ev, full)
    return {"selection": sel, "sentences": kept, "removed": removed, "evidence": ev}
