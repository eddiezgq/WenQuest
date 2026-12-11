"""第 188 轮：官网链接自检（tools/site_linkcheck.py）与首页结构。不联网。"""
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
_spec = importlib.util.spec_from_file_location("site_linkcheck", ROOT / "tools" / "site_linkcheck.py")
lc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(lc)


def test_both_sites_have_no_broken_internal_links():
    assert lc.check_offline("us") == []
    assert lc.check_offline("cn") == []


def test_offline_catches_a_missing_page(tmp_path, monkeypatch):
    (tmp_path / "cn").mkdir()
    (tmp_path / "index.html").write_text('<a href="/there/">ok</a><a href="/gone.html">x</a><a href="/api/v1/x">api</a>'
                                         '<a href="mailto:a@b">m</a><a href="https://example.com/">ext</a>', encoding="utf-8")
    (tmp_path / "there").mkdir()
    (tmp_path / "there" / "index.html").write_text("<p>hi</p>", encoding="utf-8")
    monkeypatch.setattr(lc, "SITE", tmp_path)
    errs = lc.check_offline("us")
    assert errs == ["[us] /index.html: /gone.html -> missing"]


def test_online_flags_empty_and_failing_pages_and_dead_outside_links():
    pages = {
        "https://a.test/": (200, 100, ('<a href="/ok/">1</a><a href="/empty/">2</a><a href="/err/">3</a>'
                                       '<a href="https://dead.test/">4</a><a href="https://beian.miit.gov.cn/">5</a>'
                                       '<a href="https://alive.test/x">6</a>')),
        "https://a.test/ok/": (200, 10, "x"),
        "https://a.test/empty/": (200, 0, ""),
        "https://a.test/err/": (502, 0, ""),
        "https://alive.test/x": (301, 0, ""),
    }
    errs, warns, n = lc.check_online(["https://a.test"], fetcher=lambda u: pages.get(u, (0, 0, "")))
    assert "https://a.test/empty/ -> 200, 0 bytes" in errs
    assert "https://a.test/err/ -> 502, 0 bytes" in errs
    assert any(e.startswith("https://dead.test/") for e in errs)
    assert not any("ok/" in e or "alive" in e for e in errs)
    assert len(warns) == 1 and "beian.miit.gov.cn" in warns[0]
    assert n == 7


def test_empty_homepage_is_an_error():
    errs, _, _ = lc.check_online(["https://b.test"], fetcher=lambda u: (200, 0, ""))
    assert errs == ["https://b.test/ -> 200, 0 bytes"]


def test_homepage_is_for_companies_and_education_moved():
    home = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    edu = (ROOT / "site" / "education" / "index.html").read_text(encoding="utf-8")
    for anchor in ('id="bundle-erp"', 'id="bundle-cad"', 'id="modules"', 'href="/education/"'):
        assert anchor in home
    for anchor in ('id="majors"', 'id="courses"', 'id="enroll"'):
        assert anchor not in home and anchor in edu
    for dead in ("qms.wenquestrobotics.com", "demo.wenquestrobotics.com"):
        assert dead not in home and dead not in edu
    cn = (ROOT / "site" / "cn" / "index.html").read_text(encoding="utf-8")
    assert "云上部署" not in cn and "qms." not in cn
    assert "progress.json" not in home + cn          # 进展内部用，不上官网（Eddie 12-10 22:13）


def test_homepage_media_round_189():
    """第 189 轮：首屏视频有封面和暂停按钮；每段产品短片和封面都在；实测数字来自 proof.json；原创机器人案例页在。"""
    import re
    home = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    media = ROOT / "site" / "media" / "home"
    assert 'id="heroVideo"' in home and 'poster="/media/home/hero.jpg"' in home and 'id="heroPause"' in home
    for f in ("hero-1280.mp4", "hero-854.mp4", "hero.jpg"):
        assert (media / f).stat().st_size > 1000, f
    assert (media / "hero-1280.mp4").stat().st_size <= 4 * 1024 * 1024        # 细则：首屏视频 ≤ 4 MB
    clips = re.findall(r'data-clip="/media/home/(p-[a-z]+)\.mp4"', home)
    assert len(clips) == 6
    for c in clips:
        assert (media / f"{c}.mp4").stat().st_size <= 1024 * 1024 and (media / f"{c}.jpg").exists(), c
    assert sum(p.stat().st_size for p in media.iterdir()) <= 8 * 1024 * 1024   # 整页媒体 ≤ 8 MB
    proof = json.loads((ROOT / "site" / "data" / "proof.json").read_text(encoding="utf-8"))
    for c in proof["cards"]:
        assert c["big"] in home
    for slug in ("teaching-arm", "sewing-loader"):
        page = (ROOT / "site" / "cases" / f"{slug}.html").read_text(encoding="utf-8")
        assert "github.com/eddiezgq/freecad-ai-parts/blob/" in page
        assert f'href="/cases/{slug}.html"' in home


def test_non_ascii_links_are_encoded_before_fetching():
    """12-11 上线后误报：GitHub 上中文文件名的链接要先转码再请求。"""
    assert lc.iri_to_uri("https://github.com/x/y/blob/main/docs/对标-Adams.md") == \
        "https://github.com/x/y/blob/main/docs/%E5%AF%B9%E6%A0%87-Adams.md"
    assert lc.iri_to_uri("https://a.test/p?q=1&r=2") == "https://a.test/p?q=1&r=2"
