import pytest
from conftest import make_files

from wqbooks import db, dedupe, embed, mine, search, sources
from wqbooks.harvest import oai, run


def test_dedupe_keys():
    assert dedupe.isbn13("0-306-40615-2") == "9780306406157"
    assert dedupe.norm_doi("https://doi.org/10.1000/ABC") == "10.1000/abc"
    k1 = dedupe.keys({"title": "The Book of Proof", "authors": ["Hammack, Richard"]})
    k2 = dedupe.keys({"title": "Book of proof", "authors": ["Richard Hammack"]})
    assert k1 & k2


def test_unregistered_source_refused():
    with pytest.raises(KeyError):
        sources.tier("libgen")
    assert sources.tier("openstax") == "A"
    assert sources.tier("doab") == "B"


def test_harvest_counts_and_tiers(harvested):
    con = harvested
    c = dict(con.execute("SELECT source, COUNT(*) FROM records GROUP BY source").fetchall())
    assert c["gutenberg"] == 2          # the 'Sound' row is skipped
    assert c["open_textbook_library"] == 3
    assert c["arxiv"] == 4               # page 1 (3 records) + page 2 (1) via resumptionToken
    assert 1 <= c["openstax"] <= 4       # unlisted books are skipped
    tiers = dict(con.execute("SELECT source, MIN(tier) FROM records GROUP BY source").fetchall())
    assert tiers == {"gutenberg": "A", "openstax": "A", "open_textbook_library": "B", "arxiv": "B"}
    st = con.execute("SELECT * FROM harvest_state WHERE source='arxiv'").fetchone()
    assert st["last_ok"] and st["last_error"] is None


def test_oai_incremental_uses_from(con, fake):
    run.run(con, "arxiv", fetcher=fake, log=lambda *_: None)
    fake.calls.clear()
    run.run(con, "arxiv", fetcher=fake, log=lambda *_: None)
    assert any("from=" in c for c in fake.calls)
    assert con.execute("SELECT COUNT(*) FROM records WHERE source='arxiv'").fetchone()[0] == 4  # no duplicates


def test_oai_error_is_reported(con):
    from wqbooks.harvest.http import FakeFetcher
    bad = FakeFetcher({"https://export.arxiv.org/oai2": b'<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/">'
                       b'<error code="badArgument">nope</error></OAI-PMH>'})
    with pytest.raises(RuntimeError):
        run.run(con, "arxiv", fetcher=bad, log=lambda *_: None)
    assert "badArgument" in con.execute("SELECT last_error FROM harvest_state WHERE source='arxiv'").fetchone()[0]


def test_same_work_two_sources_merges(con):
    base = {"title": "Book of Proof", "authors": ["Richard Hammack"], "isbn": ["9780989472128"], "tier": "B"}
    a = db.upsert(con, {**base, "source": "open_textbook_library", "source_id": "1"})
    b = db.upsert(con, {**base, "title": "Book of proof", "isbn": [], "source": "doab", "source_id": "x",
                        "abstract": "An introduction to proofs."})
    assert a == b
    w = db.work(con, a)
    assert {r["source"] for r in w["records"]} == {"open_textbook_library", "doab"}
    assert w["abstract"] == "An introduction to proofs."


def test_keyword_search_english_and_filters(harvested):
    r = search.search(harvested, "linear algebra")
    assert r["results"] and "Linear Algebra" in r["results"][0]["title"]
    r2 = search.search(harvested, "linear algebra", {"kind": "paper"})
    assert all(x["kind"] == "paper" for x in r2["results"])
    r3 = search.search(harvested, "Romeo", {"readable": True})
    assert r3["results"] and r3["results"][0]["best_tier"] == "A"


def test_short_chinese_terms_use_like(con, cfg, tmp_path):
    files = make_files(tmp_path / "f")
    mine.import_file(con, cfg, files["md"])
    r = search.search(con, "柔轮")       # two characters: below the trigram length
    assert r["results"] and r["results"][0]["kind"] == "mine"
    assert r["results"][0]["passage"]


