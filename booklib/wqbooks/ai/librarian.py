"""AI librarian: answer from what the library holds, every sentence with a source; say so when nothing is found."""
from __future__ import annotations

import json
import re
import time

from .. import live
from . import evidence as E
from . import llm as L
from .understand import understand

QA_SCHEMA = """CREATE TABLE IF NOT EXISTS qa(id INTEGER PRIMARY KEY, ts REAL, mode TEXT, scope TEXT, question TEXT, result TEXT);"""

ANSWER_TOOL = {
    "name": "answer",
    "description": "Answer the reader using only the numbered evidence.",
    "input_schema": {
        "type": "object",
        "properties": {
            "found": {"type": "boolean", "description": "false if the evidence does not answer the question"},
            "sentences": E.SENTENCES_SCHEMA,
            "suggest": {"type": "string", "description": "if not found: where else the reader could look (no invented titles)"},
        },
        "required": ["found", "sentences", "suggest"],
    },
}
COMPARE_TOOL = {
    "name": "compare",
    "description": "Compare how the given books treat the question, using only the numbered evidence.",
    "input_schema": {
        "type": "object",
        "properties": {
            "books": {"type": "array", "items": {"type": "object", "properties": {
                "work_id": {"type": "integer"}, "sentences": E.SENTENCES_SCHEMA}, "required": ["work_id", "sentences"]}},
            "summary": E.SENTENCES_SCHEMA,
        },
        "required": ["books", "summary"],
    },
}
RULES = ("Rules: use ONLY the numbered evidence. Every sentence must cite at least one evidence number. "
         "When you quote, copy the words exactly into `quotes`. Catalogue records only tell you a book exists and what "
         "it is about; never claim what is inside such a book. If the evidence does not answer, set found=false and "
         "return no sentences. Do not invent titles, authors, "
         "page numbers or facts. Answer in the reader's language ({lang}).")


def _lang(q: str) -> str:
    return "Chinese" if re.search(r"[\u4e00-\u9fff]", q) else "English"


STOP = set("what which when where why how does do did is are was were the this that these those with from into about "
           "have has been being than then them they their there here also only some such very more most can could would "
           "should will shall book books chapter".split())


def fallback_terms(q: str) -> list[str]:
    """If the planned terms find nothing, try the question's own content words (English words, Chinese runs)."""
    en = [w for w in re.findall(r"[A-Za-z][A-Za-z\-]{3,}", q) if w.lower() not in STOP]
    zh = []
    for run in re.findall(r"[\u4e00-\u9fff]{2,}", q):
        zh += [w for w in re.split(r"为什么|什么|怎么样|怎么|哪些|如何|是否|这本书|书里|讲了|有关|关于|会|是|的|吗|呢|和|与|在", run)
               if len(w) >= 2]
    return list(dict.fromkeys(en + zh))[:8]


def _full_texts(con, ev):
    ids = [e for e in ev if e["kind"] == "fulltext"]
    out = {}
    for e in ids:
        row = con.execute("SELECT text FROM chunks WHERE work_id=? AND seq=?", (e["work_id"], e["seq"])).fetchone()
        if row:
            out[e["n"]] = row[0]
    return out


def _save(con, mode, scope, question, result):
    con.executescript(QA_SCHEMA)
    cur = con.execute("INSERT INTO qa(ts,mode,scope,question,result) VALUES(?,?,?,?,?)",
                      (time.time(), mode, json.dumps(scope), question, json.dumps(result, ensure_ascii=False)))
    con.commit()
    result["id"] = cur.lastrowid
    return result


def ask(con, llm: L.LLM, question: str, work_ids: list[int] | None = None) -> dict:
    """mode 'ask' (whole library) or 'book' (one or more given works only)."""
    mode = "book" if work_ids else "ask"
    plan = understand(con, llm, question)
    terms = plan["terms"] + [question]
    hits = E.chunk_hits(con, terms, work_ids=work_ids, k=14 if work_ids else 10, per_work=8 if work_ids else 3)
    if not hits:
        hits = E.chunk_hits(con, fallback_terms(question), work_ids=work_ids, k=14 if work_ids else 10,
                            per_work=8 if work_ids else 3)
    items = [dict(h, kind="fulltext") for h in hits]
    if not work_ids:
        items += E.catalog_hits(con, plan["terms"], exclude={h["work_id"] for h in hits}, k=5)
    ev = E.number(con, items)
    base = {"mode": mode, "question": question, "plan": plan, "evidence": ev, "entries": live.entries(question, fit=True)}
    if not ev:
        return _save(con, mode, work_ids, question, {**base, "found": False, "sentences": [], "removed": [],
                                                      "suggest": "", "note": "no evidence in the library"})
    raw = llm.structured(
        "ask_book" if work_ids else "ask",
        "You are the reference librarian of WenQuest Library. " + RULES.format(lang=_lang(question)),
        f"Question: {question}\n\nEvidence:\n{E.prompt_block(ev)}", ANSWER_TOOL, max_tokens=2500)
    kept, removed = E.verify(raw.get("sentences") or [], ev, _full_texts(con, ev))
    found = bool(raw.get("found")) and bool(kept)
    return _save(con, mode, work_ids, question, {**base, "found": found, "sentences": kept, "removed": removed,
                                                  "suggest": str(raw.get("suggest") or "")[:500] if not found else ""})


def compare(con, llm: L.LLM, question: str, work_ids: list[int]) -> dict:
    if len(work_ids) < 2:
        raise ValueError("pick at least two books")
    plan = understand(con, llm, question)
    items = []
    for wid in work_ids:
        items += [dict(h, kind="fulltext") for h in E.chunk_hits(con, plan["terms"] + [question], [wid], k=5, per_work=5)]
    ev = E.number(con, items)
    base = {"mode": "compare", "question": question, "plan": plan, "evidence": ev, "work_ids": work_ids}
    if not ev:
        return _save(con, "compare", work_ids, question, {**base, "books": [], "summary": [], "removed": [], "found": False})
    raw = llm.structured(
        "compare", "You compare books for a reader. " + RULES.format(lang=_lang(question)) +
        " Give one entry per book; a book with no relevant evidence gets no sentences.",
        f"Question: {question}\nBooks: {work_ids}\n\nEvidence:\n{E.prompt_block(ev)}", COMPARE_TOOL, tier="deep",
        max_tokens=4000)
    full = _full_texts(con, ev)
    books, removed = [], []
    allowed = set(work_ids)
    for b in raw.get("books") or []:
        if b.get("work_id") not in allowed:
            continue
        own = [e for e in ev if e["work_id"] == b["work_id"]]     # a book's sentences may cite only its own evidence
        k, r = E.verify(b.get("sentences") or [], own, full)
        books.append({"work_id": b["work_id"], "sentences": k})
        removed += r
    summary, r = E.verify(raw.get("summary") or [], ev, full)
    removed += r
    return _save(con, "compare", work_ids, question, {**base, "books": books, "summary": summary, "removed": removed,
                                                       "found": any(b["sentences"] for b in books)})


def history(con, limit: int = 50) -> list[dict]:
    con.executescript(QA_SCHEMA)
    return [{"id": r[0], "ts": r[1], "mode": r[2], "question": r[3]}
            for r in con.execute("SELECT id, ts, mode, question FROM qa ORDER BY id DESC LIMIT ?", (limit,))]


def get(con, qa_id: int) -> dict | None:
    con.executescript(QA_SCHEMA)
    row = con.execute("SELECT result FROM qa WHERE id=?", (qa_id,)).fetchone()
    if not row:
        return None
    d = json.loads(row[0])
    d["id"] = qa_id
    return d
