"""Journal navigation: the DOAJ journal list (CC BY-SA 4.0, attributed on the page) and the PubMed Central
journal list; journal pages with their latest articles; which PMC journals to harvest."""
from __future__ import annotations

import csv
import io
import json
import re
import time
from pathlib import Path

import yaml
from lxml import etree

from . import search, subjects

CONFIG = Path(__file__).resolve().parent.parent / "journals.yaml"
DOAJ_CSV = "https://doaj.org/csv"
PMC_OAI = "https://pmc.ncbi.nlm.nih.gov/api/oai/v1/mh/"
NS = {"o": "http://www.openarchives.org/OAI/2.0/"}
ATTRIBUTION = {"doaj": "期刊信息来自 DOAJ（CC BY-SA 4.0） / Journal data: DOAJ, CC BY-SA 4.0",
               "pmc": "期刊来自 PubMed Central / Journal list: PubMed Central"}
LANG = {"english": "en", "chinese": "zh", "german": "de", "french": "fr", "spanish": "es", "portuguese": "pt",
        "russian": "ru", "japanese": "ja", "korean": "ko", "italian": "it", "indonesian": "id", "turkish": "tr",
        "persian": "fa", "arabic": "ar", "polish": "pl", "ukrainian": "uk"}


def config() -> dict:
    with open(CONFIG, encoding="utf-8") as f:
        return yaml.safe_load(f)


