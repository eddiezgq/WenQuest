"""Run one source: harvest, store, keep state. Incremental for OAI sources (from = last good day)."""
from __future__ import annotations

import datetime as dt
import time
import traceback

from .. import db, journals, sources
from . import catalogs, oai
from .http import Fetcher

CATALOGS = {"openstax": catalogs.openstax, "open_textbook_library": catalogs.open_textbook_library,
            "gutenberg": catalogs.gutenberg}
JOURNAL_LISTS = {"doaj_journals": ("doaj", journals.harvest_doaj), "pmc_journals": ("pmc", journals.harvest_pmc)}
# journal lists and catalogues first (minutes), big OAI sources last (hours)
HARVESTABLE = list(JOURNAL_LISTS) + list(CATALOGS) + ["oapen", "doab", "pmc", "arxiv", "doaj"]
FIRST_RUN_YEARS = {"doaj": 10, "pmc": 5}                         # DOAJ is millions of articles: start with the last 10 years
INTERVAL = {"openstax": 1.0, "open_textbook_library": 1.0, "gutenberg": 2.0}


def run(con, source: str, fetcher=None, full: bool = False, max_pages: int | None = None, log=print) -> int:
    if source not in HARVESTABLE:
        raise KeyError(f"{source} has no harvester")
    if source in JOURNAL_LISTS:
        reg, fn = JOURNAL_LISTS[source]
        sources.tier(reg)                          # must be registered
        fetcher = fetcher or Fetcher(min_interval=1.0)
        db.set_state(con, source, last_run=time.time(), last_error=None)
        try:
            n = fn(con, fetcher, log=log)
        except Exception as e:
            db.set_state(con, source, last_error=f"{type(e).__name__}: {e}"[:500])
            con.commit()
            raise
        db.set_state(con, source, last_ok=time.time(), count=n)
        con.commit()
        return n
    tier = sources.tier(source)
    fetcher = fetcher or Fetcher(min_interval=oai.ENDPOINTS.get(source, {}).get("interval", INTERVAL.get(source, 2.0)))
    started = time.time()
    db.set_state(con, source, last_run=started, last_error=None)
    con.commit()
    n = 0
    try:
        if source in CATALOGS:
            kw = {"max_pages": max_pages} if source == "open_textbook_library" else {}
            streams = [CATALOGS[source](fetcher, tier, **kw)]
        else:
            row = con.execute("SELECT last_ok FROM harvest_state WHERE source=?", (source,)).fetchone()
            since = None
            if row and row["last_ok"] and not full:
                since = (dt.datetime.fromtimestamp(row["last_ok"], dt.timezone.utc) - dt.timedelta(days=1)).strftime("%Y-%m-%d")
            elif source in FIRST_RUN_YEARS:
                since = (dt.date.today() - dt.timedelta(days=365 * FIRST_RUN_YEARS[source])).isoformat()
            sets = journals.pmc_sets(con) if source == "pmc" else oai.ENDPOINTS[source]["sets"]
            streams = [oai.harvest(fetcher, source, tier, since=since, set_spec=s, max_pages=max_pages) for s in sets]
        # Records are collected in memory and written in short bursts, so the database is never held for writing while
        # we wait on the network (12-25: a long write transaction across slow OAI pages locked the AI librarian out).
        batch: list = []
        t0 = time.monotonic()

        def flush():
            nonlocal n, t0
            if batch:
                for r in batch:
                    db.upsert(con, r)
                con.commit()
                before, n = n, n + len(batch)
                batch.clear()
                if n // 500 > before // 500:
                    log(f"{source}: {n}")
            t0 = time.monotonic()

        for stream in streams:
            try:
                for rec in stream:
                    batch.append(rec)
                    if len(batch) >= 200 or time.monotonic() - t0 >= 5:
                        flush()
            except RuntimeError as e:
                if source != "pmc":
                    flush()
                    raise
                log(f"pmc: one journal skipped ({e})")   # a renamed or closed journal must not stop the others
        flush()
        con.commit()
        total = con.execute("SELECT COUNT(*) FROM records WHERE source=?", (source,)).fetchone()[0]
        db.set_state(con, source, last_ok=started, count=total)
        con.commit()
        log(f"{source}: done, {n} records this run, {total} in total")
    except Exception as e:  # keep what we got; try again tomorrow
        try:
            flush()
        except Exception:
            pass
        con.commit()
        db.set_state(con, source, last_error=f"{type(e).__name__}: {e}"[:500])
        con.commit()
        log(traceback.format_exc())
        raise
    return n
