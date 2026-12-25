"""AI reads a natural-language request and turns it into search terms (both languages) and filters, shown to the reader."""
from __future__ import annotations

import re

from . import llm as L

KINDS = {"book", "textbook", "paper", "mine", "classic"}
LANGS = {"zh", "en", "de", "fr", "es"}

TOOL = {
    "name": "search_plan",
    "description": "Turn the reader's request into a search plan for a library catalogue.",
    "input_schema": {
        "type": "object",
        "properties": {
            "intent": {"type": "string", "description": "one short sentence, in the reader's language, saying what they want"},
            "terms": {"type": "array", "items": {"type": "string"},
                      "description": "2-8 short search terms or phrases; include both Chinese and English forms of each key concept"},
            "kind": {"type": "string", "enum": ["", "book", "textbook", "paper", "classic"],
                     "description": "only if the reader clearly asked for one type"},
            "lang": {"type": "string", "enum": ["", "zh", "en"], "description": "only if the reader asked for a language"},
            "year_from": {"type": "integer", "description": "0 if not asked"},
            "year_to": {"type": "integer", "description": "0 if not asked"},
        },
        "required": ["intent", "terms", "kind", "lang", "year_from", "year_to"],
    },
}
SYSTEM = ("You are the reference librarian of WenQuest Library. Plan a catalogue search. Use precise technical terms "
          "(for example 柔轮 / flexspline, 有限元 / finite element). Do not invent book titles. Keep terms short.")


def clean(plan: dict) -> dict:
    """Code check on the AI's plan: drop unknown filters, cap term count and length."""
    terms = []
    for t in plan.get("terms") or []:
        t = re.sub(r"\s+", " ", str(t)).strip()[:60]
        if t and t.lower() not in {x.lower() for x in terms}:
            terms.append(t)
    out = {"intent": str(plan.get("intent") or "")[:200], "terms": terms[:8], "filters": {}}
    if plan.get("kind") in KINDS:
        out["filters"]["kind"] = plan["kind"]
    if plan.get("lang") in LANGS:
        out["filters"]["lang"] = plan["lang"]
    for k in ("year_from", "year_to"):
        y = plan.get(k)
        if isinstance(y, int) and 1400 <= y <= 2100:
            out["filters"][k] = y
    return out


def understand(con, llm: L.LLM, q: str) -> dict:
    cached = L.cache_get(con, "understand", q)
    if cached:
        return cached
    plan = clean(llm.structured("understand", SYSTEM, f"Reader's request:\n{q}", TOOL, max_tokens=600))
    if not plan["terms"]:
        plan["terms"] = [q]
    L.cache_put(con, "understand", q, plan)
    return plan
