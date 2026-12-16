"""第 195 轮：机壳夹具案例页的网页三维模型（wq-robot-mesh/1，没有关节，每个零件带颜色）。

拼装照 freecad-ai-parts 的 tools/fixture_m1/render_occ.py（同一套纯函数，只摆不算）：零件 STEP 用 OpenCascade 三角化，
底板、支承、压紧、定位件画程序查干涉用的包络长方体；夹具与零件的接触点画成小方块。

    # 要 freecad-ai-parts 要求的 cadquery-ocp==7.8.1.1.post1
    python tools/site_cases/fixture_mesh.py <freecad-ai-parts 目录> <作业.json> <零件.step> <库> <输出.json>

输出坐标取 0.1 mm 整数，单位 mm（scale 0.1）。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

COLOR = {"part": "0x8d9aa3", "底板": "0x6b7378", "支承": "0x9aa7ad", "压紧": "0x3a6fb0", "定位板": "0xc8913a",
         "定位销": "0xb02a2a", "接触点": "0xf2b705"}
NAME_EN = {"part": "Workpiece (housing)", "底板": "Grid base plate", "支承": "Support", "压紧": "Clamp",
           "定位板": "Locating plate", "定位销": "Locating pin", "接触点": "Contact point"}


def mesh(polys: list[np.ndarray]) -> tuple[list[int], list[int]]:
    v, idx = [], []
    for p in polys:
        p = np.asarray(p)
        base = len(v) // 3
        for q in p:
            v += [round(float(c) * 10) for c in q]
        for k in range(1, len(p) - 1):          # 扇形分三角（长方体面是四边形，零件是三角形）
            idx += [base, base + k, base + k + 1]
    return v, idx


def main(fap: str, job_path: str, step: str, key: str, out: str) -> None:
    root = Path(fap).resolve()
    sys.path[:0] = [str(root), str(root / "tools" / "fixture_m1")]
    import render_occ as RO
    from engine.fixture import assemble as A
    from engine.fixture import plan as P
    from engine.fixture import realpart as R
    from tools.fixture_m1 import run_job as J

    job, geom, setup, feats, rj = J.load(Path(job_path).resolve())
    st, cond = J.conditions(job)
    rp, rc = J.real_library()
    plates, stock, comps, cands = J.library(key, job["libraries"][key], rp, rc)
    res = R.run(geom, setup, feats, rj, plates, stock, comps, settings=st, candidates=cands, cond=cond)
    a = res.assembly
    if a is None or a.status != "ok":
        raise SystemExit("夹具没拼出来")
    rot, tx, ty, tz = a.pose
    M = np.array(res.rotation, dtype=float)
    lo, hi = geom.bbox
    corners = [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    off = np.array([-min(P._apply(res.rotation, c)[k] for c in corners) for k in range(3)])

    def place(v):
        r = v @ M.T + off
        c, s_ = np.cos(np.radians(rot)), np.sin(np.radians(rot))
        x, y = r[..., 0] * c - r[..., 1] * s_, r[..., 0] * s_ + r[..., 1] * c
        return np.stack([x + tx, y + ty, r[..., 2] + tz], axis=-1)

    parts = []

    def add(name, kind, polys):
        v, i = mesh(polys)
        parts.append({"n": name, "n_en": NAME_EN[kind], "k": "made", "c": COLOR[kind], "b": "base", "v": v, "i": i})

    add("机壳（工件）", "part", list(place(RO.tris(step, 0.6))))
    pl = A.plate_info(next(p for p in plates if p["id"] == a.plate))
    add("孔系底板", "底板", RO.box_faces((-pl.L / 2, -pl.W / 2, -pl.H), (pl.L / 2, pl.W / 2, 0)))
    for c in a.columns:
        kind = "压紧" if c.press is not None else "支承"
        add(kind, kind, [f for p in c.parts for b in p.solid() for f in RO.box_faces(b.lo, b.hi)])
    for name, b in res.shown:
        add(name, name if name in COLOR else "支承", RO.box_faces(b.lo, b.hi))
    for _n, q, _x in a.contacts:
        q = np.asarray(q, dtype=float)
        add("接触点", "接触点", RO.box_faces(q - 3, q + 3))
    Path(out).write_text(json.dumps({"format": "wq-robot-mesh/1", "slug": Path(out).stem, "scale": 0.1,
                                     "parts": parts, "joints": [],
                                     "source": f"freecad-ai-parts {Path(job_path).name} library {key}"},
                                    separators=(",", ":")), encoding="utf-8")
    print(f"{out}: {len(parts)} parts, {sum(len(p['i']) // 3 for p in parts)} triangles, BOM {sum(a.bom.values())}")


if __name__ == "__main__":
    main(*sys.argv[1:6])
