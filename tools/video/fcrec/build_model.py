import os
import FreeCAD as App, Part, Mesh, glob, os, sys
D = os.environ["WQLS_TE"]  # 整机 STEP 目录（tools/wqls 出的 b_s3_down_TE）
OUT = os.environ.get("WQ_REC", ".") + "/model/WQ-LS.FCStd"
GROUPS = [("机壳", "Housing", ["bed", "head"]),
          ("主轴与挑线", "Upper shaft & take-up", ["shaft", "crank", "crank_pin", "crank_screws", "rod", "lever", "rocker", "cage_", "needle", "nb_", "link_screws", "pin_M", "stud_Q", "slide_", "rail_screws", "bush_mid", "bearing_front", "handwheel", "pulley_upper", "encoder", "thread_guide", "check_spring", "tension_", "clamp_screw"]),
          ("勾线与下轴", "Hook & lower shaft", ["hook", "lower_shaft", "gear_", "bearings_lower", "bushes_hook", "bobbin", "pulley_lower", "belt"]),
          ("送布与抬牙", "Feed & lift", ["feed_", "lift_", "regulator", "reg_slider", "reverse_button", "knee_"]),
          ("压脚", "Presser", ["presser_", "hand_lifter", "release_"]),
          ("剪线与拨线", "Trimmer & wiper", ["trim_", "knife", "moving_knife", "fixed_knife", "wiper"]),
          ("电机", "Motor", ["motor_", "rotor", "stator", "estep_"]),
          ("润滑", "Lubrication", ["oil_"])]
doc = App.newDocument("WQ_LS")
doc.Label = "WQ-LS 平缝机"
grp = {}
for zh, en, keys in GROUPS:
    g = doc.addObject("App::DocumentObjectGroup", "G_" + en.split()[0].replace("&", ""))
    g.Label = zh
    grp[zh] = (g, keys)
def group_of(n):
    for zh, (g, keys) in grp.items():
        if any(n == k or n.startswith(k) for k in keys):
            return g
    return grp["主轴与挑线"][0]
names = sorted(os.path.basename(p)[:-5] for p in glob.glob(D + "/*.step"))
# 现在的 tools/wqls/cad 出的机壳是 STEP：housing_lower / housing_upper 当底板（bed）和机头（head）；housing 是两件合在一起的、oil_pad_fill 是铸造用的填料，不进整机
REN = {"housing_lower": "bed", "housing_upper": "head"}
SKIP = {"housing", "oil_pad_fill"}
have_stl = all(os.path.exists(f"{D}/{n}.stl") for n in ("bed", "head"))
for n in names:
    if n in SKIP or (n in REN and have_stl):
        continue
    s = Part.read(f"{D}/{n}.step")
    o = doc.addObject("Part::Feature", REN.get(n, n)); o.Shape = s
    group_of(REN.get(n, n)).addObject(o)
for n in (("bed", "head") if have_stl else ()):
    mm = Mesh.Mesh(f"{D}/{n}.stl")
    mm.harmonizeNormals(); mm.removeDuplicatedPoints(); mm.removeDuplicatedFacets(); mm.fixDegenerations(1e-6); mm.removeNonManifolds(); mm.fixIndices()
    m = doc.addObject("Mesh::Feature", n); m.Mesh = mm
    grp["机壳"][0].addObject(m)
for zh, (g, _k) in list(grp.items()):       # 没有零件的组（剪线与拨线现在还没出 STEP）不留
    if not g.Group:
        doc.removeObject(g.Name)
        del grp[zh]
print("PARTS", sum(len(g.Group) for g, _k in grp.values()), "GROUPS", len(grp))
# 第二版录屏（问渠命令区）：八个部件组放进一个装配（Assembly），打开整机时命令区是装配体的页（第 1 课）
import AssemblyApp  # noqa: E402,F401
asm = doc.addObject("Assembly::AssemblyObject", "Assembly")
asm.Label = "WQ-LS"
for g, _keys in grp.values():
    asm.addObject(g)
doc.recompute()
doc.saveAs(OUT)
print("OBJS", len(doc.Objects), os.path.getsize(OUT) // 1024, "KB")