def _put(con, j: dict) -> None:
    con.execute("""INSERT OR REPLACE INTO journals(key, source, title, alt_title, issn, eissn, url, publisher, country,
                   languages, subjects, lcc, license, apc, articles, updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (j["key"], j["source"], j["title"], j.get("alt_title"), j.get("issn"), j.get("eissn"), j.get("url"),
                 j.get("publisher"), j.get("country"), json.dumps(j.get("languages") or []),
                 json.dumps(j.get("subjects") or [], ensure_ascii=False), json.dumps(j.get("lcc") or []),
                 j.get("license"), j.get("apc"), j.get("articles"), time.time()))
    con.execute("DELETE FROM journals_fts WHERE key=?", (j["key"],))
    con.execute("INSERT INTO journals_fts(key, title, alt_title, publisher, subjects) VALUES(?,?,?,?,?)",
                (j["key"], j["title"], j.get("alt_title") or "", j.get("publisher") or "", " ".join(j.get("subjects") or [])))


def harvest_doaj(con, fetcher, log=print) -> int:
    text = fetcher.get(DOAJ_CSV).decode("utf-8-sig", "replace")
    n = 0
    for row in csv.DictReader(io.StringIO(text)):
        issn = (row.get("Journal ISSN (print version)") or "").strip().upper()
        eissn = (row.get("Journal EISSN (online version)") or "").strip().upper()
        key = issn or eissn
        if not key or not row.get("Journal title"):
            continue
        langs = [LANG.get(x.strip().lower(), x.strip().lower()[:2]) for x in (row.get("Languages in which the journal "
                 "accepts manuscripts") or "").split(",") if x.strip()]
        subj = [x.strip() for x in re.split(r"\|", row.get("Subjects") or "") if x.strip()]
        subj = [re.sub(r"^[^:]+:\s*", "", x) for x in subj]
        kw = [x.strip() for x in (row.get("Keywords") or "").split(",") if x.strip()]
        apc = (row.get("APC") or "").strip()
        amount = (row.get("APC amount") or "").strip()
        try:
            articles = int(row.get("Number of Article Records") or 0)
        except ValueError:
            articles = None
        _put(con, {"key": key, "source": "doaj", "title": row["Journal title"].strip(),
                   "alt_title": (row.get("Alternative title") or "").strip() or None, "issn": issn or None,
                   "eissn": eissn or None, "url": (row.get("Journal URL") or "").strip() or None,
                   "publisher": (row.get("Publisher") or "").strip() or None,
                   "country": (row.get("Country of publisher") or "").strip() or None,
                   "languages": langs, "subjects": list(dict.fromkeys(subj + kw))[:16],
                   "lcc": [x.strip() for x in (row.get("LCC Codes") or "").split("|") if x.strip()],
                   "license": (row.get("Journal license") or "").strip() or None,
                   "apc": ("No" if apc.lower() == "no" else f"Yes {amount}".strip()) if apc else None,
                   "articles": articles})
        n += 1
        if n % 2000 == 0:
            con.commit()
            log(f"doaj journals: {n}")
    con.commit()
    log(f"doaj journals: {n}")
    return n


def harvest_pmc(con, fetcher, log=print) -> int:
    params, n = {"verb": "ListSets"}, 0
    while True:
        root = etree.fromstring(fetcher.get(PMC_OAI, params))
        for s in root.iterfind(".//o:set", NS):
            spec, name = s.findtext("o:setSpec", namespaces=NS), s.findtext("o:setName", namespaces=NS)
            if not spec or not name or spec == "pmc-open":
                continue
            pub = s.findtext(".//{http://purl.org/dc/elements/1.1/}publisher")
            url = s.findtext(".//{http://purl.org/dc/elements/1.1/}identifier")
            _put(con, {"key": f"pmc:{spec}", "source": "pmc", "title": name.strip(), "publisher": pub, "url": url,
                       "languages": ["en"], "subjects": []})
            n += 1
        tok = root.find(".//o:resumptionToken", NS)
        if tok is None or not (tok.text or "").strip():
            break
        params = {"verb": "ListSets", "resumptionToken": tok.text.strip()}
    con.commit()
    log(f"pmc journals: {n}")
    return n


def pmc_sets(con) -> list[str]:
    """Default PMC journals plus every PMC journal the owner subscribed to."""
    sets = list(config().get("pmc_sets") or [])
    for r in con.execute("SELECT target FROM subs WHERE kind='journal' AND target LIKE 'pmc:%'"):
        sets.append(r[0][4:])
    return list(dict.fromkeys(sets))


def _row(con, r) -> dict:
    d = dict(r)
    for f in ("languages", "subjects", "lcc"):
        d[f] = json.loads(d[f] or "[]")
    d["held"] = con.execute("SELECT COUNT(*) FROM works WHERE journal=?", (d["key"],)).fetchone()[0]
    return d


def _subject_match(sid: str) -> tuple[list[str], list[str]]:
    s = next((x for x in subjects.load() if x["id"] == sid), None)
    if not s:
        raise KeyError(sid)
    return s["terms"], (config().get("lcc") or {}).get(sid, [])


def find(con, q: str = "", subject: str = "", lang: str = "", source: str = "", page: int = 1, size: int = 30) -> dict:
    where, args = ["1=1"], []
    if q.strip():
        t = q.strip()
        if len(t) >= 3:
            where.append("j.key IN (SELECT key FROM journals_fts WHERE journals_fts MATCH ?)")
            args.append(search._fts_phrase(t))
        else:
            where.append("(j.title LIKE ? OR j.alt_title LIKE ?)")
            args += [f"%{t}%"] * 2
    if subject:
        terms, lccs = _subject_match(subject)
        ors = [f"j.lcc LIKE '%\"{c}%'" for c in lccs if re.fullmatch(r"[A-Z0-9.]+", c)]
        for term in terms:
            ors.append("(j.title LIKE ? OR j.subjects LIKE ?)")
            args += [f"%{term}%"] * 2
        where.append("(" + " OR ".join(ors) + ")")
    if lang:
        where.append("j.languages LIKE ?")
        args.append(f'%"{lang}"%')
    if source:
        where.append("j.source = ?")
        args.append(source)
    w = " AND ".join(where)
    total = con.execute(f"SELECT COUNT(*) FROM journals j WHERE {w}", args).fetchone()[0]
    rows = con.execute(f"SELECT j.* FROM journals j WHERE {w} ORDER BY (SELECT COUNT(*) FROM works x WHERE x.journal=j.key) DESC,"
                       f" COALESCE(j.articles,0) DESC, j.title LIMIT ? OFFSET ?", [*args, size, (page - 1) * size]).fetchall()
    return {"total": total, "page": page, "size": size, "items": [_row(con, r) for r in rows]}


def detail(con, key: str, limit: int = 30) -> dict | None:
    r = con.execute("SELECT * FROM journals WHERE key=?", (key,)).fetchone()
    if not r:
        return None
    d = _row(con, r)
    d["attribution"] = ATTRIBUTION.get(d["source"], "")
    d["harvested"] = d["source"] == "doaj" or (d["source"] == "pmc" and key[4:] in pmc_sets(con))
    d["latest"] = [{"id": x["id"], "title": x["title"], "authors": json.loads(x["authors"])[:3], "year": x["year"]}
                   for x in con.execute("SELECT id, title, authors, year FROM works WHERE journal=? "
                                        "ORDER BY COALESCE(year,0) DESC, created DESC LIMIT ?", (key, limit))]
    d["subscribed"] = con.execute("SELECT id FROM subs WHERE kind='journal' AND target=?", (key,)).fetchone() is not None
    return d


def openalex_latest(fetcher, journal: dict, n: int = 10) -> list[dict]:
    """Latest articles of a journal from OpenAlex (live). Needs an ISSN."""
    issn = journal.get("eissn") or journal.get("issn")
    if not issn:   # PubMed Central lists give no ISSN: find the journal in OpenAlex by its exact title
        found = json.loads(fetcher.get("https://api.openalex.org/sources", {
            "search": journal["title"], "per_page": "5", "select": "display_name,issn_l"})).get("results", [])
        issn = next((x["issn_l"] for x in found if x.get("issn_l")
                     and x.get("display_name", "").strip().lower() == journal["title"].strip().lower()), None)
        if not issn:
            return []
    data = json.loads(fetcher.get("https://api.openalex.org/works", {
        "filter": f"primary_location.source.issn:{issn}", "sort": "publication_date:desc", "per_page": str(n),
        "select": "id,display_name,publication_date,doi,authorships,open_access"}))
    return [{"title": w.get("display_name") or "", "date": w.get("publication_date"),
             "authors": [a["author"]["display_name"] for a in (w.get("authorships") or [])[:3]],
             "url": (w.get("open_access") or {}).get("oa_url") or w.get("doi") or w.get("id")}
            for w in data.get("results", [])]
