"""AI cataloguing of the owner's files: AI drafts, code checks formats, the owner confirms or edits."""
from __future__ import annotations

import datetime as dt
import json
import re
import time

from .. import db, dedupe
from . import llm as L

SCHEMA = """CREATE TABLE IF NOT EXISTS catalog_drafts(work_id INTEGER PRIMARY KEY, draft TEXT, problems TEXT,
  status TEXT, created REAL);"""

TOOL = {
    "name": "catalogue_record",
    "description": "Draft a catalogue record from the first pages of a document.",
    "input_schema": {
        "type": "object",
        "properties": {
            "title": {"type": "string"}, "authors": {"type": "array", "items": {"type": "string"}},
            "year": {"type": "integer", "description": "0 if not printed in the text"},
            "isbn": {"type": "string", "description": "empty if not printed in the text"},
            "language": {"type": "string", "enum": ["zh", "en", "de", "fr", "es", "other"]},
            "abstract": {"type": "string", "description": "2-4 sentences, in the document's language"},
            "keywords": {"type": "array", "items": {"type": "string"}, "description": "3-8 keywords, Chinese and English"},
            "clc": {"type": "string", "description": "Chinese Library Classification number, e.g. TH132.4"},
            "lcc": {"type": "string", "description": "Library of Congress Classification, e.g. TJ230"},
        },
        "required": ["title", "authors", "year", "isbn", "language", "abstract", "keywords", "clc", "lcc"],
    },
}
SYSTEM = ("You are a cataloguer. Read the first pages and draft a record. Take title, authors, year and ISBN only from "
          "what is printed; if something is not printed, leave it empty or 0 — never guess. Classification numbers "
          "are your proposal and will be checked by a person.")
CLC = re.compile(r"^[A-Z][A-Z0-9]*(\.[0-9]+)*([-/:][0-9A-Z.]+)*$")
LCC = re.compile(r"^[A-Z]{1,3}\d{1,4}(\.\d+)?(\s?\.[A-Z]\d+)*$")


def check(d: dict, text: str) -> tuple[dict, list[str]]:
    """Format checks. Problems are shown next to the draft; bad values are blanked, never silently kept."""
    problems = []
    out = {
        "title": str(d.get("title") or "").strip()[:300],
        "authors": [str(a).strip()[:120] for a in (d.get("authors") or []) if str(a).strip()][:12],
        "year": d.get("year") if isinstance(d.get("year"), int) else 0,
        "isbn": str(d.get("isbn") or "").strip(),
        "language": d.get("language") or "",
        "abstract": str(d.get("abstract") or "").strip()[:2000],
        "keywords": [str(k).strip()[:60] for k in (d.get("keywords") or []) if str(k).strip()][:10],
        "clc": str(d.get("clc") or "").strip().upper(),
        "lcc": str(d.get("lcc") or "").strip().upper(),
    }
    if not out["title"]:
        problems.append("title: empty")
    if out["year"] and not (1400 <= out["year"] <= dt.date.today().year + 1):
        problems.append(f"year {out['year']} out of range, cleared")
        out["year"] = 0
    if out["isbn"]:
        digits = re.sub(r"[^0-9Xx]", "", out["isbn"])
        if not _isbn_ok(digits):
            problems.append(f"ISBN {out['isbn']} fails the checksum, cleared")
            out["isbn"] = ""
        elif digits not in re.sub(r"[^0-9Xx]", "", text):
            problems.append(f"ISBN {out['isbn']} is not printed in the text, cleared")
            out["isbn"] = ""
    if out["clc"] and not CLC.match(out["clc"]):
        problems.append(f"CLC {out['clc']} malformed, cleared")
        out["clc"] = ""
    if out["lcc"] and not LCC.match(out["lcc"]):
        problems.append(f"LCC {out['lcc']} malformed, cleared")
        out["lcc"] = ""
    return out, problems


def _isbn_ok(d: str) -> bool:
    if len(d) == 10:
        s = sum((10 - i) * (10 if c in "Xx" else int(c)) for i, c in enumerate(d))
        return s % 11 == 0
    if len(d) == 13 and d.isdigit():
        return sum(int(c) * (1 if i % 2 == 0 else 3) for i, c in enumerate(d)) % 10 == 0
    return False


