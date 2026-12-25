"""Subject services with AI: reading path, literature-review starter, reasons for new arrivals.
The AI may only pick from candidate works we hold; code drops anything else."""
from __future__ import annotations

import json

from .. import db, search
from . import evidence as E
from . import llm as L
from .understand import understand

PATH_TOOL = {
    "name": "reading_path",
    "description": "Order books from the candidate list into a path from easy to advanced.",
    "input_schema": {"type": "object", "properties": {
        "steps": {"type": "array", "items": {"type": "object", "properties": {
            "work_id": {"type": "integer"}, "why": {"type": "string", "description": "one sentence, reader's language"},
            "focus": {"type": "string", "description": "which part to read; only chapter names listed for that book, else empty"},
            "weeks": {"type": "number"}}, "required": ["work_id", "why", "focus", "weeks"]}},
        "note": {"type": "string"}}, "required": ["steps", "note"]},
}
REVIEW_TOOL = {
    "name": "review_start",
    "description": "Group the candidate works into themes for a literature review starting point.",
    "input_schema": {"type": "object", "properties": {
        "groups": {"type": "array", "items": {"type": "object", "properties": {
            "theme": {"type": "string"}, "sentences": E.SENTENCES_SCHEMA}, "required": ["theme", "sentences"]}},
        "gaps": {"type": "string", "description": "what the candidates do not cover; no invented works"}},
        "required": ["groups", "gaps"]},
}
REASON_TOOL = {
    "name": "reasons",
    "description": "For each new work, one sentence on why it matters for the topic; skip works that do not.",
    "input_schema": {"type": "object", "properties": {"items": {"type": "array", "items": {"type": "object", "properties": {
        "work_id": {"type": "integer"}, "why": {"type": "string"}}, "required": ["work_id", "why"]}}}, "required": ["items"]},
}


def _candidates(con, terms: list[str], limit: int, kinds=None) -> list[dict]:
    lists = []
    for t in terms:
        for k in (kinds or [None]):
            lists.append(search.keyword(con, t, {"kind": k} if k else {}, limit=30))
    out = []
    for wid, _ in search.rrf(*lists)[:limit]:
        w = db.work(con, wid)
        toc = [r[0] for r in con.execute("SELECT DISTINCT loc FROM chunks WHERE work_id=? AND loc NOT LIKE 'p.%' "
                                          "ORDER BY seq LIMIT 40", (wid,))]
        out.append({"work_id": wid, "title": w["title"], "authors": w["authors"][:3], "year": w["year"], "kind": w["kind"],
                    "abstract": (w["abstract"] or "")[:500], "chapters": toc, "best_tier": w["best_tier"]})
    return out


def reading_path(con, llm: L.LLM, goal: str) -> dict:
    plan = understand(con, llm, goal)
    cands = _candidates(con, plan["terms"], 30, kinds=["textbook", "book", "mine"])
    if not cands:
        return {"goal": goal, "plan": plan, "steps": [], "note": "", "dropped": [], "found": False}
    raw = llm.structured("path", "You plan reading for an engineer. Pick ONLY from the candidate list, by work_id. "
                         "Order from foundations to advanced. Use chapter names only if listed for that book.",
                         f"Goal: {goal}\n\nCandidates:\n{json.dumps(cands, ensure_ascii=False)}", PATH_TOOL, max_tokens=2500)
    by = {c["work_id"]: c for c in cands}
    steps, dropped, used = [], [], set()
    for s in raw.get("steps") or []:
        c = by.get(s.get("work_id"))
        if not c or c["work_id"] in used:
            dropped.append(s)
            continue
        used.add(c["work_id"])
        focus = s.get("focus") or ""
        if focus and not any(focus in ch or ch in focus for ch in c["chapters"]):
            focus = ""                                   # chapter names must be real
        steps.append({"work_id": c["work_id"], "title": c["title"], "authors": c["authors"], "year": c["year"],
                      "kind": c["kind"], "best_tier": c["best_tier"], "why": str(s.get("why") or "")[:300],
                      "focus": focus, "weeks": s.get("weeks") if isinstance(s.get("weeks"), (int, float)) else None})
    return {"goal": goal, "plan": plan, "steps": steps, "note": str(raw.get("note") or "")[:500], "dropped": dropped,
            "found": bool(steps)}


def review_start(con, llm: L.LLM, topic: str) -> dict:
    plan = understand(con, llm, topic)
    cands = _candidates(con, plan["terms"], 30)
    items = [{"work_id": c["work_id"], "seq": None, "loc": f"{c['kind']} {c['year'] or ''}".strip(),
              "text": f"{c['title']}. {', '.join(c['authors'])}. {c['abstract']}", "kind": "catalog"} for c in cands]
    ev = E.number(con, items)
    if not ev:
        return {"topic": topic, "plan": plan, "groups": [], "gaps": "", "evidence": [], "removed": [], "found": False}
    raw = llm.structured("review", "You help start a literature review. Group the numbered works into themes. Each "
                         "sentence describes what cited works are about, using only their catalogue text; cite them. "
                         "This is a starting point, not a finished review. Answer in the topic's language.",
                         f"Topic: {topic}\n\nWorks:\n{E.prompt_block(ev)}", REVIEW_TOOL, tier="deep", max_tokens=4000)
    groups, removed = [], []
    for g in raw.get("groups") or []:
        kept, r = E.verify(g.get("sentences") or [], ev)
        removed += r
        if kept:
            groups.append({"theme": str(g.get("theme") or "")[:120], "sentences": kept})
    return {"topic": topic, "plan": plan, "groups": groups, "gaps": str(raw.get("gaps") or "")[:800], "evidence": ev,
            "removed": removed, "found": bool(groups)}


def arrival_reasons(con, llm: L.LLM, topic: str, items: list[dict]) -> dict[int, str]:
    if not items:
        return {}
    key = [topic, sorted(i["id"] for i in items)]
    c = L.cache_get(con, "reasons", key)
    if c is not None:
        return {int(k): v for k, v in c.items()}
    listing = [{"work_id": i["id"], "title": i["title"],
                "abstract": (con.execute("SELECT abstract FROM works WHERE id=?", (i["id"],)).fetchone()[0] or "")[:400]}
               for i in items]
    raw = llm.structured("reasons", "Say in one short Chinese sentence why each new work matters for the topic, from "
                         "its title and abstract only. Skip works that are not relevant.",
                         f"Topic: {topic}\n\nNew works:\n{json.dumps(listing, ensure_ascii=False)}", REASON_TOOL,
                         max_tokens=1500)
    ok = {i["id"] for i in items}
    out = {int(x["work_id"]): str(x["why"])[:200] for x in raw.get("items") or [] if x.get("work_id") in ok}
    L.cache_put(con, "reasons", key, {str(k): v for k, v in out.items()})
    return out
