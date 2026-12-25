"""Subject guides built from holdings, and new-arrival alerts for subscribed topics."""
from __future__ import annotations

import datetime as dt
import json
import time
from pathlib import Path

import yaml

from . import db, search

SUBJECTS_FILE = Path(__file__).resolve().parent.parent / "subjects.yaml"
SECTIONS = [("textbook", {"kind": "textbook"}), ("book", {"kind": "book"}), ("paper", {"kind": "paper"}),
            ("mine", {"kind": "mine"})]


def load() -> list[dict]:
    with open(SUBJECTS_FILE, encoding="utf-8") as f:
        return yaml.safe_load(f)["subjects"]


def _brief(con, wid):
    w = db.work(con, wid)
    return {"id": wid, "title": w["title"], "authors": w["authors"][:3], "year": w["year"], "kind": w["kind"],
            "best_tier": w["best_tier"], "readable": w["readable"]}


def _gather(con, terms, f, limit):
    lists = [search.keyword(con, t, f, limit=40) for t in terms]
    return [wid for wid, _ in search.rrf(*lists)][:limit]


def guide(con, sid: str, per_section: int = 12) -> dict:
    s = next((x for x in load() if x["id"] == sid), None)
    if not s:
        raise KeyError(sid)
    out = {"id": sid, "zh": s["zh"], "en": s["en"], "terms": s["terms"], "sections": {}}
    for name, f in SECTIONS:
        ff = dict(f)
        if name == "paper":
            ff["year_from"] = dt.date.today().year - 3   # recent papers only
        ids = _gather(con, s["terms"], ff, per_section * 2 if name == "paper" else per_section)
        items = [_brief(con, i) for i in ids]
        if name == "paper":
            items = sorted(items, key=lambda x: -(x["year"] or 0))[:per_section]
        out["sections"][name] = items
    return out


def overview(con) -> list[dict]:
    res = []
    for s in load():
        n = len(set(_gather(con, s["terms"], {}, 500)))
        res.append({"id": s["id"], "zh": s["zh"], "en": s["en"], "count": n})
    return res


# ---- subscriptions / new arrivals ----
def subscribe(con, topic: str, terms: list[str] | None = None, kind: str = "topic", target: str | None = None) -> int:
    topic = topic.strip()
    if not topic:
        raise ValueError("empty topic")
    if kind == "journal":
        if not target or not con.execute("SELECT 1 FROM journals WHERE key=?", (target,)).fetchone():
            raise ValueError("unknown journal")
        hit = con.execute("SELECT id FROM subs WHERE kind='journal' AND target=?", (target,)).fetchone()
        if hit:
            return hit[0]
    cur = con.execute("INSERT INTO subs(topic, terms, created, seen, kind, target) VALUES(?,?,?,?,?,?)",
                      (topic, json.dumps(terms or [topic], ensure_ascii=False), time.time(), time.time() - 7 * 86400,
                       kind, target))
    con.commit()
    return cur.lastrowid


def unsubscribe(con, sub_id: int) -> None:
    con.execute("DELETE FROM subs WHERE id=?", (sub_id,))
    con.commit()


def subs(con) -> list[dict]:
    return [{"id": r["id"], "topic": r["topic"], "terms": json.loads(r["terms"]), "seen": r["seen"], "kind": r["kind"],
             "target": r["target"]} for r in con.execute("SELECT * FROM subs ORDER BY id")]


def new_arrivals(con, days: float = 1.0, per_topic: int = 10) -> list[dict]:
    """Works added in the last `days` that match each subscribed topic (keyword match; the AI adds reasons)."""
    since = time.time() - days * 86400
    out = []
    for s in subs(con):
        if s["kind"] == "journal":
            ids = [r[0] for r in con.execute("SELECT id FROM works WHERE journal=? AND created>=? ORDER BY created DESC LIMIT ?",
                                             (s["target"], since, per_topic))]
        else:
            ids = _gather(con, s["terms"], {"since": since}, per_topic)
        out.append({**s, "since": since, "items": [_brief(con, i) for i in ids]})
    return out
