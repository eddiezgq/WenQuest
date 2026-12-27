"""数控与 CAM 实验室接口（第 210 轮）：刀长、工件零点输错时，问渠 CAM 整机仿真要抓到；问渠 CAM 不在本机就跳过。"""
import pytest

from wqlab import cam_api as C

pytestmark = pytest.mark.skipif(C.cam_root() is None, reason="问渠 CAM 计算包不在本机（设 WQLAB_CAM）")


def _errors(r):
    return [c["text"] for c in r["checks"] if c["level"] == "error"]


def test_correct_entries_do_not_crash():
    r = C.run("cone5x", {}, frames=20, stock_snaps=1)
    assert r["status"] in ("pass", "unknown") and not _errors(r)
    assert len(r["frames"]) == 21 and r["stock"]


def test_short_tool_length_hits_fixture():
    r = C.run("cone5x", {"tool_len_mm": {"1": 80}}, frames=10, stock_snaps=1)
    assert r["status"] == "error"
    assert any("夹具" in t for t in _errors(r))


def test_low_work_zero_hits_material():
    r = C.run("cone5x", {"g54_mm": [0, 0, 90]}, frames=10, stock_snaps=1)
    assert r["status"] == "error"


def test_setup_moves_stock_by_work_zero_error():
    st, info = C.build_setup("cone5x", {"g54_mm": [5, 0, 100]})
    assert info["delta_g54_mm"] == [5.0, 0.0, 0.0]
    assert st["stock"]["box"][0] == -95 and st["machine_sim"]["work_offset_mm"] == [5.0, 0.0, 100.0]
