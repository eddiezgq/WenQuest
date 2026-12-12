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
  .cmedia .row { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 14px; }
  .cmedia figure { margin: 0; position: relative; border-radius: 6px; overflow: hidden; background: #0b1317; }
  .cmedia video, .cmedia img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .cmedia .side { display: grid; gap: 14px; grid-auto-rows: 1fr; }
  .cmedia figcaption { position: absolute; left: 0; right: 0; bottom: 0; padding: 18px 12px 9px; font-size: 13px; line-height: 1.4;
                       color: #eef3f5; background: linear-gradient(transparent, rgba(5,10,12,.82)); }
  .cmedia .more { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-top: 14px; }
  .cmedia .more figure { aspect-ratio: 16 / 10; }
  .cmedia .vid { aspect-ratio: 16 / 9; }
  @media (max-width: 900px) { .cmedia .row { grid-template-columns: 1fr; } .cmedia .side figure { aspect-ratio: 16 / 10; } }
</style>"""

JS = """<script>(function(){var v=document.querySelectorAll('video[data-auto]');var save=(navigator.connection||{}).saveData,
red=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;v.forEach(function(x){if(save||red){x.controls=true;return;}
var io=new IntersectionObserver(function(e){e.forEach(function(k){if(k.isIntersecting){if(!x.src)x.src=x.dataset.src;x.play().catch(function(){x.controls=true;});}else x.pause();});},{threshold:.25});io.observe(x);});})();</script>"""


def manifest(slug: str) -> dict | None:
    f = ROOT / "site" / "media" / "cases" / slug / "media.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else None


def media_block(slug: str, T, wrap_class: str = "wrap") -> str:
    m = manifest(slug)
    if not m:
        return ""
    base = f"/media/cases/{slug}/"
    st = m.get("stills", [])

    def fig(s, cls=""):
        return (f'<figure class="{cls}"><img src="{base}{s["src"]}" alt="{H.escape(s["en"])}" loading="lazy">'
                f'<figcaption>{T(H.escape(s["zh"]), H.escape(s["en"]))}</figcaption></figure>')
    vcap = m.get("caption", {"zh": "", "en": ""})
    video = (f'<figure class="vid"><video data-auto data-src="{base}{m["video"]}" poster="{base}{m["poster"]}" muted loop playsinline '
             f'preload="none" aria-label="{H.escape(vcap["en"])}"></video>'
             + (f'<figcaption>{T(H.escape(vcap["zh"]), H.escape(vcap["en"]))}</figcaption>' if vcap["en"] else "") + '</figure>')
    side = "".join(fig(s) for s in st[:2])
    more = "".join(fig(s) for s in st[2:])
    return (CSS + f'\n<section class="cmedia"><div class="{wrap_class}"><div class="row">{video}<div class="side">{side}</div></div>'
            + (f'<div class="more">{more}</div>' if more else "") + f'</div></section>\n{JS}\n')
