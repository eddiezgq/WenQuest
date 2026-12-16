"""第 195 轮：把几个 STEP 三角化，拼成一个网页三维模型（wq-robot-mesh/1，没有关节，每个零件带颜色）。

    python tools/site_cases/step_mesh.py <输出.json> <弦高 mm> [--cut 轴 值] 名称:英文名:颜色:金属度:粗糙度:文件.step ...

--cut y 71.5：剖切，去掉 y < 71.5 的部分（看褶包截面用）。

颜色写 0xRRGGBB。用 OpenCascade（cadquery-ocp）剖分，坐标取 0.1 mm 整数。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from OCP.BRep import BRep_Tool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPControl import STEPControl_Reader
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS


def tessellate(path: str, defl: float, cut: tuple[str, float] | None = None) -> tuple[list[int], list[int]]:
    r = STEPControl_Reader()
    if r.ReadFile(path) != IFSelect_RetDone:
        raise SystemExit(f"读不了 {path}")
    r.TransferRoots()
    shape = r.OneShape()
    if cut:
        from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
        from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox
        from OCP.gp import gp_Pnt

        ax, val = "xyz".index(cut[0]), cut[1]
        lo, hi = [-1e4] * 3, [1e4] * 3
        hi[ax] = val
        shape = BRepAlgoAPI_Cut(shape, BRepPrimAPI_MakeBox(gp_Pnt(*lo), gp_Pnt(*hi)).Shape()).Shape()
    BRepMesh_IncrementalMesh(shape, defl, False, 0.35, True)
    v, idx = [], []
    ex = TopExp_Explorer(shape, TopAbs_FACE)
    while ex.More():
        f = TopoDS.Face_s(ex.Current())
        loc = TopLoc_Location()
        t = BRep_Tool.Triangulation_s(f, loc)
        if t is not None:
            tr = loc.Transformation()
            base = len(v) // 3
            for k in range(1, t.NbNodes() + 1):
                p = t.Node(k).Transformed(tr)
                v += [round(p.X() * 10), round(p.Y() * 10), round(p.Z() * 10)]
            rev = f.Orientation() == TopAbs_REVERSED
            for k in range(1, t.NbTriangles() + 1):
                a, b, c = t.Triangle(k).Get()
                idx += [base + a - 1, base + c - 1, base + b - 1] if rev else [base + a - 1, base + b - 1, base + c - 1]
        ex.Next()
    return v, idx


def main(out: str, defl: str, *specs: str) -> None:
    parts, cut, specs = [], None, list(specs)
    if specs and specs[0] == "--cut":
        cut, specs = (specs[1], float(specs[2])), specs[3:]
    for s in specs:
        name, name_en, color, metal, rough, path = s.split(":", 5)
        v, i = tessellate(path, float(defl), cut)
        parts.append({"n": name, "n_en": name_en, "k": "made", "c": color, "m": float(metal), "r": float(rough),
                      "b": "base", "v": v, "i": i, "noEdges": True})
        print(f"{name}: {len(i) // 3} 三角形")
    Path(out).write_text(json.dumps({"format": "wq-robot-mesh/1", "slug": Path(out).stem, "scale": 0.1, "parts": parts,
                                     "joints": []}, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main(*sys.argv[1:])
