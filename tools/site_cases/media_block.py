"""第 190 轮：案例页顶部的视频和图片条。素材由 tools/site_cases/case_media.py 录制、截取，放在 site/media/cases/<slug>/，
清单 media.json：{"video": "loop.mp4", "poster": "poster.jpg", "stills": [{"src": "a.jpg", "zh": "…", "en": "…"}, …]}。
没有清单就不出这一块（页面照常生成）。视频静音循环；省流量或减少动态效果时不自动播，点了才播。"""
from __future__ import annotations

import html as H
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

CSS = """<style>
  .cmedia { padding-block: 34px 10px; }
  .cmedia .row { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 18px; align-items: start; }
  .cmedia figure { margin: 0; min-width: 0; }
  .cmedia .pic { display: block; border-radius: 6px; overflow: hidden; background: #0b1317; aspect-ratio: 16 / 9; }
  .cmedia video, .cmedia img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .cmedia .side { display: grid; gap: 18px; }
  .cmedia figcaption { margin-top: 7px; font: 13.5px/1.45 "IBM Plex Sans", "Inter", system-ui, sans-serif; color: #55626a; }
  .cmedia .more { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; margin-top: 18px; }
  @media (max-width: 900px) { .cmedia .row, .cmedia .more { grid-template-columns: 1fr; } }
</style>"""

JS = """<script>(function(){var v=document.querySelectorAll('video[data-auto]');var save=(navigator.connection||{}).saveData,
red=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;v.forEach(function(x){if(save||red){x.controls=true;return;}
var io=new IntersectionObserver(function(e){e.forEach(function(k){if(k.isIntersecting){if(!x.src)x.src=x.dataset.src;x.play().catch(function(){x.controls=true;});}else x.pause();});},{threshold:.25});io.observe(x);});})();</script>"""


def manifest(slug: str) -> dict | None:
    f = ROOT / "site" / "media" / "cases" / slug / "media.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None


def hero_video(slug: str, cls: str) -> str:
    """问渠轴承、问渠凸轮页原来在首屏嵌应用（/bearing/、/cam/ 第 187 轮起改为下载、嵌不出来），换成应用的录屏。"""
    m = manifest(slug)
    if not m:
        return ""
    base = f"/media/cases/{slug}/"
    return (f'<video class="{cls}" data-auto data-src="{base}{m["video"]}" poster="{base}{m["poster"]}" muted loop playsinline '
            f'preload="none" style="width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;display:block;border-radius:6px" aria-label="{H.escape(m["caption"]["en"])}"></video>')


def insert_after_hero(page: str, block: str) -> str:
    """把视频图片条插在首屏（class="hero…"）后面第一个 <section 之前。"""
    i = page.find('class="hero')
    j = page.find("<section", max(i, 0))
    return page if j < 0 or not block else page[:j] + block + page[j:]


def media_block(slug: str, T, wrap_class: str = "wrap", video: bool = True) -> str:
    m = manifest(slug)
    if not m:
        return ""
    if not video:   # 视频已在首屏：这里只放图片
        base = f"/media/cases/{slug}/"
        figs = "".join(f'<figure><a class="pic" href="{base}{s["src"]}" target="_blank" rel="noopener"><img src="{base}{s["src"]}" alt="{H.escape(s["en"])}" loading="lazy"></a>'
                       f'<figcaption>{T(H.escape(s["zh"]), H.escape(s["en"]))}</figcaption></figure>' for s in m.get("stills", []))
        return CSS + f'\n<section class="cmedia"><div class="{wrap_class}"><div class="more">{figs}</div></div></section>\n{JS}\n'

    base = f"/media/cases/{slug}/"
    st = m.get("stills", [])

    def fig(s, cls=""):
        return (f'<figure class="{cls}"><a class="pic" href="{base}{s["src"]}" target="_blank" rel="noopener"><img src="{base}{s["src"]}" alt="{H.escape(s["en"])}" loading="lazy"></a>'
                f'<figcaption>{T(H.escape(s["zh"]), H.escape(s["en"]))}</figcaption></figure>')
    vcap = m.get("caption", {"zh": "", "en": ""})
    video = (f'<figure class="vid"><span class="pic"><video data-auto data-src="{base}{m["video"]}" poster="{base}{m["poster"]}" muted loop playsinline '
             f'preload="none" aria-label="{H.escape(vcap["en"])}"></video></span>'
             + (f'<figcaption>{T(H.escape(vcap["zh"]), H.escape(vcap["en"]))}</figcaption>' if vcap["en"] else "") + '</figure>')
    side = "".join(fig(s) for s in st[:2])
    more = "".join(fig(s) for s in st[2:])
    return (CSS + f'\n<section class="cmedia"><div class="{wrap_class}"><div class="row">{video}<div class="side">{side}</div></div>'
            + (f'<div class="more">{more}</div>' if more else "") + f'</div></section>\n{JS}\n')
