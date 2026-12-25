"""wqlab:// links from the learning platform open the right page, and nothing else gets through."""
from wqlab.__main__ import target


def test_lab_link():
    assert target("wqlab://lab/J1-6") == "#/item/J1-6"
    assert target('"wqlab://lab/M2-3/"') == "#/item/M2-3"
    assert target("wqlab://item/J1-1?ticket=abc") == "#/item/J1-1"


def test_bad_links_go_home():
    for u in ("wqlab://", "wqlab://lab/../../etc", "wqlab://lab/j1-6", "http://lab/J1-6", "wqlab://lab/J1-6/x", "wqlab://evil/J1-6"):
        assert target(u) == "#/", u
