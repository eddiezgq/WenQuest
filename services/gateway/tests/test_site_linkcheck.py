"""第 188 轮：官网链接自检（tools/site_linkcheck.py）与首页“最新进展”数据。不联网。"""
import datetime as dt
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
        "https://a.test/": (200, 100, '<a href="/ok/">1</a><a href="/empty/">2</a><a href="/err/">3</a>'
                                      '<a href="https://dead.test/">4</a><a href="https://beian.miit.gov.cn/">5</a>'
                                      '<a href="https://alive.test/x">6</a>'),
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


def test_progress_data_is_complete_and_public_only():
    d = json.loads((ROOT / "site" / "data" / "progress.json").read_text(encoding="utf-8"))
    assert d["items"], "最新进展至少一条"
    for it in d["items"]:
        assert it["zh"].strip() and it["en"].strip()
        dt.date.fromisoformat(it["date"])
        # 仓库公开：不写客户、招标（总控协议）；国内站也不出现学校用语
        for w in ("客户名", "招标", "投标", "tender", "学院", "招生", "学费"):
            assert w not in it["zh"] and w not in it["en"], (w, it)


def test_homepage_is_for_companies_and_education_moved():
    home = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    edu = (ROOT / "site" / "education" / "index.html").read_text(encoding="utf-8")
    for anchor in ('id="bundle-erp"', 'id="bundle-cad"', 'id="modules"', 'id="progress"', 'href="/education/"'):
        assert anchor in home
    for anchor in ('id="majors"', 'id="courses"', 'id="enroll"'):
        assert anchor not in home and anchor in edu
    for dead in ("qms.wenquestrobotics.com", "demo.wenquestrobotics.com"):
        assert dead not in home and dead not in edu
    cn = (ROOT / "site" / "cn" / "index.html").read_text(encoding="utf-8")
    assert 'id="prog"' in cn and "云上部署" not in cn and "qms." not in cn
