"""The Windows acceptance run (.github/workflows/vlab-windows.yml) asks a few lab pages for things only some kinds of page
carry. Check those expectations here on Linux, so a lab that changes kind (第 218 轮: J1-6 became a bench lab and the
Windows run failed on "lab page not bilingual") is caught before anyone dispatches the Windows run."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _client(tmp_path):
    from fastapi.testclient import TestClient
    from wqlab import app as A
    return TestClient(A.create(ROOT, tmp_path))


def test_bilingual_check_uses_a_bilingual_page(tmp_path):
    wf = (ROOT / ".github/workflows/vlab-windows.yml").read_text(encoding="utf-8")
    m = re.search(r'\$p = Invoke-WebRequest -UseBasicParsing "http://127\.0\.0\.1:8766/lab/([A-Z0-9-]+)"', wf)
    assert m, "the lab-page check moved"
    r = _client(tmp_path).get(f"/lab/{m.group(1)}")
    assert r.status_code == 200
    assert r.headers["content-security-policy"].startswith("default-src 'none'")
    assert 'data-lang="both"' in r.text, m.group(1)


def test_bench_page_checks_find_their_markers(tmp_path):
    wf = (ROOT / ".github/workflows/vlab-windows.yml").read_text(encoding="utf-8")
    block = wf[wf.index("the nine J1 labs"):]
    ids = re.findall(r'"(J1-\d)"', block[:block.index("}")])
    keys = re.findall(r'"(W[A-Z]+|schSvg)"', block[block.index("foreach ($k"):block.index("Write-Host")])
    c = _client(tmp_path)
    for iid in ids:
        t = c.get(f"/lab/{iid}").text
        for k in keys:
            assert k in t, (iid, k)