def test_semantic_and_rrf(harvested):
    e = embed.HashEmbedder()
    embed.build(harvested, e, kinds=("textbook", "book", "paper"), log=lambda *_: None)
    idx = search.VecIndex()
    hits = search.semantic(harvested, idx, e, "first course linear algebra", {})
    assert hits
    assert search.rrf([1, 2], [2, 3])[0][0] == 2


def test_vector_blob_roundtrip():
    import numpy as np
    v = embed.HashEmbedder().encode(["quaternion rotation"])[0]
    back = embed.from_blob(embed.to_blob(v))
    assert len(embed.to_blob(v)) == 4 + embed.DIM
    assert float(np.dot(v, back)) > 0.99


def test_import_all_formats_and_duplicates(con, cfg, tmp_path):
    files = make_files(tmp_path / "f")
    res = {k: mine.import_file(con, cfg, p) for k, p in files.items()}
    assert all(not r["duplicate"] and r["chunks"] >= 1 for r in res.values())
    assert res["pdf"]["title"] == "FEM primer (test)"
    assert res["epub"]["title"] == "Quaternion notes (test)"
    assert res["docx"]["title"] == "Fixture design handout"
    assert res["md"]["title"] == "谐波减速器读书笔记"
    assert mine.import_file(con, cfg, files["pdf"])["duplicate"]
    w = db.work(con, res["pdf"]["work_id"])
    assert w["records"][0]["tier"] == "A" and w["has_fulltext"]
    locs = [r[0] for r in con.execute("SELECT loc FROM chunks WHERE work_id=?", (res["pdf"]["work_id"],))]
    assert locs[:3] == ["p.1", "p.2", "p.3"]
    hit = search.search(con, "stiffness matrix")
    assert hit["results"][0]["id"] == res["pdf"]["work_id"] and "fulltext" in hit["results"][0]["why"]


def test_scan_folder_skips_bad(con, cfg, tmp_path):
    files = make_files(tmp_path / "f")
    (tmp_path / "f" / "broken.pdf").write_bytes(b"not a pdf")
    out = mine.scan_folder(con, cfg, tmp_path / "f")
    assert sum(1 for r in out if "error" in r) == 1
    assert sum(1 for r in out if r.get("work_id")) == len(files)


def test_oai_deleted_record_ignored():
    from lxml import etree
    x = etree.fromstring(b'<record xmlns="http://www.openarchives.org/OAI/2.0/"><header status="deleted">'
                         b'<identifier>oai:x:1</identifier></header></record>')
    assert oai.parse_record(x, "arxiv", "paper", "B") is None


def test_wikisource_skips_court_documents():
    import json as _j

    from wqbooks import live
    from wqbooks.harvest.http import FakeFetcher
    body = _j.dumps({"query": {"search": [{"title": "某某人民法院（2022）民事判决书", "snippet": ""},
                                          {"title": "論語", "snippet": "學而"}]}}).encode()
    out = live.wikisource(FakeFetcher({live.WIKISOURCE["zh"]: body}), "论语")
    assert [x["title"] for x in out] == ["論語"]


