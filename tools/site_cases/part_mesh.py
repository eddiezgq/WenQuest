"""第 190 轮：单个零件（零件库演练产出的 STEP）三角化成电影渲染用的细网格 assets/<名>.parts.fine.json.gz（在 FreeCAD 自带的 Python 里运行）。
    $FC/usr/bin/python tools/site_cases/part_mesh.py cobot-joint RJ-201=<RJ-201.step>=steel J2-HSG=<J2-HSG.step>=alu …
每个零件挪到包围盒中心在 x、y 原点、底面 z = 0；外观（look）只是显示，用 tools/blender/cine.py 里的写实材质名。"""
from __future__ import annotations

import gzip
import json
import sys
from pathlib import Path

import FreeCAD  # noqa: F401
import MeshPart
import Part


def main(name: str, items: list[str]) -> None:
    parts = []
    for it in items:
        pid, path, look = it.split("=")
        s = Part.read(path)
        b = s.BoundBox
        s.translate(FreeCAD.Vector(-b.Center.x, -b.Center.y, -b.ZMin))
        m = MeshPart.meshFromShape(Shape=s, LinearDeflection=0.05, AngularDeflection=0.10, Relative=False)
        v, f = m.Topology
        parts.append({"n": pid, "look": look, "size_mm": [round(b.XLength, 1), round(b.YLength, 1), round(b.ZLength, 1)],
                      "v": [round(c * 100) for p in v for c in (p.x, p.y, p.z)], "i": [k for t in f for k in t]})
    out = Path(__file__).resolve().parent / "assets" / f"{name}.parts.fine.json.gz"
    out.write_bytes(gzip.compress(json.dumps({"format": "wq-parts-mesh/1", "scale": 0.01, "parts": parts},
                                             separators=(",", ":")).encode(), 9, mtime=0))
    print(out.name, [(p["n"], len(p["i"]) // 3) for p in parts], out.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
