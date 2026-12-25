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
