"""国内版下载页不出现国内版官网禁用词（check_cn.py 的 BANNED）。
2027-01-02：问渠 CAD 0.23.0 的升级说明写了“第一次打开”，“第一”是禁用词，推送检查“国内版官网检查”红了；
这条测试在生成源头（download_page.render("cn")）就抓住它——修之前红、修之后绿。"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]


def test_cn_download_page_has_no_banned_words():
    sys.path.insert(0, str(ROOT / "tools" / "site_cn"))
    sys.path.insert(0, str(ROOT / "tools" / "wqlicense"))
    from check_cn import BANNED, text_of
    from download_page import render
    t = text_of(render("cn"))
    assert [w for w in BANNED if w in t] == []