def test_backup_keeps_newest(cfg, con, tmp_path, monkeypatch):
    import datetime as real_dt

    from wqbooks import __main__ as cli
    stamps = iter(["20260101-0000", "20260102-0000", "20260103-0000"])

    class FakeNow(real_dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return real_dt.datetime.strptime(next(stamps), "%Y%m%d-%H%M")
    monkeypatch.setattr(real_dt, "datetime", FakeNow)
    for _ in range(3):
        cli.main(["--home", str(cfg.home), "backup", "--keep", "2"])
    left = sorted(p.name for p in (cfg.home / "backups").iterdir())
    assert left == ["20260102-0000", "20260103-0000"]
    assert (cfg.home / "backups" / "20260103-0000" / "library.db").exists()


def test_doaj_first_run_starts_ten_years_back(con):
    import datetime as dt

    from wqbooks.harvest.http import FakeFetcher
    empty = b'<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/"><error code="noRecordsMatch"/></OAI-PMH>'
    f = FakeFetcher({"https://doaj.org/oai.article": empty})
    run.run(con, "doaj", fetcher=f, log=lambda *_: None)
    year = dt.date.today().year - 10
    assert any(f"from={year}" in c for c in f.calls)


def test_harvest_lock_is_exclusive(tmp_path):
    from wqbooks.lock import Busy, FileLock
    with FileLock(tmp_path / "h.lock"):
        with pytest.raises(Busy):
            with FileLock(tmp_path / "h.lock"):
                pass
    with FileLock(tmp_path / "h.lock"):   # released after the first one ends
        pass


def test_oapen_and_doab_isbn_pdf_and_merge(con):
    from lxml import etree

    from wqbooks import getfile
    from wqbooks.harvest.http import FakeFetcher
    rec = lambda body: etree.fromstring(  # noqa: E731
        ('<record xmlns="http://www.openarchives.org/OAI/2.0/" xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" '
         'xmlns:dc="http://purl.org/dc/elements/1.1/"><header><identifier>%s</identifier></header><metadata><oai_dc:dc>%s'
         '</oai_dc:dc></metadata></record>') % body)
    doab = oai.parse_record(rec(("oai:doab:1", '<dc:title>Collective Intentionality</dc:title><dc:creator>Rota, Andrea</dc:creator>'
        '<dc:date>2023-07-10T06:56:33Z</dc:date><dc:date type="Issued">2022</dc:date>'
        '<dc:identifier>ONIX_20230704_9781350303751_2</dc:identifier>'
        '<dc:identifier>https://library.oapen.org/handle/20.500.12657/63748</dc:identifier>'
        '<dc:identifier>https://library.oapen.org/bitstream/20.500.12657/63748/1/9781350303751.pdf</dc:identifier>')),
        "doab", "book", "B")
    assert doab["isbn"] == ["9781350303751"] and doab["year"] == 2022 and doab["read_url"].endswith(".pdf")
    oap = oai.parse_record(rec(("oai:oapen:63748", '<dc:title>Collective Intentionality</dc:title><dc:creator>Rota, Andrea</dc:creator>'
        '<dc:identifier>ONIX_20230704_9781350303751_25</dc:identifier>'
        '<dc:identifier>https://library.oapen.org/handle/20.500.12657/63748</dc:identifier>')), "oapen", "book", "A")
    w1, w2 = db.upsert(con, doab), db.upsert(con, oap)
    assert w1 == w2
    r = con.execute("SELECT * FROM records WHERE source='oapen'").fetchone()
    assert getfile.oapen_pdf(con, r, None).endswith("9781350303751.pdf")
    html = b'<meta name="citation_pdf_url" content="https://library.oapen.org/bitstream/handle/x/1/a.pdf">'
    con.execute("DELETE FROM records WHERE source='doab'")
    assert getfile.oapen_pdf(con, r, FakeFetcher({r["url"]: html})) == "https://library.oapen.org/bitstream/handle/x/1/a.pdf"
    xoai = (b'<field>https://library.oapen.org/bitstream/20.500.12657/63748/6/9781350303751.pdf.txt</field>'
            b'<field>https://library.oapen.org/bitstream/20.500.12657/63748/1/9781350303751.pdf</field>')
    f = FakeFetcher({"https://library.oapen.org/oai/request": xoai})
    assert getfile.oapen_pdf(con, r, f) == "https://library.oapen.org/bitstream/20.500.12657/63748/1/9781350303751.pdf"


def test_entry_links_fit_the_question():
    from wqbooks import live
    eng = [e["source"] for e in live.entries("谐波减速器柔轮为什么容易疲劳", fit=True)]
    assert "nlc_guji" not in eng and "ncpssd" not in eng
    old = [e["source"] for e in live.entries("史记的版本", fit=True)]
    assert old[0] == "nlc_guji"
    assert len(live.entries("anything")) == len([e for e in live.ENTRY_LINKS if e[0] in __import__("wqbooks").sources.registry()])
