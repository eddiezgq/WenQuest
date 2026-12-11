"""Link self-check for the two public websites (round 188).

Offline (push check, no network):
    python3 tools/site_linkcheck.py
  Reads every page of the US site (site/, first two levels, not site/cn) and the China site (site/cn/),
  and checks that each in-site link points to a file that exists, with the same lookup rules as Caddy
  (deploy/site-handle/*.caddy): {path}, {path}/index.html, {path}.html; the China site also serves
  shared media from site/. Links to known non-file routes (gateway API, tool redirects) are skipped.

Online (daily check):
    python3 tools/site_linkcheck.py --online https://wenquestrobotics.com https://wenquestech.online
  Opens each homepage and every same-site page it links to; a page that is not 200 or is empty (0 bytes)
  is an error. Then opens every outside link found on those pages; one that does not answer 2xx/3xx is an
  error, except hosts that only answer inside China (listed in GEO_ONLY), which are warnings.

Exit status 1 when there is any error. --json prints the result as JSON.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"

# Routes Caddy answers without a file in site/ (deploy/Caddyfile, tools-handle/us.caddy).
NON_FILE_PREFIXES = ("/api/", "/vendor/", "/cam", "/bearing", "/eda")
# Same list as deploy/site-handle/cn.caddy @shared_asset.
SHARED_ASSET = re.compile(r"\.(jpg|jpeg|png|webp|svg|mp4|webm|vtt|js|json|glb|woff2|zip|exe|sha256)$", re.IGNORECASE)
# Hosts that refuse or time out from outside China (checked from a US runner): warning, not error.
GEO_ONLY = {"beian.miit.gov.cn", "beian.mps.gov.cn"}
SKIP_SCHEMES = ("mailto:", "tel:", "javascript:", "data:", "#", "sms:")
UA = "Mozilla/5.0 (compatible; WenQuest-linkcheck/1.0; +https://wenquestrobotics.com)"


class _Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links: list[str] = []

    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if k in ("href", "src", "poster") and v:
                if tag == "link" and k == "href" and ("preconnect" in dict(attrs).get("rel", "")):
                    continue
                self.links.append(v.strip())


def links_of(html: str) -> list[str]:
    p = _Links()
    p.feed(html)
    return p.links


# ---------------------------------------------------------------- offline

def _exists(root: Path, path: str) -> bool:
    rel = path.lstrip("/")
    cand = root / rel
    if rel == "" or path.endswith("/"):
        return (cand / "index.html").is_file()
    return cand.is_file() or (cand / "index.html").is_file() or cand.with_name(cand.name + ".html").is_file()


def _site_pages(site: str) -> list[Path]:
    if site == "cn":
        return sorted((SITE / "cn").rglob("*.html"))
    pages = [p for p in SITE.glob("*.html")]
    pages += [p for p in SITE.glob("*/index.html") if p.parts[-2] != "cn"]
    pages += [p for p in SITE.glob("*/*/index.html") if p.parts[-3] != "cn"]
    return sorted(pages)


def check_offline(site: str) -> list[str]:
    root = SITE / "cn" if site == "cn" else SITE
    errs = []
    for page in _site_pages(site):
        rel_page = "/" + page.relative_to(root).as_posix()
        for link in links_of(page.read_text(encoding="utf-8", errors="replace")):
            if link.startswith(SKIP_SCHEMES) or "{{" in link or re.match(r"^[a-z]+://", link, re.IGNORECASE) or link.startswith("//"):
                continue
            path = urllib.parse.urlsplit(link).path
            if not path:
                continue
            path = urllib.parse.unquote(path)
            if not path.startswith("/"):
                path = urllib.parse.urljoin(rel_page, path)
            if path.startswith(NON_FILE_PREFIXES):
                continue
            if _exists(root, path):
                continue
            if site == "cn" and SHARED_ASSET.search(path) and _exists(SITE, path):
                continue
            errs.append(f"[{site}] {rel_page}: {link} -> missing")
    return errs


# ---------------------------------------------------------------- online

def iri_to_uri(url: str) -> str:
    """Percent-encode non-ASCII characters in a link (e.g. Chinese file names on GitHub) so it can be requested."""
    u = urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit((u.scheme, u.netloc.encode("idna").decode("ascii") if u.netloc else u.netloc,
                                    urllib.parse.quote(u.path, safe="/%:@!$&'()*+,;=-._~"),
                                    urllib.parse.quote(u.query, safe="=&%/:+,;-._~"), u.fragment))


def fetch(url: str, timeout: float = 20) -> tuple[int, int, str]:
    """Return (status, bytes, body text). status 0 = no answer."""
    req = urllib.request.Request(iri_to_uri(url), headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read()
            return r.status, len(body), body.decode("utf-8", errors="replace")
    except urllib.error.HTTPError as e:
        return e.code, 0, ""
    except Exception:  # noqa: BLE001 - any network failure counts as "no answer"
        return 0, 0, ""


def check_online(bases: list[str], fetcher=fetch) -> tuple[list[str], list[str], int]:
    errs, warns = [], []
    pages_checked = 0
    outside: dict[str, str] = {}
    for base in bases:
        base = base.rstrip("/")
        host = urllib.parse.urlsplit(base).hostname
        code, size, body = fetcher(base + "/")
        pages_checked += 1
        if code != 200 or size == 0:
            errs.append(f"{base}/ -> {code}, {size} bytes")
            continue
        pages = set()
        for link in links_of(body):
            if link.startswith(SKIP_SCHEMES):
                continue
            url = urllib.parse.urljoin(base + "/", link)
            u = urllib.parse.urlsplit(url)
            if u.scheme not in ("http", "https"):
                continue
            if u.hostname == host:
                if u.path.startswith(NON_FILE_PREFIXES) or SHARED_ASSET.search(u.path):
                    continue
                pages.add(urllib.parse.urlunsplit((u.scheme, u.netloc, u.path or "/", "", "")))
            else:
                outside.setdefault(urllib.parse.urlunsplit((u.scheme, u.netloc, u.path, u.query, "")), base + "/")
        for url in sorted(pages):
            code, size, _ = fetcher(url)
            pages_checked += 1
            if code != 200 or size == 0:
                errs.append(f"{url} -> {code}, {size} bytes")
    for url, src in sorted(outside.items()):
        code, size, _ = fetcher(url)
        if 200 <= code < 400:
            continue
        msg = f"{url} (linked from {src}) -> {code or 'no answer'}"
        (warns if urllib.parse.urlsplit(url).hostname in GEO_ONLY else errs).append(msg)
    return errs, warns, pages_checked + len(outside)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--online", nargs="*", metavar="BASE_URL", help="check the live sites instead of the files")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    if a.online is not None:
        bases = a.online or ["https://wenquestrobotics.com", "https://wenquestech.online"]
        errs, warns, n = check_online(bases)
    else:
        errs, warns = check_offline("us") + check_offline("cn"), []
        n = len(_site_pages("us")) + len(_site_pages("cn"))
    if a.json:
        print(json.dumps({"checked": n, "errors": errs, "warnings": warns}, ensure_ascii=False, indent=1))
    else:
        for w in warns:
            print("warning:", w)
        for e in errs:
            print("ERROR:", e)
        print(f"checked {n}; {len(errs)} errors, {len(warns)} warnings")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
