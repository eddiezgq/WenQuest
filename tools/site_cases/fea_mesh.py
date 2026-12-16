"""第 195 轮：有限元结果的表面云图 → 网页三维模型（wq-robot-mesh/1，逐点颜色 vc）。

    python tools/site_cases/fea_mesh.py <结果.json[.gz]> <输出.json> [分析步序号]

颜色按 von Mises 应力线性映射到 jet 色标（与计算书的云图同一色标）；输出里记 vm_min / vm_max（MPa），页面画色标用。
"""
from __future__ import annotations

import gzip
import json
import sys
from pathlib import Path

import matplotlib
import numpy as np


def main(src: str, out: str, step: str = "0") -> None:
    op = gzip.open if src.endswith(".gz") else open
    with op(src, "rt", encoding="utf-8") as f:
        r = json.load(f)
    s = r["data"]["steps"][int(step)]
    sf = s["surface"]
    P = np.asarray(sf["positions"], float)
    T = np.asarray(sf["triangles"], int)
    v = np.asarray(sf["vm"], float)
    lo, hi = float(v.min()), float(v.max())
    rgb = matplotlib.colormaps["jet"]((v - lo) / ((hi - lo) or 1))[:, :3]
    part = {"n": "von Mises 应力", "n_en": "von Mises stress", "k": "made", "b": "base",
            "v": [round(c * 10) for c in P.ravel()], "i": [int(k) for k in T.ravel()],
            "vc": [round(c * 255) for c in rgb.ravel()], "noEdges": True}
    Path(out).write_text(json.dumps({"format": "wq-robot-mesh/1", "slug": Path(out).stem, "scale": 0.1, "parts": [part],
                                     "joints": [], "vm_min_mpa": round(lo, 3), "vm_max_mpa": round(hi, 3),
                                     "study": r["data"].get("study", {}).get("name") if isinstance(r["data"].get("study"), dict) else None},
                                    separators=(",", ":")), encoding="utf-8")
    print(out, len(T), "triangles", lo, hi)


if __name__ == "__main__":
    main(*sys.argv[1:])
