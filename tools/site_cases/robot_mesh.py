"""第 190 轮：把零件库重跑出来的整机 STEP 三角化成网页三维模型 assets/<slug>.robot.json（在 FreeCAD 自带的 Python 里运行）。

    # 先在 freecad-ai-parts 里重跑三维装配（只跑这一步，不跑有限元）：
    #   案例 A：python -m assist.robot_cad <case>/out/concept-result.json <case>/out/build-result.json -o <tmp>/cad --plates <case>/plates.json
    #   案例 B：python -m assist.gantry_cad <case>/out/concept-result.json <case>/out/build-result.json -o <tmp>/out --no-fea
    $FC/usr/bin/python tools/site_cases/robot_mesh.py teaching-arm <tmp>/cad/assembly.step <tmp>/cad/cad-result.json <case>/out/concept-result.json
    $FC/usr/bin/python tools/site_cases/robot_mesh.py sewing-loader <tmp>/out/cad/assembly.step <tmp>/out/cad-result.json <case>/out/concept-result.json

STEP 里的实体没有名字，顺序与 cad-result.json 的零件表一致（按体积逐个核对，对不上就停）。
输出：每个零件的三角网格（坐标取 0.1 mm 整数）、属于哪个运动体、种类；各关节的类型、轴线、零位时的全局原点、行程。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import FreeCAD
import Import
import MeshPart

DENSITY = {"6061-T6": 2.70e-6, "7075-T6": 2.81e-6}   # kg/mm³，只用来核对实体顺序
TOL = {"teaching-arm": (0.3, 0.6), "sewing-loader": (1.5, 0.6)}  # 三角化：弦高 mm、角度 rad（小孔不用分得太细）


def parts_of(cad: dict) -> list[dict]:
    return cad["parts"] if "parts" in cad else cad["cad"]["parts"]


def joints_of(concept: dict) -> list[dict]:
    ch = concept["chosen"]
    return ch["joints"]


FINE = (0.08, 0.12)   # 电影渲染用的细网格（近景不出棱面）：弦高 mm、角度 rad；坐标取 0.01 mm 整数，gzip


def main(slug: str, step: str, cad_json: str, concept_json: str, fine: bool = False) -> None:
    cad = json.loads(Path(cad_json).read_text(encoding="utf-8"))
    concept = json.loads(Path(concept_json).read_text(encoding="utf-8"))
    parts = parts_of(cad)
    doc = FreeCAD.newDocument("m")
    Import.insert(step, "m")
    solids = [o.Shape for o in doc.Objects if hasattr(o, "Shape") and o.Shape.Solids and o.TypeId == "Part::Feature"]
    if len(solids) != len(parts):
        raise SystemExit(f"STEP 有 {len(solids)} 个实体，零件表 {len(parts)} 个，对不上")
    out_parts, checked = [], 0
    for p, sh in zip(parts, solids):
        rho = DENSITY.get(p.get("material", ""))
        if rho and p.get("mass_kg"):
            v_expect = p["mass_kg"] / rho
            if abs(sh.Volume - v_expect) > 0.03 * v_expect:
                raise SystemExit(f"{p['name']}：实体体积 {sh.Volume:.0f} 与质量算出的 {v_expect:.0f} mm³ 差太多，顺序可能错了")
            checked += 1
        lin, ang = FINE if fine else TOL[slug]
        m = MeshPart.meshFromShape(Shape=sh, LinearDeflection=lin, AngularDeflection=ang, Relative=False)
        v, f = m.Topology
        out_parts.append({"n": p["name"], "k": p.get("kind") or p.get("group"), "b": p["body"],
                          "v": [round(c * (100 if fine else 10)) for pt in v for c in (pt.x, pt.y, pt.z)],
                          "i": [k for tri in f for k in tri],
                          "c": [round(c, 1) for c in (sh.BoundBox.Center.x, sh.BoundBox.Center.y, sh.BoundBox.Center.z)]})
    # 关节：零位时各坐标系与世界平行，全局原点 = 父关节原点 + 本关节 origin_mm（方案里的约定）
    js, at = [], {}
    for j in joints_of(concept):
        base = at.get(j["parent"], [0.0, 0.0, 0.0])
        o = [base[i] + j["origin_mm"][i] for i in range(3)]
        at[j["child"]] = o
        js.append({"id": j["id"], "type": j["type"], "parent": j["parent"], "child": j["child"], "axis": j["axis"],
                   "origin": o, "range": j.get("range_deg") or j.get("range_mm")})
    # 零件表里的运动体名（案例 B 写 x / y / z / c）换成关节的子体名（y_beam / z_housing …）：按关节号的后缀对
    alias = {j["id"].split("_")[-1]: j["child"] for j in js if "_" in j["id"]}
    for p in out_parts:
        p["b"] = alias.get(p["b"], p["b"])
    # 案例 B 的 C 轴：方案里只给了名义原点，实际轴线在旋转头上（三维装配把它放在立杆前 38.1 mm）——取 C 轴上零件包围盒中心的 x、y
    for j in js:
        kids = [p for p in out_parts if p["b"] == j["child"]]
        if slug == "sewing-loader" and j["type"] == "revolute" and kids:
            j["origin"][0] = round(sum(p["c"][0] for p in kids) / len(kids), 1)
            j["origin"][1] = round(sum(p["c"][1] for p in kids) / len(kids), 1)
    res = {"format": "wq-robot-mesh/1", "slug": slug, "scale": 0.01 if fine else 0.1, "parts": out_parts, "joints": js,
           "source": {"step": Path(step).name, "parts_checked_by_volume": checked}}
    dst = Path(__file__).resolve().parent / "assets" / f"{slug}.robot{'.fine.json.gz' if fine else '.json'}"
    txt = json.dumps(res, ensure_ascii=False, separators=(",", ":"))
    if fine:
        import gzip
        dst.write_bytes(gzip.compress(txt.encode("utf-8"), 9, mtime=0))
    else:
        dst.write_text(txt, encoding="utf-8")
    tris = sum(len(p["i"]) // 3 for p in out_parts)
    print(f"{dst.name}: {len(out_parts)} 个零件（{checked} 个按体积核对顺序），{tris} 个三角形，{dst.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(*sys.argv[1:5], fine="--fine" in sys.argv)
