"""第 190 轮补：WQ-LS 平缝机整机的问渠 CAD 光线追踪产品图（首页案例卡片、WQ-LS 页签用）。

网格取数字工厂 WQ-LS 三维页同一份数据（factory/digital/web/public/wqls/ 的 machine.json、mesh.bin、frames.bin，
由 tools/wqls/g6_web.py 从 FreeCAD 实体划分），姿态取运动表里主轴角 φ 那一帧；灯光、地面、曝光与 cad_render.py 同一套深色摄影棚。
在 FreeCAD 自带的 Python 里运行（要 pyluxcore）：

    $FC/usr/bin/python tools/site_cases/wqls_render.py --wqcad <wenquest-cad 仓库> --out wqls.png \
        --phi 120 --cam '{"az": -38, "el": 14, "dist": 1.05, "lens": 70}' --seconds 240
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import FreeCAD
import numpy as np  # 必须在 pyluxcore 之前载入

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import cad_render

V = FreeCAD.Vector
WQLS = ROOT / "factory" / "digital" / "web" / "public" / "wqls"
# 三维页的外观名 → 问渠外观库（颜色取三维页同一组，机壳用浅灰哑光漆）
LOOK = {"metal": ("steel", (0.60, 0.61, 0.62)), "chrome": ("chrome", None), "black": ("plastic_matte", (0.025, 0.027, 0.03)),
        "brass": ("brass", None), "steelDark": ("steel", (0.30, 0.32, 0.34)), "copper": ("copper", None),
        "magnet": ("steel", (0.45, 0.47, 0.50)), "glassDisc": ("plastic_glossy", (0.45, 0.60, 0.68)),
        "graphite": ("plastic_matte", (0.06, 0.065, 0.07)), "blue": ("plastic_glossy", (0.10, 0.30, 0.75)),
        "shell": ("car_paint", (0.42, 0.44, 0.46))}


DEFAULT: dict = {}


class Item:
    def __init__(self, label, groups, lo, hi):
        self.label, self.groups = label, groups
        self.shape = type("S", (), {"BoundBox": FreeCAD.BoundBox(V(*lo), V(*hi))})()


class RW:
    """问渠渲染模块的外壳：网格直接给（三维页已划好），其余照用。"""
    def __init__(self, R):
        self._R = R

    def __getattr__(self, k):
        return getattr(self._R, k)

    @staticmethod
    def item_meshes(it, _defl):
        return it.groups


def load(phi, feed="s3", press="down", opt="none", trim="sew"):
    D = json.loads((WQLS / "machine.json").read_text(encoding="utf-8"))
    MB = (WQLS / "mesh.bin").read_bytes()
    FR = np.frombuffer((WQLS / "frames.bin").read_bytes(), dtype=np.float32)
    gi, fi = D["gkeys"].index(f"{feed},{press},{opt}"), D["fkeys"].index(f"{feed},{press},{trim}")
    NF, k = D["frames"], round(phi / D["step_deg"]) % D["frames"]
    items = []
    for name, info in D["parts"].items():
        if info.get("need") in ("T", "E"):
            continue
        g = info["g"]
        mid = g if isinstance(g, int) else g[gi]
        if mid < 0:
            continue
        m = D["meshes"][mid]
        q = np.frombuffer(MB, dtype=np.int16, count=m["nv"] * 3, offset=m["v"]).reshape(-1, 3).astype(np.float64)
        P = np.array(m["lo"]) + (q + 32768) * np.array(m["sc"])
        idx = np.frombuffer(MB, dtype=np.uint32 if m["i32"] else np.uint16, count=m["ni"], offset=m["i"]).reshape(-1, 3)
        f = info.get("f")
        seq = -1 if f is None else (f if isinstance(f, int) else f[fi])
        if seq >= 0:   # 运动表：每帧 3×4 矩阵（行主序）
            M = FR[(seq * NF + k) * 12:(seq * NF + k) * 12 + 12].astype(np.float64).reshape(3, 4)
            P = P @ M[:, :3].T + M[:, 3]
        # 顶点法向（面积加权，同三维页 computeVertexNormals）
        a, b, c = P[idx[:, 0]], P[idx[:, 1]], P[idx[:, 2]]
        fn = np.cross(b - a, c - a)
        N = np.zeros_like(P)
        for j in range(3):
            np.add.at(N, idx[:, j], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        look = LOOK["shell"] if info["group"] == "hsg" else LOOK.get(info.get("show", "metal"), LOOK["metal"])
        if look[1] is None:   # 没给颜色：用外观库的默认色
            look = (look[0], DEFAULT[look[0]])
        S = 0.001
        groups = {look: ([tuple(p) for p in (P * S)], [tuple(int(x) for x in t) for t in idx], [tuple(n) for n in N])}
        items.append(Item(name, groups, P.min(axis=0), P.max(axis=0)))
    return items


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wqcad", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--phi", type=float, default=120.0)
    ap.add_argument("--cam", default='{"az": -38, "el": 14, "dist": 1.05, "lens": 70}')
    ap.add_argument("--w", type=int, default=1920)
    ap.add_argument("--h", type=int, default=1080)
    ap.add_argument("--seconds", type=int, default=240)
    a = ap.parse_args()
    sys.path.insert(0, str(Path(a.wqcad) / "mod" / "WenQuest"))
    from wenquest import render as R
    DEFAULT.update({k: v[4] for k, v in R.APP.items()})
    items = load(a.phi)
    print("parts", len(items), "tris", sum(len(next(iter(it.groups.values()))[1]) for it in items))
    cad_render.finish(RW(R), a, items, {"phi_deg": a.phi})


if __name__ == "__main__":
    main()
