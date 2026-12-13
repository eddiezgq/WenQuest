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


# ---- 第 190 轮：美国站默认英文；英文模式下看不到中文 ----
import re as _re
from html.parser import HTMLParser as _HP

_VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class _EnText(_HP):
    """收集英文模式下看得见的文字：data-zh 元素（连同子元素）、script、style、template 里的都不算。"""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.hide, self.out = [], 0, []

    def handle_starttag(self, tag, attrs):
        if tag in _VOID:
            return
        a = dict(attrs)
        hidden = "data-zh" in a or tag in ("script", "style", "template", "noscript")
        self.stack.append(hidden)
        self.hide += hidden

    def handle_endtag(self, tag):
        if tag in _VOID or not self.stack:
            return
        self.hide -= self.stack.pop()

    def handle_data(self, data):
        if not self.hide:
            self.out.append(data)


def _cjk_in_english(path: Path) -> list[str]:
    p = _EnText()
    p.feed(path.read_text(encoding="utf-8"))
    return _re.findall(r"[一-鿿]+", "".join(p.out))


# 品牌字样英文模式下照样显示：名字、校训诗句（旁边有英文）、切换按钮
_BRAND = {"问渠", "问渠教育", "问渠那得清如许", "为有源头活水来", "中文", "中"}

US_PAGES = ["index.html", "education/index.html", "videos.html"] + [
    f"cases/{n}.html" for n in ("index", "teaching-arm", "sewing-loader", "scara", "cobot-joint", "lockstitch",
                                "bearing", "cam", "digital-thread", "video3d")]


def test_us_pages_default_to_english_round_190():
    site = ROOT / "site"
    for rel in US_PAGES:
        f = site / rel
        txt = f.read_text(encoding="utf-8")
        assert '<html lang="en">' in txt, f"{rel}: 美国站页面源码要写 lang=\"en\"（打开先显示英文）"
        cjk = [w for w in _cjk_in_english(f) if w not in _BRAND]
        assert sum(map(len, cjk)) <= 20, f"{rel}: 英文模式下还看得见中文：{cjk[:12]}"


def _home_links(rel="index.html") -> list[str]:
    txt = (ROOT / "site" / rel).read_text(encoding="utf-8")
    out = []
    for h in _re.findall(r'href="(/[^"#?]*)', txt):
        if h.startswith(("/vendor/", "/media/")) or h.endswith((".css", ".svg", ".js", ".json", ".xml")):
            continue
        out.append(h)
    return sorted(set(out))


# 首页上明写“（中文）”的帮助、条款与隐私（英文版另有）以外，英文访客从首页点进去的每一页都要是英文
_HOME_EXEMPT = {"/help/", "/bearing/", "/cam/"}   # 后两个是工具页（deploy/tools-handle，不在 site/ 里），12-13 线上核对为英文


def test_every_page_linked_from_the_english_home_is_english_round_190b():
    """第 190 轮补（Eddie 12-13“明明没有好”）：只查 /cases/ 漏了首页上的 Sewing machines、Digital factory 等入口。"""
    site = ROOT / "site"
    bad = []
    for h in _home_links():
        if h in _HOME_EXEMPT:
            continue
        f = site / h.lstrip("/")
        if h.endswith("/") or f.is_dir():
            f = f / "index.html"
        elif not f.suffix:
            f = f.with_suffix(".html")
        assert f.is_file(), f"首页链接 {h} 找不到文件 {f}"
        txt = f.read_text(encoding="utf-8")
        if '<html lang="en"' not in txt:
            bad.append(f"{h}: 不是默认英文")
            continue
        cjk = [w for w in _cjk_in_english(f) if w not in _BRAND]
        if sum(map(len, cjk)) > 20:
            bad.append(f"{h}: 英文模式下还看得见中文 {cjk[:8]}")
    assert not bad, "\n".join(bad)


def test_home_case_cards_have_pictures_round_190b():
    txt = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    block = txt[txt.index('<div class="ccards">'):]
    block = block[:block.index("</div>")]
    cards = _re.findall(r"<a [^>]*>(.*?)</a>", block, flags=_re.S)
    assert len(cards) >= 6
    for c in cards:
        m = _re.search(r'<img src="(/media/[^"]+)"', c)
        assert m, f"首页案例卡片没有图：{c[:80]}"
        assert (ROOT / "site" / m.group(1).lstrip("/")).is_file(), m.group(1)


def test_robot_report_translations_keep_every_number_round_190():
    """英文译本不许丢数、改数（多出的只能是 3D、5-axis、step 1 这类把中文数字写成阿拉伯数字的）。"""
    import collections
    num = _re.compile(r"-?\d+(?:\.\d+)?(?:e-?\d+)?")
    for slug in ("teaching-arm", "sewing-loader"):
        d = ROOT / "tools" / "site_cases" / "robots" / slug
        zh, en = (d / "report.md").read_text(encoding="utf-8"), (d / "report.en.md").read_text(encoding="utf-8")
        a, b = collections.Counter(num.findall(zh)), collections.Counter(num.findall(en))
        assert not (a - b), f"{slug}: 译本少了这些数：{dict(a - b)}"
        assert set(b - a) <= {"1", "3", "5"}, f"{slug}: 译本多出这些数：{dict(b - a)}"
        assert zh.count("\n") == en.count("\n"), f"{slug}: 译本行数与原文不同"


def test_case_pages_have_video_and_pictures_round_190():
    """第二版素材（问渠 CAD 渲染、三维仿真视频电影片、软件演示片）：每个案例页 ≥ 1 段视频、≥ 2 张图；每段视频 ≤ 2 MB、
    每页素材 ≤ 2.5 MB，这一轮合计 ≤ 20 MB；不再嵌 /bearing/、/cam/（已改下载）。数字主线页的片子要等数字工厂现场录，暂不查。"""
    site = ROOT / "site"
    media = site / "media" / "cases"
    total = 0
    for slug in ("teaching-arm", "sewing-loader", "scara", "cobot-joint", "lockstitch", "bearing", "cam", "video3d"):
        page = (site / "cases" / f"{slug}.html").read_text(encoding="utf-8")
        assert page.count("<video") >= 1, f"{slug}: 没有视频"
        assert len(_re.findall(r'<img [^>]*src="/media/cases/' + slug, page)) >= 2, f"{slug}: 图片少于 2 张"
        assert "<iframe" not in page, f"{slug}: 还在嵌应用页面"
        m = json.loads((media / slug / "media.json").read_text(encoding="utf-8"))
        files = {m["video"], m["poster"], "media.json"} | {s["src"] for s in m["stills"]}
        assert {f.name for f in (media / slug).iterdir()} == files, f"{slug}: 目录里的文件与 media.json 对不上"
        assert (media / slug / m["video"]).stat().st_size <= 2 * 1024 * 1024, f"{slug}: 视频超过 2 MB"
        size = sum(f.stat().st_size for f in (media / slug).iterdir())
        assert size <= 2.5 * 1024 * 1024, f"{slug}: 素材 {size // 1024} KB 超过 2.5 MB"
        total += size
    for f in (site / "cases" / "models").iterdir():
        total += f.stat().st_size
    assert total <= 20 * 1024 * 1024, f"这一轮素材合计 {total // 1024} KB 超过 20 MB"
    idx = (site / "cases" / "index.html").read_text(encoding="utf-8")
    assert "teaching-arm.html" in idx and "sewing-loader.html" in idx, "案例总览要列出两台原创机器人"
