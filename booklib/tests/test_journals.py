"""Journal navigation and PubMed Central (fixtures are small real samples; no network)."""
import pytest
from conftest import FIX
from fastapi.testclient import TestClient

from wqbooks import app as appmod
from wqbooks import embed, journals, subjects
from wqbooks.harvest import run
from wqbooks.harvest.http import FakeFetcher


def routes():
    return {
        journals.DOAJ_CSV: (FIX / "doaj_journals.csv").read_bytes(),
        journals.PMC_OAI + "?verb=ListSets": (FIX / "pmc_sets.xml").read_bytes(),
        "https://doaj.org/oai.article": (FIX / "doaj_articles.xml").read_bytes(),
        journals.PMC_OAI + "?from=": (FIX / "pmc_aplbio.xml").read_bytes(),
        journals.PMC_OAI + "?metadataPrefix=": (FIX / "pmc_aplbio.xml").read_bytes(),
        "https://api.openalex.org/works": b'{"results": [{"display_name": "Live article", "publication_date": "2026-12-20",'
                                          b' "doi": "https://doi.org/10.1/x", "authorships": []}]}',
    }


@pytest.fixture
def jcon(con):
    f = FakeFetcher(routes())
    for s in ("doaj_journals", "pmc_journals", "doaj", "pmc"):
        run.run(con, s, fetcher=f, log=lambda *_: None)
    return con, f


def test_journal_lists_and_article_links(jcon):
    con, _ = jcon
    assert con.execute("SELECT COUNT(*) FROM journals WHERE source='doaj'").fetchone()[0] == 3
    assert con.execute("SELECT COUNT(*) FROM journals WHERE source='pmc'").fetchone()[0] == 2      # pmc-open skipped
    j = con.execute("SELECT title, languages FROM journals WHERE key='2291-5222'").fetchone()
    assert j[0] == "JMIR mHealth and uHealth" and '"en"' in j[1]
    w = con.execute("SELECT container, journal FROM works WHERE journal='2291-5222'").fetchone()
    assert w and w[0] == "JMIR mHealth and uHealth"
    p = con.execute("SELECT container, journal FROM works WHERE journal='pmc:aplbio'").fetchall()
    assert len(p) == 2 and p[0][0] == "APL Bioeng"
    url = con.execute("SELECT r.url FROM records r JOIN works w ON w.id=r.work_id WHERE w.journal='pmc:aplbio'").fetchone()[0]
    assert "/articles/PMC" in url


def test_pmc_harvests_defaults_and_subscribed(jcon):
    con, f = jcon
    sets = journals.pmc_sets(con)
    assert "fvets" in sets and "aplbio" in sets and len(sets) == 18
    subjects.subscribe(con, "3 Biotech", kind="journal", target="pmc:threebio")
    assert journals.pmc_sets(con)[-1] == "threebio"
    f.calls.clear()
    run.run(con, "pmc", fetcher=f, log=lambda *_: None)
    assert any("set=threebio" in c for c in f.calls)


def test_find_and_detail(jcon):
    con, _ = jcon
    r = journals.find(con, q="Robotics")
    assert [x["title"] for x in r["items"]] == ["Journal of Robotics"]
    assert journals.find(con, subject="robotics")["total"] >= 1
    assert journals.find(con, source="pmc")["total"] == 2
    d = journals.detail(con, "pmc:aplbio")
    assert d["harvested"] and d["held"] == 2 and len(d["latest"]) == 2 and "PubMed Central" in d["attribution"]
    assert "CC BY-SA" in journals.detail(con, "2291-5222")["attribution"]
    assert journals.detail(con, "nope") is None


def test_journal_subscription_arrivals(jcon):
    con, _ = jcon
    subjects.subscribe(con, "APL Bioengineering", kind="journal", target="pmc:aplbio")
    assert subjects.subscribe(con, "again", kind="journal", target="pmc:aplbio") == subjects.subs(con)[0]["id"]
    a = subjects.new_arrivals(con, days=1)
    assert a[0]["kind"] == "journal" and len(a[0]["items"]) == 2
    with pytest.raises(ValueError):
        subjects.subscribe(con, "x", kind="journal", target="0000-0000")


def test_journal_api(cfg):
    f = FakeFetcher(routes())
    a = appmod.create(cfg, embedder=embed.HashEmbedder(), fetcher=f, live_fetcher=f)
    for s in ("doaj_journals", "pmc_journals", "doaj", "pmc"):
        run.run(a.state.con, s, fetcher=f, log=lambda *_: None)
    c = TestClient(a)
    assert c.get("/api/journals", params={"q": "mHealth"}).json()["items"][0]["key"] == "2291-5222"
    d = c.get("/api/journals/2291-5222").json()
    assert d["live"][0]["title"] == "Live article" and d["latest"]
    assert c.get("/api/journals/pmc:aplbio").json()["held"] == 2
    assert c.get("/api/journals/zzz").status_code == 404
    assert c.post("/api/subs", json={"kind": "journal", "target": "pmc:aplbio", "topic": "APL Bioengineering"}).status_code == 200
    s = c.get("/api/search", params={"q": "biohybrid"}).json()
    assert s["results"][0]["container"] == "APL Bioeng"
    rows = {r["id"]: r for r in c.get("/api/admin").json()["sources"]}
    assert rows["doaj_journals"]["records"] == 3 and rows["pmc_journals"]["records"] == 2
