"""第 187 轮：本机网关、按清单打包、本机起电子 / 轴承服务（只听 127.0.0.1，AI 用不联网的假模型）。"""

from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest

HERE = Path(__file__).resolve().parent
LA = HERE.parent
ROOT = LA.parent.parent
TOKEN = "test-local-token"


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _start(kind: str, port: int, env: dict, root: Path = ROOT) -> subprocess.Popen:
    e = dict(os.environ)
    e.update(env)
    p = subprocess.Popen([sys.executable, str(root / "services" / "localapps" / "serve.py"), kind, "--port", str(port)],
                         env=e, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(300):
        try:
            if httpx.get(f"http://127.0.0.1:{port}/api/health", timeout=1).status_code == 200:
                return p
        except httpx.HTTPError:
            pass
        if p.poll() is not None:
            raise RuntimeError(p.stdout.read().decode(errors="replace")[-3000:])
        time.sleep(0.1)
    p.kill()
    raise RuntimeError("did not start: " + kind)


@pytest.fixture(scope="module")
def packed(tmp_path_factory):
    """照清单打包，服务从打包出来的文件夹起（和问渠 CAD 里一样；清单漏了文件这里就起不来）。"""
    sys.path.insert(0, str(LA))
    import pack

    d = tmp_path_factory.mktemp("packed") / "apps"
    pack.pack(ROOT, d)
    return d


@pytest.fixture
def servers(tmp_path, packed):
    procs = []
    gp, ep, bp, cp = _free_port(), _free_port(), _free_port(), _free_port()
    env = {"WQ_LOCAL_AUTH": TOKEN, "WQ_LOCAL_AI": "fake", "WQ_LOCAL_DATA": str(tmp_path / "data"),
           "WQ_GATEWAY_URL": f"http://127.0.0.1:{gp}", "EDA_SIM": "0", "EDA_THERMAL": "0"}
    try:
        procs.append(_start("gw", gp, env, packed))
        procs.append(_start("eda", ep, env, packed))
        procs.append(_start("bearing", bp, env, packed))
        procs.append(_start("cam", cp, env, packed))
        yield {"gw": gp, "eda": ep, "bearing": bp, "cam": cp, "data": tmp_path / "data"}
    finally:
        for p in procs:
            p.terminate()
            try:
                p.wait(10)
            except subprocess.TimeoutExpired:
                p.kill()


def test_pack_copies_the_manifest(tmp_path):
    sys.path.insert(0, str(LA))
    import pack

    info = pack.pack(ROOT, tmp_path / "apps")
    d = tmp_path / "apps"
    for rel in ("eda/wqeda/__init__.py", "services/eda/app.py", "services/bearing/bearingkit/hertz.py",
                "services/cam/camkit/laws.py", "services/gateway/app/cam_ai.py",
                "services/gateway/app/eda_ai.py", "services/localapps/serve.py", "factory/designs/drv-joint/design.yaml"):
        assert (d / rel).is_file(), rel
    assert info["files"] > 50 and json.loads((d / "PACKED.json").read_text(encoding="utf-8"))["files"] == info["files"]
    assert not list(d.rglob("__pycache__"))


def test_local_gateway_only_trusts_the_local_token(servers):
    g = f"http://127.0.0.1:{servers['gw']}"
    r = httpx.post(g + "/api/v1/eda/ai/draft", json={"requirement": "24 V 关节驱动板", "catalog": {"units": [{"type": "x"}]}})
    assert r.status_code == 401
    r = httpx.post(g + "/api/v1/eda/ai/draft", headers={"authorization": "Bearer wrong"},
                   json={"requirement": "24 V 关节驱动板", "catalog": {"units": [{"type": "x"}]}})
    assert r.status_code == 401
    r = httpx.get(g + "/api/v1/industry/me", headers={"authorization": "Bearer " + TOKEN})
    assert r.json()["login"] and r.json()["licensed"] and r.json()["org"] == "本机"


def test_eda_draft_goes_through_the_local_gateway(servers):
    """电子起草台：浏览器不带登录（本机），服务用本机口令转给本机网关；假模型给空草稿 → 走完一轮、缺的数报出来。"""
    e = f"http://127.0.0.1:{servers['eda']}"
    cat = httpx.get(e + "/api/catalog").json()
    assert cat["units"]
    r = httpx.post(e + "/api/draft", json={"requirement": "做一块 24 V 关节驱动板", "lang": "zh"}, timeout=120)
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["rounds"] and j["report"]["missing"]                        # 假模型什么都没填：缺的数照实报
    assert (servers["data"] / "eda_ai.db").is_file()                      # AI 记录在本机


def test_bearing_projects_stay_on_this_computer(servers):
    b = f"http://127.0.0.1:{servers['bearing']}"
    me = httpx.get(b + "/api/me").json()
    assert me["login"] and me["org"] == "本机"
    ex = httpx.get(b + "/api/examples").json()
    eid = ex[0]["id"] if isinstance(ex, list) else list(ex)[0]
    body = httpx.get(b + f"/api/examples/{eid}").json()
    r = httpx.post(b + "/api/projects", json={"name": "试验", "kind": "design", "body": body})
    assert r.status_code == 200, r.text
    lst = httpx.get(b + "/api/projects").json()
    assert any(p.get("name") == "试验" for p in (lst.get("projects", lst) if isinstance(lst, dict) else lst))
    assert (servers["data"] / "bearing.db").is_file()
    a = httpx.post(b + "/api/analyse", json=body, timeout=120)
    assert a.status_code == 200, a.text


def test_cam_runs_locally_and_keeps_projects_here(servers):
    """问渠凸轮（第 187 轮补）：摆线规律 Cv = 2、Ca = 2π；示例项目能算；项目存在本机。"""
    import math

    c = f"http://127.0.0.1:{servers['cam']}"
    laws = httpx.get(c + "/api/laws").json()
    cyc = [x for x in (laws if isinstance(laws, list) else laws.get("laws", [])) if x.get("key") == "cycloidal"][0]
    assert abs(cyc["Cv"] - 2) < 1e-9 and abs(cyc["Ca"] - 2 * math.pi) < 1e-9
    assert "packaging-plate" in [e["id"] for e in httpx.get(c + "/api/examples").json()]
    body = httpx.get(c + "/api/examples/packaging-plate").json()
    r = httpx.post(c + "/api/analyse", json={"project": body}, timeout=120)
    assert r.status_code == 200, r.text
    me = httpx.get(c + "/api/me").json()
    assert me.get("login") and me.get("org") == "本机"
    r = httpx.post(c + "/api/projects", json={"name": "凸轮试验", "kind": "cam", "body": body})
    assert r.status_code == 200, r.text
    assert (servers["data"] / "cam.db").is_file()
