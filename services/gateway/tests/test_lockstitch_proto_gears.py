"""第 191 轮 A：平缝机虚拟样机的下轴—旋梭齿轮与旋梭转向（wenquest-cad 细则-0.7.6 第十五节查出）。

- 36 : 18 外啮合，中心距 31：节圆 20.667 / 10.333，比恰为 2（原 20.7 / 10.3，旋梭每转差 3.5°）。
- 外啮合两轮反向转：虚拟样机页里旋梭转角与下轴异号；钩线时刻（φ = PHC）梭尖在最上面。
- 梭尖楔体在尖端后面：旋梭在 +y 处往 −z 走，楔体就该在 +z 一侧。
"""
import base64
import json
import math
import re
from pathlib import Path

import numpy as np

BOOK = Path(__file__).resolve().parents[3] / "textbook" / "web-editions" / "sewing"
MODEL = BOOK / "models" / "proto_lockstitch.py"
MESH = BOOK / "src" / "lib" / "proto-lockstitch-mesh.js"


def _mesh():
    s = MESH.read_text(encoding="utf-8")
    return json.loads(s[s.index("=") + 1:].rstrip().rstrip(";"))


def _verts(d, key):
    return np.frombuffer(base64.b64decode(d["mesh"][key]["v"]), dtype=np.float32).reshape(-1, 3).astype(float)


def test_gear_pitch_radii_follow_tooth_counts():
    src = MODEL.read_text(encoding="utf-8")
    zl, zh = (int(x) for x in re.search(r"Z_GL, Z_GH = (\d+), (\d+)", src).groups())
    assert (zl, zh) == (36, 18)
    d = _mesh()["meta"]
    centre = d["YH"] - d["YL"]
    assert math.isclose(centre, 31.0, abs_tol=1e-9)
    r_l, r_h = centre * zl / (zl + zh), centre * zh / (zl + zh)
    assert math.isclose(r_l / r_h, 2.0, rel_tol=1e-12)
    assert abs(r_l - 20.667) < 1e-3 and abs(r_h - 10.333) < 1e-3
    # 网格里齿根、齿顶与模数一致，且两轮互不干涉（齿顶到对方齿根留间隙）
    m = 2 * r_l / zl
    dd = _mesh()
    for key, r, x0, x1 in (("lower", r_l, 30, 40), ("hook", r_h, 30, 38)):
        v = _verts(dd, key)
        g = v[(v[:, 0] >= x0 - 1e-3) & (v[:, 0] <= x1 + 1e-3)]
        rad = np.hypot(g[:, 1], g[:, 2])
        rad = rad[rad > 0.6 * r]
        assert abs(rad.min() - (r - 1.25 * m)) < 0.05, key
        assert r + m - 0.05 < rad.max() < r + 1.1 * m, key
    tip_l, tip_h = r_l + 1.1 * m, r_h + 1.1 * m
    assert tip_l + (r_h - 1.25 * m) < centre and tip_h + (r_l - 1.25 * m) < centre


def test_hook_turns_opposite_to_the_shafts_and_points_up_at_the_catch():
    for lang in ("zh", "en"):
        page = (BOOK / "src" / lang / "labs" / "proto-lockstitch.html").read_text(encoding="utf-8")
        line = re.search(r"upper\.rotation\.x=([^;]+);\s*lowG\.rotation\.x=([^;]+);\s*hookG\.rotation\.x=([^;]+);", page)
        assert line, lang
        up, low, hk = (x.replace(" ", "") for x in line.groups())
        assert up == low == "f*DEG"
        assert hk == "-2*(f-PHC)*DEG", (lang, hk)          # 外啮合：反向；φ = PHC 时转角为 0，梭尖在 +y
    # 转角对 φ 的导数：旋梭 −2，下轴 +1
    def ang(f, phc):
        return -2 * (f - phc)
    assert ang(206.0, 206.0) == 0.0 and ang(207.0, 206.0) - ang(206.0, 206.0) == -2.0


def test_hook_point_leads_in_the_new_direction():
    d = _mesh()
    v = _verts(d, "hook")
    xn, rh = d["meta"]["XN"], d["meta"]["RH"]
    wedge = v[(v[:, 0] > xn + 2.1) & (v[:, 0] < xn + 3.9) & (v[:, 1] > 0.6 * rh)]
    assert len(wedge) > 50
    # 绕 x 转 −α：+y 处的点往 −z 走；楔体在尖端后面，即 +z 一侧
    assert wedge[:, 2].mean() > 2.0
