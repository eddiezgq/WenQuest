"""Citations: GB/T 7714-2015, APA 7, IEEE, plus RIS and BibTeX files (Zotero imports both)."""
from __future__ import annotations

import datetime as dt
import re

CJK = re.compile(r"[\u4e00-\u9fff]")


def split_name(a: str) -> tuple[str, str]:
    """(family, given). 'Hefferon, Jim' and 'Jim Hefferon' both give ('Hefferon', 'Jim'). Chinese names stay whole."""
    a = re.sub(r",?\s*(Ph\.?D\.?|D\.Sc\.?|M\.D\.|Jr\.?)$", "", (a or "").strip()).strip(" ,")
    if not a or CJK.search(a):
        return a, ""
    if "," in a:
        fam, giv = a.split(",", 1)
        return fam.strip(), giv.strip()
    parts = a.split()
    return (parts[-1], " ".join(parts[:-1])) if len(parts) > 1 else (a, "")


def initials(given: str, dots: bool = True) -> str:
    bits = [g[0] for g in re.split(r"[\s\-]+", given) if g]
    return " ".join(b + "." for b in bits) if dots else "".join(bits)


def _url(w: dict) -> str | None:
    if w.get("doi"):
        d = w["doi"] if w["doi"].startswith("http") else "https://doi.org/" + re.sub(r"^doi:", "", w["doi"])
        return d
    for r in w.get("records") or []:
        if r.get("url"):
            return r["url"]
    return None


def _type(w: dict) -> str:
    if w["kind"] == "paper":
        return "paper"
    return "book"


def gbt7714(w: dict, today: dt.date | None = None) -> str:
    """作者. 题名[文献类型标识]. 出版年[引用日期]. 获取路径 — fields we do not hold (place, publisher) are left out."""
    today = today or dt.date.today()
    names = []
    for a in w["authors"][:3]:
        fam, giv = split_name(a)
        names.append(fam if not giv else f"{fam.upper()} {initials(giv, dots=False)}")
    if len(w["authors"]) > 3:
        names.append("等" if CJK.search(w["title"]) else "et al")
    url = _url(w)
    code = ("EB/OL" if _type(w) == "paper" else "M/OL") if url else ("J" if _type(w) == "paper" else "M")
    s = (", ".join(names) + ". ") if names else ""
    s += f"{w['title']}[{code}]."
    year = str(w.get("year") or "")
    if url:
        s += f" {year}[{today.isoformat()}]. {url}"
    elif year:
        s += f" {year}."
    return s


def apa(w: dict) -> str:
    names = []
    for a in w["authors"][:20]:
        fam, giv = split_name(a)
        names.append(f"{fam}, {initials(giv)}" if giv else fam)
    who = ", ".join(names[:-1]) + (", & " if len(names) > 1 else "") + names[-1] if names else ""
    year = f"({w['year']})" if w.get("year") else "(n.d.)"
    url = _url(w)
    title = w["title"]
    if who and not who.endswith("."):
        who += "."
    return re.sub(r"\s+", " ", f"{who + ' ' if who else ''}{year}. {title}.{' ' + url if url else ''}").strip()


def ieee(w: dict, n: int = 1) -> str:
    names = []
    for a in w["authors"][:6]:
        fam, giv = split_name(a)
        names.append(f"{initials(giv)} {fam}".strip())
    if len(w["authors"]) > 6:
        names = names[:1] + ["et al."]
    who = (", ".join(names[:-1]) + " and " + names[-1]) if len(names) > 1 else (names[0] if names else "")
    url = _url(w)
    year = f" {w['year']}." if w.get("year") else ""
    online = f" [Online]. Available: {url}" if url else ""
    q = f"\u201c{w['title']},\u201d" if _type(w) == "paper" else f"{w['title']}."
    return re.sub(r"\s+", " ", f"[{n}] {who + ', ' if who else ''}{q}{year}{online}").strip()


def _key(w: dict) -> str:
    fam = re.sub(r"\W", "", split_name(w["authors"][0])[0]) if w["authors"] else "anon"
    word = next((x for x in re.findall(r"[A-Za-z]{4,}", w["title"])), "work")
    return f"{fam.lower() or 'anon'}{w.get('year') or ''}{word.lower()}"


def bibtex(works: list[dict]) -> str:
    out, seen = [], {}
    for w in works:
        k = _key(w)
        seen[k] = seen.get(k, 0) + 1
        if seen[k] > 1:
            k += chr(ord("a") + seen[k] - 2)
        kind = "article" if _type(w) == "paper" else "book"
        fields = [("title", "{" + w["title"] + "}"), ("author", " and ".join(w["authors"]))]
        if w.get("year"):
            fields.append(("year", str(w["year"])))
        if w.get("doi"):
            fields.append(("doi", w["doi"]))
        if w.get("isbn"):
            fields.append(("isbn", w["isbn"][0]))
        url = _url(w)
        if url:
            fields.append(("url", url))
        body = ",\n".join(f"  {k2} = {{{v}}}" for k2, v in fields if v)
        out.append(f"@{kind}{{{k},\n{body}\n}}")
    return "\n\n".join(out) + "\n"


def ris(works: list[dict]) -> str:
    out = []
    for w in works:
        lines = [f"TY  - {'JOUR' if _type(w) == 'paper' else 'BOOK'}", f"TI  - {w['title']}"]
        lines += [f"AU  - {a}" for a in w["authors"]]
        if w.get("year"):
            lines.append(f"PY  - {w['year']}")
        if w.get("doi"):
            lines.append(f"DO  - {w['doi']}")
        for i in w.get("isbn") or []:
            lines.append(f"SN  - {i}")
        url = _url(w)
        if url:
            lines.append(f"UR  - {url}")
        if w.get("abstract"):
            lines.append(f"AB  - {w['abstract'][:2000]}")
        lines.append("ER  - ")
        out.append("\n".join(lines))
    return "\n\n".join(out) + "\n"


STYLES = {"gbt7714": gbt7714, "apa": apa}


def format_list(works: list[dict], style: str) -> str:
    if style == "ieee":
        return "\n".join(ieee(w, i) for i, w in enumerate(works, 1))
    if style == "bibtex":
        return bibtex(works)
    if style == "ris":
        return ris(works)
    fn = STYLES[style]
    lines = [fn(w) for w in works]
    if style == "gbt7714":
        lines = [f"[{i}] {x}" for i, x in enumerate(lines, 1)]
    return "\n".join(lines)
