import pytest
from conftest import make_files
from fastapi.testclient import TestClient

from wqbooks import app as appmod
from wqbooks import embed
from wqbooks.harvest import run


@pytest.fixture
def client(cfg, fake):
    a = appmod.create(cfg, embedder=embed.HashEmbedder(), fetcher=fake, live_fetcher=fake)
    for s in ("openstax", "open_textbook_library", "gutenberg"):
        run.run(a.state.con, s, fetcher=fake, log=lambda *_: None)
    return TestClient(a)


def test_pages_and_search(client):
    assert "问渠图书馆" in client.get("/").text
    assert "pdf.min.mjs" in client.get("/reader").text
    r = client.get("/api/search", params={"q": "Romeo"}).json()
    assert r["total"] >= 1 and r["results"][0]["title"] == "Romeo and Juliet"
    assert any(e["source"] == "ncpssd" for e in r["entries"])


def test_live_failures_do_not_break(client):
    r = client.get("/api/live", params={"q": "论语"}).json()
    assert set(r) == {"wikisource_zh", "wikisource_en", "openalex"}
    assert all(v["ok"] is False for v in r.values())   # no fixtures for live sources: reported, not raised


def test_tier_rules_on_files(client):
    con = client.app.state.con
    b_rec = con.execute("SELECT id FROM records WHERE tier='B' LIMIT 1").fetchone()[0]
    assert client.get(f"/files/{b_rec}").status_code == 404
    assert client.post(f"/api/fetch/{b_rec}").status_code == 403


def test_import_read_notes(client, tmp_path):
    files = make_files(tmp_path / "f")
    with open(files["pdf"], "rb") as f:
        res = client.post("/api/import", files=[("files", ("fem.pdf", f, "application/pdf"))]).json()
    wid = res[0]["work_id"]
    w = client.get(f"/api/work/{wid}").json()
    rec = w["records"][0]
    assert rec["local"] and rec["ext"] == ".pdf" and "local_path" not in rec
    got = client.get(f"/files/{rec['id']}")
    assert got.status_code == 200 and got.content[:4] == b"%PDF"
    assert client.get("/api/mine").json()[0]["id"] == wid
    n = client.post(f"/api/notes/{wid}", json={"kind": "highlight", "quote": "stiffness", "loc": '{"page":1}'}).json()
    assert client.get(f"/api/notes/{wid}").json()[0]["id"] == n["id"]
    client.put(f"/api/reading/{wid}", json={"position": {"page": 2}})
    assert client.get("/api/recent").json()[0]["id"] == wid
    assert client.post(f"/api/notes/{wid}", json={"kind": "bogus"}).status_code == 400
    with open(files["md"], "rb") as f:
        bad = client.post("/api/import", files=[("files", ("x.exe", f, "application/octet-stream"))]).json()
    assert "error" in bad[0]


def test_admin(client):
    a = client.get("/api/admin").json()
    ids = {s["id"] for s in a["sources"]}
    assert {"gutenberg", "openstax", "arxiv", "mine"} <= ids
    gut = next(s for s in a["sources"] if s["id"] == "gutenberg")
    assert gut["records"] == 2 and gut["harvestable"] and gut["tier"] == "A"
    assert client.post("/api/harvest/ncpssd").status_code == 400


def test_ai_endpoints_with_fake_model(cfg, fake, tmp_path, monkeypatch):
    from wqbooks.ai import llm as L
    plan = {"intent": "找有限元", "terms": ["finite element", "stiffness matrix"], "kind": "", "lang": "", "year_from": 0,
            "year_to": 0}

    def respond(name, system, user):
        if name == "search_plan":
            return plan
        if name == "answer":
            return {"found": True, "suggest": "", "sentences": [{"text": "刚度矩阵要组装。", "cites": [1], "quotes": []}]}
        if name == "catalogue_record":
            return {"title": "FEM", "authors": [], "year": 0, "isbn": "", "language": "en", "abstract": "", "keywords": [],
                    "clc": "", "lcc": ""}
        raise KeyError(name)
    a = appmod.create(cfg, embedder=embed.HashEmbedder(), fetcher=fake, live_fetcher=fake,
                      llm_client=L.FakeClient(respond))
    c = TestClient(a)
    files = make_files(tmp_path / "f")
    with open(files["pdf"], "rb") as f:
        imp = c.post("/api/import", files=[("files", ("fem.pdf", f, "application/pdf"))]).json()[0]
    assert imp["catalog"]["status"] == "pending"                       # drafted on import, not applied
    assert c.get("/api/ai/catalog").json()[0]["work_id"] == imp["work_id"]
    r = c.get("/api/search", params={"q": "有限元资料", "ai": "1"}).json()
    assert r["plan"]["terms"] == plan["terms"] and r["results"]          # Chinese request finds the English file
    r2 = c.get("/api/search", params={"q": "有限元资料", "terms": "stiffness"}).json()
    assert r2["plan"]["terms"] == ["stiffness"]                          # edited terms, no AI call
    ans = c.post("/api/ai/ask", json={"question": "刚度矩阵怎么来？"}).json()
    assert ans["sentences"] and ans["evidence"]
    st = c.get("/api/ai/status").json()
    assert st["key"] and st["month_cost"] > 0 and st["calls"] >= 3
    assert c.put("/api/ai/settings", json={"model_daily": "gpt-x"}).status_code == 400
    assert c.put("/api/ai/settings", json={"monthly_cap_usd": "5"}).json()["cap"] == 5


def test_ai_without_key_is_clear_and_search_still_works(client, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    r = client.post("/api/ai/ask", json={"question": "Romeo"})
    assert r.status_code == 400 and "API" in r.json()["detail"]
    s = client.get("/api/search", params={"q": "Romeo", "ai": "1"}).json()
    assert s["ai_error"] and s["results"]


def test_pages_are_not_cached_and_assets_versioned(client):
    from wqbooks import __version__
    r = client.get("/")
    assert r.headers["cache-control"] == "no-store"
    assert f"/static/app.js?v={__version__}" in r.text and f"/static/app.css?v={__version__}" in r.text
    assert f"vendor/pdf.min.mjs?v={__version__}" in client.get("/reader").text


def test_blocked_download_is_reported_not_saved(client):
    """A source that answers with an anti-bot / error page (OAPEN's Anubis, 12-25) gives 502 source_blocked,
    and no half file is left behind."""
    con = client.app.state.con
    rid = con.execute("SELECT id FROM records WHERE tier='A' LIMIT 1").fetchone()[0]
    con.execute("UPDATE records SET read_url='https://example.org/book.pdf', local_path=NULL WHERE id=?", (rid,))
    con.commit()

    def html_page(url, dest):
        with open(dest, "wb") as f:
            f.write(b"<!doctype html><title>Oh noes!</title>Anubis")
    import wqbooks.harvest.http as http
    http.FakeFetcher.download = staticmethod(html_page)
    try:
        r = client.post(f"/api/fetch/{rid}")
    finally:
        del http.FakeFetcher.download
    assert r.status_code == 502 and r.json()["detail"] == "source_blocked"
    assert con.execute("SELECT local_path FROM records WHERE id=?", (rid,)).fetchone()[0] is None
