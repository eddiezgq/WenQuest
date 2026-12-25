"""Sources queried at search time instead of harvested: Wikisource (zh/en), OpenAlex. Plus tier-C entry links."""
from __future__ import annotations

import json
import re
from urllib.parse import quote

from . import sources

WIKISOURCE = {"zh": "https://zh.wikisource.org/w/api.php", "en": "https://en.wikisource.org/w/api.php"}
OPENALEX = "https://api.openalex.org/works"
LEGAL_DOC = re.compile(r"判决书|裁定书|调解书|决定书|公告|通知$|人民法院")

ENTRY_LINKS = [  # tier C: we only hand over the search, the reader signs in there
    ("ncpssd", "国家哲学社会科学文献中心", "https://www.ncpssd.cn/Literature/articlelist?search_KeyValue={q}"),
    ("nlc_guji", "中华古籍资源库", "http://read.nlc.cn/allSearch/searchList?searchType=all&showType=1&searchWord={q}"),
    ("paper_edu", "中国科技论文在线", "http://www.paper.edu.cn/advanced_search/search?keyword={q}"),
]


def wikisource(fetcher, q: str, lang: str = "zh", limit: int = 5) -> list[dict]:
    data = json.loads(fetcher.get(WIKISOURCE[lang], {
        "action": "query", "list": "search", "srsearch": q, "srlimit": str(limit * 3), "format": "json", "utf8": "1"}))
    out = []
    for h in data.get("query", {}).get("search", []):
        t = h["title"]
        if LEGAL_DOC.search(t):  # court rulings and notices are not books; they crowd out the classics
            continue
        out.append({"source": "wikisource", "title": t, "tier": sources.tier("wikisource"),
                    "url": f"https://{lang}.wikisource.org/wiki/{quote(t.replace(' ', '_'))}",
                    "snippet": re.sub(r"<[^>]+>", "", h.get("snippet", "")), "lang": lang})
    return out[:limit]


def openalex(fetcher, q: str, limit: int = 5) -> list[dict]:
    data = json.loads(fetcher.get(OPENALEX, {"search": q, "per_page": str(limit),
                                             "select": "id,display_name,publication_year,doi,authorships,open_access"}))
    out = []
    for w in data.get("results", []):
        oa = w.get("open_access") or {}
        out.append({"source": "openalex", "title": w.get("display_name") or "", "tier": "B",
                    "year": w.get("publication_year"),
                    "authors": [a["author"]["display_name"] for a in (w.get("authorships") or [])[:3]],
                    "url": oa.get("oa_url") or w.get("doi") or w.get("id"), "doi": w.get("doi"),
                    "open_access": bool(oa.get("is_oa"))})
    return out


def entries(q: str) -> list[dict]:
    reg = sources.registry()
    return [{"source": sid, "name": name, "url": url.format(q=quote(q))}
            for sid, name, url in ENTRY_LINKS if sid in reg]
