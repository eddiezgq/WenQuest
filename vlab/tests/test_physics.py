"""Physics labs (view: "physics", MuJoCo in the browser; 第 207 轮 R3): pages carry the book's MJCF robots and the
physics security policy; the local app serves MuJoCo's two files from the installed folder, with the wasm MIME type."""
from pathlib import Path

from fastapi.testclient import TestClient

from wqlab import app as appmod
from wqlab import pages, registry

ROOT = Path(__file__).resolve().parents[2]


def test_physics_page_embeds_robot_and_policy(tmp_path):
    cat = registry.load(ROOT)
    pages.build(cat, tmp_path, only=["R3-2"])
    html = (tmp_path / "R3-2.html").read_text(encoding="utf-8")
    assert 'data-physics="1"' in html[:3000]
    assert "window.WQ_MJCF" in html and "ur5e" in html
    assert "wasm-unsafe-eval" in pages.page_csp(cat, html)


def test_mujoco_served_from_install_folder(tmp_path, monkeypatch):
    mj = tmp_path / "mj"
    mj.mkdir()
    (mj / "mujoco.wasm").write_bytes(b"\0asm\1\0\0\0")
    (mj / "mujoco.js").write_text("export default () => 0;")
    monkeypatch.setenv("WQLAB_MUJOCO", str(mj))
    c = TestClient(appmod.create(ROOT, tmp_path / "data"))
    base = f"/vendor/npm/@mujoco/mujoco@{appmod.MJ_VERSION}/"
    r = c.get(base + "mujoco.wasm")
    assert r.status_code == 200 and r.headers["content-type"] == "application/wasm" and r.content.startswith(b"\0asm")
    assert c.get(base + "mujoco.js").headers["content-type"].startswith("text/javascript")
    assert c.get(base + "other.js").status_code == 404
    assert c.get(base + "..%2Fsecret").status_code == 404


def test_mujoco_missing_says_so(tmp_path, monkeypatch):
    monkeypatch.setenv("WQLAB_MUJOCO", str(tmp_path / "none"))
    c = TestClient(appmod.create(ROOT, tmp_path / "data"))
    r = c.get(f"/vendor/npm/@mujoco/mujoco@{appmod.MJ_VERSION}/mujoco.wasm")
    assert r.status_code == 404 and "installer" in r.text
