"""第 193 轮：机壳几何检查（严格检查、顶点公差、零长度边、gmsh 网格）。

两种用法：

1. 在 FreeCAD 里（housing.py 生成完调用，或单独查一个形体）：

       import geom_check
       r = geom_check.strict(shape)          # 逐面布尔前检查（BOP check），不修
       r = geom_check.summary(shape)         # strict + 顶点公差 + 零长度边，给 stats.json

   判据与 freecad-ai-parts `freecad_addon/fc/partreq_model.py::strict_check` 相同（ADR-0164 §13），
   在这里另写一份，不跨仓库调用。

2. 用普通 Python（装了 gmsh）检查 STEP 能不能划体网格：

       python3 tools/wqls/cad/geom_check.py mesh <a.step> [<b.step> …] [--json out.json]

   每个文件按粗、中、细三种尺寸各划一次（MeshSizeMax 24 / 12 / 6 mm；先 Delaunay 3D，不成再 Frontal 3D），
   报四面体数和失败原因；失败时给出 gmsh 点名的面号与该面的包围盒中心（找位置用）。

   STEP 与 BREP 都能查。第 193 轮查明：STEP 写出再读回会把边的公差压到 1e-7，内存里 0.01 mm 以内接上的边
   读回来就判“曲线不在曲面上”（上件 5 个坏面变 247 个），所以分析用的文件另出一份 BREP（OpenCascade 原生格式）。
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter

SIZES = {"coarse": 24.0, "medium": 12.0, "fine": 6.0}
_ERR = re.compile(r"Error in (\w+): BOPAlgo[ _](\w+)")
KINDS = {
    "InvalidCurveOnSurface": "曲线不在曲面上",
    "SelfIntersect": "自相交",
    "TooSmallEdge": "边太短",
    "NonRecoverableFace": "面无法恢复",
    "IncompatibilityOfVertex": "顶点不一致",
    "IncompatibilityOfEdge": "边不一致",
    "IncompatibilityOfFace": "面不一致",
    "OperationAborted": "检查中止",
    "GeomAbs_C0": "曲面只有 C0 连续",
}


# ---------------------------------------------------------------- FreeCAD 一侧

def _errors(shape) -> Counter:
    try:
        shape.check(True)
    except ValueError as e:                       # FreeCAD 用 ValueError 报 BOP 检查结果
        return Counter(KINDS.get(k, k) for _, k in _ERR.findall(str(e)))
    return Counter()


def strict(shape) -> dict:
    """整体结论 + 逐面缺陷（面号、曲面类型、形心、缺陷种类）。"""
    if shape.isNull() or not shape.Faces:
        return {"ok": False, "valid": False, "n_faces": 0, "whole": {"模型是空的": 1}, "faces": []}
    whole = _errors(shape)
    faces = []
    for i, f in enumerate(shape.Faces):
        k = _errors(f)
        if k:
            c = f.CenterOfMass
            faces.append({"index": i, "surface": type(f.Surface).__name__,
                          "center": [round(c.x, 2), round(c.y, 2), round(c.z, 2)], "area_mm2": round(f.Area, 3),
                          "kinds": dict(k)})
    valid = bool(shape.isValid())
    return {"ok": valid and not whole and not faces, "valid": valid, "n_faces": len(shape.Faces),
            "whole": dict(whole), "faces": faces}


def summary(shape, keep_faces: int = 400) -> dict:
    """给 stats.json 的一行：严格检查计数 + 顶点公差 + 零长度边（逐面明细最多 keep_faces 条）。"""
    r = strict(shape)
    kinds = Counter()
    for f in r["faces"]:
        kinds.update(f["kinds"])
    zl = [e for e in shape.Edges if e.Length < 1e-6]
    return {"ok": r["ok"], "valid": r["valid"], "n_faces": r["n_faces"], "bad_faces": len(r["faces"]),
            "whole": r["whole"], "face_kinds": dict(kinds),
            "max_vertex_tol_mm": round(max((v.Tolerance for v in shape.Vertexes), default=0.0), 4),
            "zero_len_edges": len(zl),
            "zero_len_at": sorted({(round(e.Vertexes[0].Point.x, 1), round(e.Vertexes[0].Point.y, 1),
                                    round(e.Vertexes[0].Point.z, 2)) for e in zl if e.Vertexes}),
            "faces": r["faces"][:keep_faces]}


# ---------------------------------------------------------------- gmsh 一侧（普通 Python）

def mesh_one(path: str, size: float) -> dict:
    """先用 Delaunay（Algorithm3D=1），不成再用 Frontal（=4）；报用了哪个、四面体数、失败原因和位置。"""
    import gmsh
    out = {"ok": False, "tets": 0, "algo3d": None, "error": "", "where": []}
    for algo in (1, 4):
        gmsh.initialize()
        try:
            gmsh.option.setNumber("General.Terminal", 0)
            gmsh.model.add("m")
            gmsh.model.occ.importShapes(path)
            gmsh.model.occ.synchronize()
            gmsh.option.setNumber("Mesh.MeshSizeMax", size)
            gmsh.option.setNumber("Mesh.MeshSizeMin", min(1.5, size / 4))
            gmsh.option.setNumber("Mesh.Algorithm3D", algo)
            err = ""
            try:
                gmsh.model.mesh.generate(3)
            except Exception as e:  # noqa: BLE001 - gmsh 用 Exception 报划分失败
                err = str(e)[:300]
            n3 = 0
            for dim, tag in gmsh.model.getEntities(3):
                _, tags, _ = gmsh.model.mesh.getElements(dim, tag)
                n3 += sum(len(x) for x in tags)
            where = []
            for m in re.finditer(r"surface (\d+)", err):
                tag = int(m.group(1))
                try:
                    b = gmsh.model.getBoundingBox(2, tag)
                    where.append({"surface": tag, "center": [round((b[0] + b[3]) / 2, 1), round((b[1] + b[4]) / 2, 1),
                                                              round((b[2] + b[5]) / 2, 1)]})
                except Exception:  # noqa: BLE001, S112 - 面号读不到位置就不写这一条
                    continue
            if not err and n3 == 0:
                err = "no tetrahedra"
            out = {"ok": not err and n3 > 0, "tets": n3, "algo3d": algo, "error": err, "where": where[:5]}
            if out["ok"]:
                return out
        finally:
            gmsh.finalize()
    return out


def mesh_report(paths: list[str], timeout: int = 900) -> dict:
    """每次划分放在单独的进程里（gmsh 在坏几何上可能直接崩溃，崩了记为失败，不连累别的）。"""
    import subprocess
    rep = {}
    for p in paths:
        rep[p.rsplit("/", 1)[-1]] = r = {}
        for k, size in SIZES.items():
            try:
                cp = subprocess.run([sys.executable, __file__, "mesh1", p, str(size)], capture_output=True, text=True,
                                    timeout=timeout, check=False)
                line = [ln for ln in cp.stdout.splitlines() if ln.startswith("{")]
                r[k] = json.loads(line[-1]) if line else {"ok": False, "tets": 0, "algo3d": None,
                                                           "error": f"crashed (exit {cp.returncode})", "where": []}
            except subprocess.TimeoutExpired:
                r[k] = {"ok": False, "tets": 0, "algo3d": None, "error": f"timeout {timeout}s", "where": []}
    return rep


if __name__ == "__main__" and len(sys.argv) == 4 and sys.argv[1] == "mesh1":
    print(json.dumps(mesh_one(sys.argv[2], float(sys.argv[3]))))
elif __name__ == "__main__" and len(sys.argv) > 2 and sys.argv[1] == "mesh":
    args = sys.argv[2:]
    out = None
    if "--json" in args:
        i = args.index("--json")
        out = args[i + 1]
        args = args[:i] + args[i + 2:]
    rep = mesh_report(args)
    for f, r in rep.items():
        print(f, " ".join(f"{k}:{'ok' if v['ok'] else 'FAILED'}({v['tets']})" for k, v in r.items()))
    if out:
        with open(out, "w", encoding="utf-8") as fh:
            json.dump(rep, fh, ensure_ascii=False, indent=1)
