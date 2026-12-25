"""Run one source: harvest, store, keep state. Incremental for OAI sources (from = last good day)."""
from __future__ import annotations

import datetime as dt
import time
import traceback

from .. import db, sources
from . import catalogs, oai
from .http import Fetcher

CATALOGS = {"openstax": catalogs.openstax, "open_textbook_library": catalogs.open_textbook_library,
            "gutenberg": catalogs.gutenberg}
HARVESTABLE = list(CATALOGS) + list(oai.ENDPOINTS)   # catalogues first (minutes), big OAI sources last (hours)
FIRST_RUN_YEARS = {"doaj": 10}                         # DOAJ is millions of articles: start with the last 10 years
INTERVAL = {"openstax": 1.0, "open_textbook_library": 1.0, "gutenberg": 2.0}


def run(con, source: str, fetcher=None, full: bool = False, max_pages: int | None = None, log=print) -> int:
    if source not in HARVESTABLE:
        raise KeyError(f"{source} has no harvester")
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
            streams = [oai.harvest(fetcher, source, tier, since=since, set_spec=s, max_pages=max_pages)
                       for s in oai.ENDPOINTS[source]["sets"]]
        for stream in streams:
            for rec in stream:
                db.upsert(con, rec)
                n += 1
                if n % 500 == 0:
                    con.commit()
                    log(f"{source}: {n}")
        con.commit()
        total = con.execute("SELECT COUNT(*) FROM records WHERE source=?", (source,)).fetchone()[0]
        db.set_state(con, source, last_ok=started, count=total)
        con.commit()
        log(f"{source}: done, {n} records this run, {total} in total")
    except Exception as e:  # keep what we got; try again tomorrow
        con.commit()
        db.set_state(con, source, last_error=f"{type(e).__name__}: {e}"[:500])
        con.commit()
        log(traceback.format_exc())
        raise
    return n
