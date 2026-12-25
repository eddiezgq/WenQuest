"""Segment C: subject guides, subscriptions, shelves, citations, notes export, reading path, review start, read aloud."""
import datetime as dt
import time

import pytest
from conftest import make_files
from fastapi.testclient import TestClient

from wqbooks import app as appmod
from wqbooks import cite, embed, subjects
from wqbooks.ai import llm as L
from wqbooks.ai import plans
from wqbooks.harvest import run

W = {"title": "Linear Algebra", "authors": ["Jim Hefferon"], "year": 2016, "kind": "textbook", "doi": None,
     "isbn": ["9781944325039"], "records": [{"url": "https://open.umn.edu/x"}], "abstract": ""}
P = {"title": "Market-Based Reinforcement Learning", "authors": ["Kwee, Ivo", "Hutter, Marcus", "Schmidhuber, J.", "Doe, J"],
     "year": 2001, "kind": "paper", "doi": "10.1000/xyz", "isbn": [], "records": [], "abstract": ""}


def test_citation_styles():
    d = dt.date(2026, 12, 25)
    assert cite.gbt7714(W, d) == "HEFFERON J. Linear Algebra[M/OL]. 2016[2026-12-25]. https://open.umn.edu/x"
    assert cite.gbt7714(P, d).startswith("KWEE I, HUTTER M, SCHMIDHUBER J, et al. Market-Based Reinforcement Learning[EB/OL].")
    assert cite.gbt7714({"title": "谐波减速器", "authors": ["张三"], "year": None, "kind": "mine", "records": []}) == "张三. 谐波减速器[M]."
    assert cite.apa(W) == "Hefferon, J. (2016). Linear Algebra. https://open.umn.edu/x"
    assert cite.apa(P).startswith("Kwee, I., Hutter, M., Schmidhuber, J., & Doe, J. (2001).")
    assert cite.ieee(P, 2).startswith("[2] I. Kwee, M. Hutter, J. Schmidhuber and J. Doe, \u201cMarket-Based")
    assert "https://doi.org/10.1000/xyz" in cite.ieee(P)
    b = cite.bibtex([W, W])
    assert "@book{hefferon2016linear," in b and "@book{hefferon2016lineara," in b
    r = cite.ris([P])
    assert r.startswith("TY  - JOUR") and "AU  - Hutter, Marcus" in r and "DO  - 10.1000/xyz" in r and "ER  - " in r


def test_subject_guide_and_overview(harvested):
    g = subjects.guide(harvested, "cs_ai")
    assert any("Reinforcement" in x["title"] for x in g["sections"]["paper"]) or g["sections"]["paper"] == []
    ov = {x["id"]: x for x in subjects.overview(harvested)}
    assert set(ov) >= {"mech", "robotics", "micro", "cs_ai", "mbd", "fem", "fixture", "sewing", "history"}
    with pytest.raises(KeyError):
        subjects.guide(harvested, "nope")


def test_new_arrivals_only_recent(con, cfg, tmp_path):
    files = make_files(tmp_path / "f")
    from wqbooks import mine
    mine.import_file(con, cfg, files["pdf"])
    subjects.subscribe(con, "finite element", ["finite element", "stiffness"])
    a = subjects.new_arrivals(con, days=1)
    assert a[0]["items"] and a[0]["items"][0]["title"] == "FEM primer (test)"
    con.execute("UPDATE works SET created = ?", (time.time() - 5 * 86400,))
    assert subjects.new_arrivals(con, days=1)[0]["items"] == []


def _fake(con, answers):
    return L.LLM(con, client=L.FakeClient(lambda n, s, u: answers[n](u) if callable(answers[n]) else answers[n]))