def draft(con, llm: L.LLM, work_id: int, file_name: str = "") -> dict:
    con.executescript(SCHEMA)
    chunks = [r[0] for r in con.execute("SELECT text FROM chunks WHERE work_id=? ORDER BY seq LIMIT 12", (work_id,))]
    text = "\n\n".join(chunks)[:9000]
    if not text.strip():
        raise ValueError("no text to catalogue")
    raw = llm.structured("catalog", SYSTEM, f"File name: {file_name}\n\nFirst pages:\n{text}", TOOL, max_tokens=1200)
    rec, problems = check(raw, text)
    con.execute("INSERT OR REPLACE INTO catalog_drafts(work_id, draft, problems, status, created) VALUES(?,?,?,?,?)",
                (work_id, json.dumps(rec, ensure_ascii=False), json.dumps(problems, ensure_ascii=False), "pending", time.time()))
    con.commit()
    return {"work_id": work_id, "draft": rec, "problems": problems, "status": "pending"}


def pending(con) -> list[dict]:
    con.executescript(SCHEMA)
    out = []
    for r in con.execute("SELECT d.work_id, d.draft, d.problems, w.title FROM catalog_drafts d JOIN works w ON w.id=d.work_id "
                         "WHERE d.status='pending' ORDER BY d.created DESC"):
        out.append({"work_id": r[0], "draft": json.loads(r[1]), "problems": json.loads(r[2]), "current_title": r[3]})
    return out


def confirm(con, work_id: int, fields: dict) -> dict:
    """Apply the (possibly edited) draft. Formats are re-checked; nothing reaches the catalogue unconfirmed."""
    con.executescript(SCHEMA)
    row = con.execute("SELECT draft FROM catalog_drafts WHERE work_id=?", (work_id,)).fetchone()
    if not row:
        raise KeyError("no draft for this work")
    merged = {**json.loads(row[0]), **{k: v for k, v in fields.items() if k in TOOL["input_schema"]["properties"]}}
    text = " ".join(r[0] for r in con.execute("SELECT text FROM chunks WHERE work_id=? ORDER BY seq LIMIT 12", (work_id,)))
    rec, problems = check(merged, text + " " + str(fields.get("isbn") or ""))  # an ISBN the owner typed is theirs
    w = db.work(con, work_id)
    subjects = sorted(set(w["subjects"]) | set(rec["keywords"]) | ({f"CLC {rec['clc']}"} if rec["clc"] else set())
                      | ({f"LCC {rec['lcc']}"} if rec["lcc"] else set()))
    isbn = [dedupe.isbn13(rec["isbn"])] if rec["isbn"] and dedupe.isbn13(rec["isbn"]) else w["isbn"]
    con.execute("UPDATE works SET title=?, authors=?, year=?, lang=?, subjects=?, abstract=?, isbn=?, updated=? WHERE id=?",
                (rec["title"] or w["title"], json.dumps(rec["authors"] or w["authors"], ensure_ascii=False),
                 rec["year"] or w["year"], rec["language"] if rec["language"] in ("zh", "en", "de", "fr", "es") else w["lang"],
                 json.dumps(subjects, ensure_ascii=False), rec["abstract"] or w["abstract"], json.dumps(isbn), time.time(),
                 work_id))
    nw = db.work(con, work_id)
    con.execute("DELETE FROM works_fts WHERE rowid=?", (work_id,))
    con.execute("INSERT INTO works_fts(rowid,title,authors,abstract,subjects) VALUES(?,?,?,?,?)",
                (work_id, *db._fts_text(nw)))
    con.execute("DELETE FROM vec_works WHERE work_id=?", (work_id,))   # rebuilt with the new title and abstract
    con.execute("UPDATE catalog_drafts SET status='confirmed', draft=? WHERE work_id=?",
                (json.dumps(rec, ensure_ascii=False), work_id))
    con.commit()
    return {"work_id": work_id, "applied": rec, "problems": problems}


def reject(con, work_id: int) -> None:
    con.executescript(SCHEMA)
    con.execute("UPDATE catalog_drafts SET status='rejected' WHERE work_id=?", (work_id,))
    con.commit()
