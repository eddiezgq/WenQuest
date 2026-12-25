"""Catalogue harvesters for sources that publish a JSON/CSV list: OpenStax, Open Textbook Library, Gutenberg."""
from __future__ import annotations

import csv
import html
import io
import json
import re
from collections.abc import Iterator

OPENSTAX_API = "https://openstax.org/apps/cms/api/v2/pages/"
OPENSTAX_FIELDS = ("title,slug,license_name,high_resolution_pdf_url,cover_url,description,book_subjects,"
                   "publish_date,authors,book_state")
OTL_API = "https://open.umn.edu/opentextbooks/textbooks.json"
GUTENBERG_CATALOG = "https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv"
OTL_LANG = {"eng": "en", "spa": "es", "fre": "fr", "chi": "zh", "zho": "zh", "ger": "de"}


def _strip_html(s: str | None) -> str:
    s = re.sub(r"<[^>]+>", " ", s or "")
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def openstax(fetcher, tier: str) -> Iterator[dict]:
    data = json.loads(fetcher.get(OPENSTAX_API, {"type": "books.Book", "fields": OPENSTAX_FIELDS, "limit": "250"}))
    for b in data["items"]:
        if b.get("book_state") not in ("live", "retired", "deprecated"):
            continue  # unlisted books are not public
        slug = b["meta"]["slug"]
        pdf = b.get("high_resolution_pdf_url")
        authors = [a["value"]["name"] for a in b.get("authors") or [] if a.get("value", {}).get("name")]
        yield {
            "source": "openstax", "source_id": slug, "tier": tier, "kind": "textbook",
            "title": b["title"], "authors": authors,
            "year": int(b["publish_date"][:4]) if b.get("publish_date") else None,
            "lang": b["meta"].get("locale", "en")[:2],
            "subjects": [s["subject_name"] for s in b.get("book_subjects") or []],
            "abstract": _strip_html(b.get("description"))[:4000],
            "isbn": [], "doi": None,
            "url": f"https://openstax.org/details/books/{slug}",
            "read_url": pdf,
            "license": b.get("license_name") or "unknown",
            "state": b.get("book_state"),
        }


def open_textbook_library(fetcher, tier: str, max_pages: int | None = None) -> Iterator[dict]:
    url, pages = OTL_API, 0
    while url:
        data = json.loads(fetcher.get(url))
        for b in data["data"]:
            authors = [" ".join(x for x in (c.get("first_name"), c.get("middle_name"), c.get("last_name")) if x)
                       for c in b.get("contributors") or [] if c.get("contribution") in ("Author", "Editor")]
            pdf = next((f["url"] for f in b.get("formats") or [] if f.get("type") == "PDF"), None)
            yield {
                "source": "open_textbook_library", "source_id": str(b["id"]), "tier": tier, "kind": "textbook",
                "title": b["title"], "authors": [a for a in authors if a.strip()],
                "year": b.get("copyright_year"),
                "lang": OTL_LANG.get(b.get("language") or "", (b.get("language") or "")[:2] or None),
                "subjects": [s["name"] for s in b.get("subjects") or []],
                "abstract": _strip_html(b.get("description"))[:4000],
                "isbn": [i for i in (b.get("isbn13"), b.get("isbn10")) if i], "doi": None,
                "url": b.get("url") or f"https://open.umn.edu/opentextbooks/textbooks/{b['id']}",
                "read_url": pdf,
                "license": b.get("license") or "unknown",
            }
        pages += 1
        url = data.get("links", {}).get("next")
        if max_pages and pages >= max_pages:
            return


def _gut_authors(s: str) -> list[str]:
    out = []
    for a in (s or "").split(";"):
        a = re.sub(r",?\s*\d{3,4}\??-\d{0,4}\??|\[[^\]]*\]", "", a).strip(" ,")
        if a:
            out.append(a)
    return out


def gutenberg(fetcher, tier: str) -> Iterator[dict]:
    """Official catalogue file. Full texts are fetched one book at a time, on demand, from the cache path."""
    text = fetcher.get(GUTENBERG_CATALOG).decode("utf-8", "replace")
    for row in csv.DictReader(io.StringIO(text)):
        if row.get("Type") != "Text":
            continue
        n = row["Text#"].strip()
        subjects = [s.strip() for s in (row.get("Subjects") or "").split(";") if s.strip()]
        shelves = [s.replace("Category: ", "").strip() for s in (row.get("Bookshelves") or "").split(";") if s.strip()]
        yield {
            "source": "gutenberg", "source_id": n, "tier": tier, "kind": "book",
            "title": re.sub(r"\s+", " ", row["Title"]).strip(),
            "authors": _gut_authors(row.get("Authors", "")),
            "year": None,  # catalogue "Issued" is the e-text date, not the work's year
            "lang": (row.get("Language") or "").split(";")[0].strip() or None,
            "subjects": (subjects + shelves)[:12],
            "abstract": "",
            "isbn": [], "doi": None,
            "url": f"https://www.gutenberg.org/ebooks/{n}",
            "read_url": f"https://www.gutenberg.org/cache/epub/{n}/pg{n}-images-3.epub",
            "license": "Public domain in the USA",
        }
