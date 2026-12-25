"""Generic OAI-PMH (oai_dc) harvester: arXiv, OAPEN, DOAB, DOAJ."""
from __future__ import annotations

import re
from collections.abc import Iterator

from lxml import etree

NS = {"o": "http://www.openarchives.org/OAI/2.0/", "dc": "http://purl.org/dc/elements/1.1/"}
LANG = {"eng": "en", "en": "en", "english": "en", "chi": "zh", "zho": "zh", "zh": "zh", "chinese": "zh",
        "ger": "de", "deu": "de", "de": "de", "fre": "fr", "fra": "fr", "fr": "fr", "spa": "es", "es": "es"}

ENDPOINTS = {
    "arxiv": {"url": "https://export.arxiv.org/oai2", "kind": "paper", "interval": 3.0,
              "sets": ["cs", "math", "physics", "eess", "stat"]},
    "oapen": {"url": "https://library.oapen.org/oai/request", "kind": "book", "interval": 2.0, "sets": [None]},
    "doab": {"url": "https://directory.doabooks.org/oai/request", "kind": "book", "interval": 2.0, "sets": [None]},
    "doaj": {"url": "https://doaj.org/oai.article", "kind": "paper", "interval": 2.0, "sets": [None]},
    # PubMed Central: one OAI set per journal; which journals is decided at run time (journals.pmc_sets)
    "pmc": {"url": "https://pmc.ncbi.nlm.nih.gov/api/oai/v1/mh/", "kind": "paper", "interval": 0.5, "sets": []},
}
ISSN = re.compile(r"^\d{4}-\d{3}[\dXx]$")


def _year(dates: list[str]) -> int | None:
    for d in dates:
        m = re.match(r"(\d{4})", d.strip())
        if m:
            return int(m.group(1))
    return None


def parse_record(rec: etree._Element, source: str, kind: str, tier: str) -> dict | None:
    header = rec.find("o:header", NS)
    if header is None or header.get("status") == "deleted":
        return None
    ident = header.findtext("o:identifier", namespaces=NS)
    dc = rec.find(".//{http://www.openarchives.org/OAI/2.0/oai_dc/}dc")
    if dc is None:
        return None

    def all_(tag):
        return [(e.text or "").strip() for e in dc.findall(f"dc:{tag}", NS) if (e.text or "").strip()]

    titles = all_("title")
    if not titles:
        return None
    ids = all_("identifier")
    urls = [i for i in ids if i.startswith("http")]
    doi = next((i for i in ids if re.match(r"(https?://(dx\.)?doi\.org/|doi:)?10\.\d+/", i, re.IGNORECASE)), None)
    isbn = [re.sub(r"^(urn:)?isbn:?\s*", "", i, flags=re.IGNORECASE) for i in ids if re.match(r"(urn:)?isbn", i, re.IGNORECASE)]
    isbn += [m.group(0) for i in ids if i.startswith("ONIX_") for m in [re.search(r"97[89]\d{10}", i)] if m]  # OAPEN/DOAB
    pdfs = [u for u in urls if re.search(r"/bitstream/.+\.pdf$", u, re.IGNORECASE)]
    langs = [LANG.get(x.lower(), x.lower()[:2]) for x in all_("language")]
    ids = [i for i in ids if not i.startswith("https://pubmed.")] if source == "pmc" else ids
    url = next((u for u in urls if "arxiv.org/abs" in u or "handle" in u or "doabooks" in u or "/articles/PMC" in u
                or "doaj.org/article" in u), urls[0] if urls else None)
    container, journal = None, None
    src = all_("source")
    if source == "doaj":
        issns = [i.upper() for i in ids if ISSN.match(i)]
        journal = issns[0] if issns else None
        container = re.split(r",\s*(Vol|Iss|Pp)\b", src[0])[0].strip() if src else None
    elif source == "pmc":
        sets = [e.text for e in header.findall("o:setSpec", NS) if e.text and e.text != "pmc-open"]
        journal = f"pmc:{sets[0]}" if sets else None
        container = src[0] if src else None
    if url and url.startswith("http://"):
        url = "https://" + url[7:]
    return {
        "source": source, "source_id": ident, "tier": tier, "kind": kind,
        "title": re.sub(r"\s+", " ", titles[0]),
        "authors": all_("creator"),
        "year": _year([(e.text or "") for e in dc.findall("dc:date", NS) if e.get("type") == "Issued"] + all_("date")),
        "lang": langs[0] if langs else ("en" if source == "arxiv" else None),
        "subjects": all_("subject")[:12],
        "abstract": re.sub(r"\s+", " ", " ".join(all_("description")))[:4000],
        "isbn": isbn, "doi": doi,
        "url": url, "read_url": pdfs[0] if pdfs else url,
        "license": "; ".join(all_("rights")) or None,
        "container": container, "journal": journal,
    }


def harvest(fetcher, source: str, tier: str, since: str | None = None, set_spec: str | None = None,
            max_pages: int | None = None) -> Iterator[dict]:
    ep = ENDPOINTS[source]
    params = {"verb": "ListRecords", "metadataPrefix": "oai_dc"}
    if since:
        params["from"] = since
    if set_spec:
        params["set"] = set_spec
    pages = 0
    while True:
        root = etree.fromstring(fetcher.get(ep["url"], params))
        err = root.find("o:error", NS)
        if err is not None:
            if err.get("code") == "noRecordsMatch":
                return
            raise RuntimeError(f"OAI error {err.get('code')}: {err.text}")
        for rec in root.iterfind(".//o:ListRecords/o:record", NS):
            r = parse_record(rec, source, ep["kind"], tier)
            if r:
                yield r
        pages += 1
        tok = root.find(".//o:resumptionToken", NS)
        if tok is None or not (tok.text or "").strip() or (max_pages and pages >= max_pages):
            return
        params = {"verb": "ListRecords", "resumptionToken": tok.text.strip()}