def test_reading_path_only_from_holdings(harvested):
    con = harvested
    first = con.execute("SELECT id FROM works WHERE title='Linear Algebra' OR title LIKE 'A First Course in Linear%'").fetchone()[0]
    llm = _fake(con, {"search_plan": {"intent": "", "terms": ["linear algebra"], "kind": "", "lang": "", "year_from": 0,
                                      "year_to": 0},
                      "reading_path": {"note": "", "steps": [
                          {"work_id": first, "why": "基础", "focus": "Chapter 99 Imaginary", "weeks": 3},
                          {"work_id": 999999, "why": "编的书", "focus": "", "weeks": 2},
                          {"work_id": first, "why": "重复", "focus": "", "weeks": 1}]}})
    r = plans.reading_path(con, llm, "三个月入门线性代数")
    assert [s["work_id"] for s in r["steps"]] == [first]
    assert r["steps"][0]["focus"] == ""          # chapter name not in the book: cleared
    assert len(r["dropped"]) == 2


def test_review_start_verifies(harvested):
    con = harvested
    llm = _fake(con, {"search_plan": {"intent": "", "terms": ["linear algebra", "proof"], "kind": "", "lang": "",
                                      "year_from": 0, "year_to": 0},
                      "review_start": {"gaps": "", "groups": [
                          {"theme": "入门教材", "sentences": [{"text": "有一本线性代数入门教材。", "cites": [1], "quotes": []}]},
                          {"theme": "编的", "sentences": [{"text": "无出处。", "cites": [], "quotes": []}]}]}})
    r = plans.review_start(con, llm, "linear algebra")
    assert [g["theme"] for g in r["groups"]] == ["入门教材"] and r["removed"]


@pytest.fixture
def client(cfg, fake):
    a = appmod.create(cfg, embedder=embed.HashEmbedder(), fetcher=fake, live_fetcher=fake)
    for s in ("openstax", "open_textbook_library", "gutenberg"):
        run.run(a.state.con, s, fetcher=fake, log=lambda *_: None)
    return TestClient(a)


def test_shelves_cite_notes_api(client, tmp_path):
    con = client.app.state.con
    ids = [r[0] for r in con.execute("SELECT id FROM works ORDER BY id LIMIT 3")]
    sh = client.post("/api/shelves", json={"name": "多体动力学书参考"}).json()
    assert client.post("/api/shelves", json={"name": "多体动力学书参考"}).json()["id"] == sh["id"]   # same name, same shelf
    client.post(f"/api/shelves/{sh['id']}/items", json={"work_ids": ids})
    assert len(client.get(f"/api/shelves/{sh['id']}").json()["items"]) == 3
    client.delete(f"/api/shelves/{sh['id']}/items/{ids[0]}")
    assert client.get("/api/shelves").json()[0]["n"] == 2
    for style in ("gbt7714", "apa", "ieee", "bibtex", "ris"):
        t = client.get("/api/cite", params={"style": style, "shelf": sh["id"]}).text
        assert t.strip()
    assert client.get("/api/cite", params={"style": "mla", "ids": "1"}).status_code == 400
    client.post(f"/api/notes/{ids[1]}", json={"kind": "highlight", "quote": "a quoted line", "loc": '{"page": 3}', "note": "my note"})
    md = client.get("/api/notes-export").text
    assert "> a quoted line  （p.3）" in md and "- my note" in md
    client.put(f"/api/shelves/{sh['id']}", json={"name": "renamed"})
    assert client.get("/api/shelves").json()[0]["name"] == "renamed"
    client.delete(f"/api/shelves/{sh['id']}")
    assert client.get("/api/shelves").json() == []


def test_subs_api_and_subject_pages(client):
    sid = client.post("/api/subs", json={"topic": "linear algebra"}).json()["id"]
    arr = client.get("/api/arrivals", params={"days": 1}).json()
    assert arr[0]["id"] == sid and arr[0]["items"]
    client.delete(f"/api/subs/{sid}")
    assert client.get("/api/subs").json() == []
    assert client.get("/api/subjects/mech").json()["zh"] == "机械工程"
    assert client.get("/api/subjects/zzz").status_code == 404


def test_tts_without_model_says_how_to_install(client):
    r = client.post("/api/tts", json={"text": "hello"})
    assert r.status_code == 503 and "model --voice" in r.json()["detail"]
    assert client.get("/api/tts/status").json() == {"available": False}
