import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
FIX = Path(__file__).parent / "fixtures"


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """Tests never touch the network."""
    import httpx

    def refuse(*a, **k):
        raise RuntimeError("network access in tests")
    monkeypatch.setattr(httpx.Client, "send", refuse)


@pytest.fixture
def cfg(tmp_path):
    from wqbooks import config
    return config.load(tmp_path / "home")


@pytest.fixture
def con(cfg):
    from wqbooks import db
    c = db.connect(cfg.db_path)
    yield c
    c.close()


def fake_routes():
    from wqbooks.harvest import catalogs
    return {
        catalogs.OPENSTAX_API: (FIX / "openstax_books.json").read_bytes(),
        catalogs.OTL_API: (FIX / "otl_page.json").read_bytes(),
        catalogs.GUTENBERG_CATALOG: (FIX / "pg_catalog_sample.csv").read_bytes(),
        "https://export.arxiv.org/oai2?metadataPrefix=oai_dc": (FIX / "arxiv_page1.xml").read_bytes(),
        "https://export.arxiv.org/oai2?from=": (FIX / "arxiv_page1.xml").read_bytes(),
        "https://export.arxiv.org/oai2?resumptionToken=": (FIX / "arxiv_page2.xml").read_bytes(),
    }


@pytest.fixture
def fake():
    from wqbooks.harvest.http import FakeFetcher
    return FakeFetcher(fake_routes())


@pytest.fixture
def harvested(con, fake):
    from wqbooks.harvest import run
    for s in ("openstax", "open_textbook_library", "gutenberg", "arxiv"):
        run.run(con, s, fetcher=fake, log=lambda *_: None)
    return con


def make_files(folder: Path) -> dict:
    """Small sample files of every supported type (test data, invented)."""
    import docx
    import pymupdf as fitz
    from ebooklib import epub
    folder.mkdir(parents=True, exist_ok=True)
    out = {}
    md = folder / "notes.md"
    md.write_text("# 谐波减速器读书笔记\n\n柔轮是薄壁零件，疲劳是主要失效形式。\n\n## Flexspline\n\nThe flexspline fails by fatigue.\n",
                  encoding="utf-8")
    out["md"] = md
    d = docx.Document()
    d.core_properties.title = "Fixture design handout"
    d.core_properties.author = "Test Author"
    d.add_paragraph("Locating principle: the 3-2-1 rule constrains six degrees of freedom.")
    p = folder / "handout.docx"
    d.save(p)
    out["docx"] = p
    doc = fitz.open()
    for i in range(3):
        page = doc.new_page()
        page.insert_text((72, 72), f"Finite element method, page {i + 1}: stiffness matrix assembly.", fontsize=11)
    doc.set_metadata({"title": "FEM primer (test)", "author": "A. Tester"})
    p = folder / "fem.pdf"
    doc.save(p)
    out["pdf"] = p
    b = epub.EpubBook()
    b.set_identifier("test-epub-1")
    b.set_title("Quaternion notes (test)")
    b.set_language("en")
    b.add_author("Q. Writer")
    c = epub.EpubHtml(title="Rotations", file_name="c1.xhtml", lang="en")
    c.content = "<h1>Rotations</h1><p>A unit quaternion represents a rotation in three dimensions.</p>"
    b.add_item(c)
    b.toc = [c]
    b.spine = ["nav", c]
    b.add_item(epub.EpubNcx())
    b.add_item(epub.EpubNav())
    p = folder / "quat.epub"
    epub.write_epub(str(p), b)
    out["epub"] = p
    return out
