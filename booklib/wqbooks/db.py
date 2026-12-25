"""SQLite store: works (one per intellectual work), records (one per source copy), full-text index."""
from __future__ import annotations

import json
import sqlite3
import time
from pathlib import Path

from . import dedupe

SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS works(
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  authors TEXT NOT NULL DEFAULT '[]',
  year INTEGER,
  lang TEXT,
  kind TEXT NOT NULL DEFAULT 'book',
  subjects TEXT NOT NULL DEFAULT '[]',
  abstract TEXT NOT NULL DEFAULT '',
  isbn TEXT NOT NULL DEFAULT '[]',
  doi TEXT,
  updated REAL,
  created REAL,
  container TEXT,
  journal TEXT
);
CREATE TABLE IF NOT EXISTS work_keys(key TEXT PRIMARY KEY, work_id INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS records(
  id INTEGER PRIMARY KEY,
  work_id INTEGER NOT NULL,
  source TEXT NOT NULL,
  source_id TEXT NOT NULL,
  url TEXT,
  read_url TEXT,
  license TEXT,
  tier TEXT NOT NULL,
  local_path TEXT,
  updated REAL,
  UNIQUE(source, source_id)
);
CREATE INDEX IF NOT EXISTS records_work ON records(work_id);
CREATE VIRTUAL TABLE IF NOT EXISTS works_fts USING fts5(title, authors, abstract, subjects, tokenize='trigram');
CREATE TABLE IF NOT EXISTS chunks(
  id INTEGER PRIMARY KEY, work_id INTEGER NOT NULL, seq INTEGER NOT NULL, loc TEXT, text TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS chunks_work ON chunks(work_id);
CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(text, tokenize='trigram');
CREATE TABLE IF NOT EXISTS vec_works(work_id INTEGER PRIMARY KEY, v BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS harvest_state(
  source TEXT PRIMARY KEY, cursor TEXT, last_run REAL, last_ok REAL, count INTEGER DEFAULT 0, last_error TEXT);
CREATE TABLE IF NOT EXISTS reading(work_id INTEGER PRIMARY KEY, position TEXT, updated REAL);
CREATE TABLE IF NOT EXISTS shelves(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, created REAL);
CREATE TABLE IF NOT EXISTS shelf_items(shelf_id INTEGER NOT NULL, work_id INTEGER NOT NULL, note TEXT, added REAL,
  PRIMARY KEY(shelf_id, work_id));
CREATE TABLE IF NOT EXISTS subs(id INTEGER PRIMARY KEY, topic TEXT NOT NULL, terms TEXT NOT NULL, created REAL, seen REAL,
  kind TEXT NOT NULL DEFAULT 'topic', target TEXT);
CREATE TABLE IF NOT EXISTS journals(
  key TEXT PRIMARY KEY, source TEXT NOT NULL, title TEXT NOT NULL, alt_title TEXT, issn TEXT, eissn TEXT, url TEXT,
  publisher TEXT, country TEXT, languages TEXT, subjects TEXT, lcc TEXT, license TEXT, apc TEXT, articles INTEGER,
  updated REAL);
CREATE VIRTUAL TABLE IF NOT EXISTS journals_fts USING fts5(key UNINDEXED, title, alt_title, publisher, subjects,
  tokenize='trigram');
CREATE TABLE IF NOT EXISTS notes(
  id INTEGER PRIMARY KEY, work_id INTEGER NOT NULL, kind TEXT NOT NULL, loc TEXT, quote TEXT, note TEXT,
  color TEXT, created REAL);
"""

TIER_RANK = {"A": 0, "B": 1, "C": 2}


def connect(path: str | Path) -> sqlite3.Connection:
    con = sqlite3.connect(str(path), check_same_thread=False, timeout=120)   # wait for another writer, don't fail
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA busy_timeout=120000")
    con.executescript(SCHEMA)
    cols = {r[1] for r in con.execute("PRAGMA table_info(works)")}
    if "created" not in cols:  # databases made by 0.1 (segment A)
        con.execute("ALTER TABLE works ADD COLUMN created REAL")
        con.execute("UPDATE works SET created = updated")
    for col in ("container", "journal"):
        if col not in cols:
            con.execute(f"ALTER TABLE works ADD COLUMN {col} TEXT")
    scols = {r[1] for r in con.execute("PRAGMA table_info(subs)")}
    if "kind" not in scols:
        con.execute("ALTER TABLE subs ADD COLUMN kind TEXT NOT NULL DEFAULT 'topic'")
        con.execute("ALTER TABLE subs ADD COLUMN target TEXT")
    con.commit()
    con.execute("CREATE INDEX IF NOT EXISTS works_created ON works(created)")
    con.execute("CREATE INDEX IF NOT EXISTS works_journal ON works(journal)")
    return con


def _fts_text(w: dict) -> tuple:
    return (w["title"], " ".join(w.get("authors") or []), w.get("abstract") or "", " ".join(w.get("subjects") or []))


def _merge(old: sqlite3.Row, new: dict) -> dict:
    """Keep existing values, fill gaps from the new record, union list fields."""
    def lst(v):
        return json.loads(v) if isinstance(v, str) else (v or [])
    merged = {
        "title": old["title"] or new["title"],
        "authors": lst(old["authors"]) or new.get("authors") or [],
        "year": old["year"] or new.get("year"),
        "lang": old["lang"] or new.get("lang"),
        "kind": old["kind"] if old["kind"] != "book" else new.get("kind", "book"),
        "subjects": sorted(set(lst(old["subjects"])) | set(new.get("subjects") or [])),
        "abstract": old["abstract"] if len(old["abstract"] or "") >= len(new.get("abstract") or "") else new["abstract"],
        "isbn": sorted(set(lst(old["isbn"])) | set(new.get("isbn") or [])),
        "doi": old["doi"] or new.get("doi"),
        "container": old["container"] or new.get("container"),
        "journal": old["journal"] or new.get("journal"),
    }
    return merged


def upsert(con: sqlite3.Connection, rec: dict) -> int:
    """Insert one harvested record. rec has work fields plus source, source_id, url, read_url, license, tier.

    Returns the work id. Same work from several sources ends up as one work with several records.
    """
    now = time.time()
    keys = dedupe.keys(rec)
    row = con.execute("SELECT work_id FROM records WHERE source=? AND source_id=?",
                      (rec["source"], rec["source_id"])).fetchone()
    work_id = row["work_id"] if row else None
    if work_id is None:
        for k in keys:
            hit = con.execute("SELECT work_id FROM work_keys WHERE key=?", (k,)).fetchone()
            if hit:
                work_id = hit["work_id"]
                break
    w = {f: rec.get(f) for f in ("title", "authors", "year", "lang", "kind", "subjects", "abstract", "isbn", "doi",
                                 "container", "journal")}
    w["authors"] = w["authors"] or []
    w["subjects"] = w["subjects"] or []
    w["isbn"] = w["isbn"] or []
    w["abstract"] = w["abstract"] or ""
    w["kind"] = w["kind"] or "book"
    if work_id is None:
        cur = con.execute(
            "INSERT INTO works(title,authors,year,lang,kind,subjects,abstract,isbn,doi,updated,created,container,journal) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (w["title"], json.dumps(w["authors"], ensure_ascii=False), w["year"], w["lang"], w["kind"],
             json.dumps(w["subjects"], ensure_ascii=False), w["abstract"], json.dumps(w["isbn"]), w["doi"], now, now,
             w["container"], w["journal"]))
        work_id = cur.lastrowid
        merged = w
    else:
        old = con.execute("SELECT * FROM works WHERE id=?", (work_id,)).fetchone()
        merged = _merge(old, w)
        con.execute(
            "UPDATE works SET title=?,authors=?,year=?,lang=?,kind=?,subjects=?,abstract=?,isbn=?,doi=?,updated=?,"
            "container=?,journal=? WHERE id=?",
            (merged["title"], json.dumps(merged["authors"], ensure_ascii=False), merged["year"], merged["lang"],
             merged["kind"], json.dumps(merged["subjects"], ensure_ascii=False), merged["abstract"],
             json.dumps(merged["isbn"]), merged["doi"], now, merged["container"], merged["journal"], work_id))
        con.execute("DELETE FROM works_fts WHERE rowid=?", (work_id,))
    con.execute("INSERT INTO works_fts(rowid,title,authors,abstract,subjects) VALUES(?,?,?,?,?)",
                (work_id, *_fts_text(merged)))
    for k in dedupe.keys(merged) | keys:
        con.execute("INSERT OR IGNORE INTO work_keys(key, work_id) VALUES(?,?)", (k, work_id))
    con.execute(
        """INSERT INTO records(work_id,source,source_id,url,read_url,license,tier,local_path,updated)
           VALUES(?,?,?,?,?,?,?,?,?)
           ON CONFLICT(source,source_id) DO UPDATE SET url=excluded.url, read_url=excluded.read_url,
             license=excluded.license, tier=excluded.tier,
             local_path=COALESCE(excluded.local_path, records.local_path), updated=excluded.updated""",
        (work_id, rec["source"], rec["source_id"], rec.get("url"), rec.get("read_url"), rec.get("license"),
         rec["tier"], rec.get("local_path"), now))
    return work_id


def add_chunks(con: sqlite3.Connection, work_id: int, chunks: list[tuple[str, str]]) -> None:
    """Replace the full-text chunks of a work. chunks = [(loc, text)]."""
    for (cid,) in con.execute("SELECT id FROM chunks WHERE work_id=?", (work_id,)).fetchall():
        con.execute("DELETE FROM chunks_fts WHERE rowid=?", (cid,))
    con.execute("DELETE FROM chunks WHERE work_id=?", (work_id,))
    for seq, (loc, text) in enumerate(chunks):
        cur = con.execute("INSERT INTO chunks(work_id,seq,loc,text) VALUES(?,?,?,?)", (work_id, seq, loc, text))
        con.execute("INSERT INTO chunks_fts(rowid,text) VALUES(?,?)", (cur.lastrowid, text))


def work(con: sqlite3.Connection, work_id: int) -> dict | None:
    row = con.execute("SELECT * FROM works WHERE id=?", (work_id,)).fetchone()
    if not row:
        return None
    d = dict(row)
    for f in ("authors", "subjects", "isbn"):
        d[f] = json.loads(d[f])
    recs = [dict(r) for r in con.execute("SELECT * FROM records WHERE work_id=? ORDER BY tier, source", (work_id,))]
    d["records"] = recs
    d["best_tier"] = min((r["tier"] for r in recs), key=TIER_RANK.get, default="C")
    d["readable"] = any(r["tier"] == "A" and (r["local_path"] or r["read_url"]) for r in recs)
    d["has_fulltext"] = con.execute("SELECT 1 FROM chunks WHERE work_id=? LIMIT 1", (work_id,)).fetchone() is not None
    return d


def set_state(con: sqlite3.Connection, source: str, **kw) -> None:
    con.execute("INSERT OR IGNORE INTO harvest_state(source) VALUES(?)", (source,))
    for k, v in kw.items():
        con.execute(f"UPDATE harvest_state SET {k}=? WHERE source=?", (v, source))
