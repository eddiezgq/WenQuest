"""第 190 轮：用问渠 CAD 的渲染（wenquest-cad 的 wenquest/render.py，LuxCoreRender 光线追踪 + Intel 降噪）出机器人产品图。
在 FreeCAD 自带的 Python 里运行（要装 pyluxcore，问渠 CAD 安装包里本来就带）：

    $FC/usr/bin/python tools/site_cases/cad_render.py --wqcad <wenquest-cad 仓库> --slug teaching-arm \
        --step <assembly.step> --cad <cad-result.json> --concept <concept-result.json> --t 1.2 \
        --cam '{"az": 35, "el": 16, "dist": 2.6, "lens": 50}' --out hero.png --seconds 240

零件：零件库重跑出来的整机 STEP（实体顺序与 cad-result.json 零件表一致，按体积核对）；姿态：校核运动在 t 时刻的关节值
（robot_motion.py）；外观：按零件种类配问渠外观库里的外观；场景：在问渠渲染器的材质、相机、网格之上换成深色摄影棚
（低环境光、三盏面光、能映出倒影的深色地面）。"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy  # noqa: F401  必须在 pyluxcore 之前载入（它换了内存分配器，之后再载 numpy 会崩）
import FreeCAD
import Import

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import robot_motion  # noqa: E402

V = FreeCAD.Vector
DENSITY = {"6061-T6": 2.70e-6, "7075-T6": 2.81e-6}
# 零件种类 → 问渠外观库的键和颜色
LOOK_PART = {"alu": ("aluminium", None), "steel": ("stainless_brushed", (0.66, 0.67, 0.69))}
LOOK = {
    "actuator": ("plastic_matte", (0.018, 0.019, 0.021)),      # 模组外壳：黑色哑光
    "bracket": ("aluminium", None), "made": ("aluminium", None), "link": ("aluminium", None),
    "frame": ("stainless_brushed", (0.62, 0.63, 0.64)),        # 门架型材：拉丝
    "module": ("steel", (0.30, 0.38, 0.46)),                   # 直线模组：蓝灰阳极氧化
    "gripper": ("plastic_glossy", (0.95, 0.55, 0.06)),         # 吸盘：品牌琥珀色
}


def poses(parts, joints, vals, slug):
    """每个运动体的世界位姿（零位时各关节坐标系与世界平行；转动绕关节原点，移动沿轴）。"""
    alias = {j["id"].split("_")[-1]: j["child"] for j in joints if "_" in j["id"]}
    for p in parts:
        p["_b"] = alias.get(p["body"], p["body"])
    at, pl = {"base": V()}, {"base": FreeCAD.Placement()}
    for j in joints:
        o = at.get(j["parent"], V()) + V(*j["origin_mm"])
        at[j["child"]] = o
        x = vals.get(j["id"], 0.0)
        if j["type"] == "revolute":
            if slug == "sewing-loader":   # C 轴实际在旋转头上（同 robot_mesh.py）
                kids = [p for p in parts if p["_b"] == j["child"]]
                if kids:
                    o = V(sum(k["_c"].x for k in kids) / len(kids), sum(k["_c"].y for k in kids) / len(kids), o.z)
            step = FreeCAD.Placement(V(), FreeCAD.Rotation(V(*j["axis"]), x), o)
        else:
            step = FreeCAD.Placement(V(*j["axis"]) * x, FreeCAD.Rotation())
        pl[j["child"]] = pl.get(j["parent"], FreeCAD.Placement()).multiply(step)
    return pl


def scene_lines(R, items, bb, cam, w, h, c):
    """问渠渲染器的相机、材质、网格（R.camera_props / R.material_props / R.item_meshes），灯光与地面换成深色摄影棚。"""
    S = R.S
    ctr, D = bb.Center * S, bb.DiagonalLength * S
    lines = R.camera_props(cam, w, h, bb)
    if c.get("fstop"):   # 浅景深：对焦在看的那一点
        f = c.get("lens", 50) / 1000.0
        lines += [f"scene.camera.lensradius = {f / c['fstop'] / 2}",
                  f"scene.camera.focaldistance = {(c['_look'] - cam['pos']).Length * S}"]
    lines += ["scene.lights.env.type = constantinfinite", "scene.lights.env.color = 1 1 1",
              "scene.lights.env.gain = 0 0 0"]   # 纯黑背景：地面远处与掠射反光都暗下去
    for name, (dx, dy, dz), gain, col, rad in (("key", (-1.1, -1.2, 1.4), 4.0, (1.0, 0.95, 0.88), 0.30),
                                              ("fill", (1.4, -1.1, 0.35), 0.8, (0.85, 0.90, 1.0), 0.45),
                                              ("rim", (0.6, 1.6, 1.1), 5.0, (0.70, 0.82, 1.0), 0.15)):
        p = ctr + V(dx, dy, dz) * D
        r2 = (p - ctr).Length ** 2
        lines += [f"scene.lights.{name}.type = sphere", f"scene.lights.{name}.position = {p.x} {p.y} {p.z}",
                  f"scene.lights.{name}.radius = {rad * D}", f"scene.lights.{name}.color = {col[0]} {col[1]} {col[2]}",
                  f"scene.lights.{name}.gain = {gain * r2} {gain * r2} {gain * r2}"]
    lines += ["scene.materials.floor_mat.type = glossy2", "scene.materials.floor_mat.kd = 0.010 0.011 0.013",
              "scene.materials.floor_mat.ks = 0.035 0.035 0.035", "scene.materials.floor_mat.uroughness = 0.12",
              "scene.materials.floor_mat.vroughness = 0.12"]
    defl = R.deflection_for(bb) * 0.5
    mats, meshes = {}, []
    for i, it in enumerate(items):
        for (key, color), (P, T, N) in R.item_meshes(it, defl).items():
            m = mats.get((key, color))
            if m is None:
                m = mats[(key, color)] = f"m{len(mats)}"
                lines += R.material_props(m, key, color)
            meshes.append((f"o{i}_{m}", P, T, N, m))
    for k, ar in enumerate(c.get("areas", [])):   # 台面上的区域（mm，z = 台面）：很淡的自发光面，和短片一致
        x0, y0, x1, y1 = (v * S for v in ar["rect"])
        zz = ar.get("z", 0.5) * S
        lines += [f"scene.materials.area{k}.type = matte", f"scene.materials.area{k}.kd = 0.02 0.02 0.02",
                  "scene.materials.area{0}.emission = {1} {2} {3}".format(k, *ar["glow"])]
        meshes.append((f"area{k}", [(x0, y0, zz), (x1, y0, zz), (x1, y1, zz), (x0, y1, zz)], [(0, 1, 2), (0, 2, 3)],
                       None, f"area{k}"))
    z, L = bb.ZMin * S, 40 * D
    meshes.append(("floor", [(ctr.x - L, ctr.y - L, z), (ctr.x + L, ctr.y - L, z), (ctr.x + L, ctr.y + L, z),
                             (ctr.x - L, ctr.y + L, z)], [(0, 1, 2), (0, 2, 3)], None, "floor_mat"))
    return lines, meshes


def render(R, items, bb, cam, w, h, seconds, c):
    """先用小图试曝光（取模型上亮部的 99.5% 分位），再按固定曝光出正式图（不用自动曝光：深色背景会被提亮发灰）。"""
    import numpy as np
    lc = R.lux()

    def run(ww, hh, secs, scale):
        lines, meshes = scene_lines(R, items, bb, cam, ww, hh, c)
        sp = lc.Properties()
        sp.SetFromString("\n".join(lines))
        sc = lc.Scene()
        sc.Parse(sp)
        for name, P, T, N, m in meshes:
            sc.DefineMesh(name + "_shape", P, T, N, None, None, None)
            op = lc.Properties()
            op.SetFromString(f"scene.objects.{name}.shape = {name}_shape\nscene.objects.{name}.material = {m}")
            sc.Parse(op)
        film = ["renderengine.type = PATHCPU", "sampler.type = SOBOL", f"film.width = {ww}", f"film.height = {hh}",
                "film.outputs.0.type = RGB", "film.outputs.0.filename = rgb.exr",
                "film.outputs.1.type = ALPHA", "film.outputs.1.filename = alpha.exr",
                "film.outputs.2.type = RGB_IMAGEPIPELINE", "film.outputs.2.filename = image.png",
                "path.pathdepth.total = 12", "path.pathdepth.specular = 12", "path.clamping.variance.maxvalue = 6",
                "batch.haltspp = 8192", f"batch.halttime = {secs}",
                "film.imagepipelines.0.0.type = INTEL_OIDN",
                "film.imagepipelines.0.1.type = TONEMAP_LINEAR", f"film.imagepipelines.0.1.scale = {scale}",
                "film.imagepipelines.0.2.type = GAMMA_CORRECTION", "film.imagepipelines.0.2.value = 2.2"]
        cp = lc.Properties()
        cp.SetFromString("\n".join(film))
        r = R.Render(lc.RenderConfig(cp, sc), ww, hh).start()
        r.wait(timeout=secs + 120)
        return r
    pv = run(w // 4, h // 4, max(8, seconds // 20), 1.0)
    rgb, al = pv.rgb(), pv.alpha()
    lum = (rgb * [0.2126, 0.7152, 0.0722]).sum(axis=2)[al > 0.5]
    pv.stop()
    hi = float(np.percentile(lum, 99.5)) if lum.size else 1.0
    scale = c.get("exposure", 1.0) * 0.85 / max(hi, 1e-6)
    r = run(w, h, seconds, scale)
    img = r.image()
    r.stop()
    return img


def main():
    ap = argparse.ArgumentParser()
    for k in ("wqcad", "out"):
        ap.add_argument("--" + k, required=True)
    for k in ("slug", "step", "cad", "concept"):
        ap.add_argument("--" + k)
    ap.add_argument("--parts", help="单个零件模式：'文件=外观=x,y,z=rx,ry,rz;…'（mm、度；零件底面中心放到 x,y,z）")
    ap.add_argument("--t", type=float, default=0.0)
    ap.add_argument("--cam", default="{}")
    ap.add_argument("--w", type=int, default=1920)
    ap.add_argument("--h", type=int, default=1080)
    ap.add_argument("--seconds", type=int, default=240)
    a = ap.parse_args()
    sys.path.insert(0, str(Path(a.wqcad) / "mod" / "WenQuest"))
    from wenquest import render as R   # 问渠 CAD 的渲染模块

    if a.parts:   # 单个零件：不要关节、不要运动
        import Part
        doc = FreeCAD.newDocument("scene")
        items = []
        for k, spec in enumerate(a.parts.split(";")):
            path, look, at, rot = spec.split("=")
            s = Part.read(path)
            b = s.BoundBox
            s.translate(V(-b.Center.x, -b.Center.y, -b.ZMin))
            rx, ry, rz = (float(x) for x in rot.split(","))
            s.rotate(V(), V(1, 0, 0), rx)
            s.rotate(V(), V(0, 1, 0), ry)
            s.rotate(V(), V(0, 0, 1), rz)
            s.translate(V(*(float(x) for x in at.split(","))))
            o = doc.addObject("Part::Feature", f"p{k}")
            o.Shape = s
            key, col = LOOK_PART[look]
            R.set_appearance(o, key, col)
            items.append(R.Item(Path(path).stem, s, o))
        return finish(R, a, items, {})
    cad = json.loads(Path(a.cad).read_text(encoding="utf-8"))
    parts = cad["parts"] if "parts" in cad else cad["cad"]["parts"]
    joints = json.loads(Path(a.concept).read_text(encoding="utf-8"))["chosen"]["joints"]
    doc = FreeCAD.newDocument("r")
    Import.insert(a.step, "r")
    solids = [o.Shape for o in doc.Objects if hasattr(o, "Shape") and o.Shape.Solids and o.TypeId == "Part::Feature"]
    assert len(solids) == len(parts), (len(solids), len(parts))
    for p, sh in zip(parts, solids):
        rho = DENSITY.get(p.get("material", ""))
        if rho and p.get("mass_kg"):
            assert abs(sh.Volume - p["mass_kg"] / rho) <= 0.03 * p["mass_kg"] / rho, p["name"]
        p["_c"] = sh.BoundBox.Center
    vals = robot_motion.at(robot_motion.load(a.slug), a.t)
    pl = poses(parts, joints, vals, a.slug)
    doc = FreeCAD.newDocument("scene")   # 摆好姿态的零件放进一个新文档
    items = []
    for k, (p, sh) in enumerate(zip(parts, solids)):
        s = sh.copy()
        s.Placement = pl.get(p["_b"], FreeCAD.Placement()).multiply(s.Placement)
        o = doc.addObject("Part::Feature", f"p{k}")
        o.Shape = s
        key, col = LOOK.get(p.get("kind") or p.get("group"), ("aluminium", None))
        R.set_appearance(o, key, col)
        items.append(R.Item(p["name"], s, o))
    return finish(R, a, items, vals)


def finish(R, a, items, vals):
    bb = R.bbox(items)
    # 相机：围着整机，方位 az、仰角 el（度），距离 dist（倍整机对角线），看向 look（相对包围盒，0–1）
    c = json.loads(a.cam)
    D = bb.DiagonalLength
    look = V(bb.XMin + bb.XLength * c.get("lx", 0.5), bb.YMin + bb.YLength * c.get("ly", 0.5),
             bb.ZMin + bb.ZLength * c.get("lz", 0.45))
    if c.get("part"):   # 特写：看向（并对焦到）某个零件的中心
        hit = [it for it in items if c["part"] in it.label]
        assert hit, c["part"]
        look = hit[0].shape.BoundBox.Center
    az, el = math.radians(c.get("az", 35)), math.radians(c.get("el", 18))
    pos = look + V(math.cos(el) * math.sin(az), -math.cos(el) * math.cos(az), math.sin(el)) * (c.get("dist", 1.6) * D)
    d = (look - pos)
    d.normalize()
    up = V(0, 0, 1) - d * d.z
    up.normalize()
    fov = 2 * math.degrees(math.atan(18.0 / c.get("lens", 50)))   # 35 mm 画幅的短边视角
    cam = {"type": "perspective", "pos": pos, "dir": d, "up": up, "fov": fov}
    c["_look"] = look
    shot = render(R, items, bb, cam, a.w, a.h, a.seconds, c)
    import subprocess
    ppm = Path(a.out).with_suffix(".ppm")
    with open(ppm, "wb") as f:   # 问渠的 save() 走 Qt；没有界面时写 PPM，再由 ffmpeg 转 PNG
        f.write(b"P6 %d %d 255\n" % (a.w, a.h) + shot.tobytes())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(ppm), a.out], check=True)
    ppm.unlink()
    info = {"meshes": len(items)}
    print("saved", a.out, info, {k: round(v, 2) for k, v in vals.items()})


if __name__ == "__main__":
    main()
