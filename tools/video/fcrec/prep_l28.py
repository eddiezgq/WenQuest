"""第 28 课 保压、冷却、翘曲（第 203 轮）：录屏前真算一遍，算例和模型存 $WQ_REC/l28。
PP + 玻纤 + 滑石平板 30 × 15 × 3，一端中间进浇；充填 1 s、保压 2 s、冷却 10 s；每半模 1 根水路；先算模具冷却（只看结果），再按下半模 30 °C、上半模 70 °C 算充填—保压—冷却，再算翘曲。
    WQ_OPENFOAM_BASHRC=/opt/openfoam8/etc/bashrc WQ_OPENFOAM_VERSION=8 PYTHONPATH=<FreeCAD>/lib python prep_l28.py"""
import json, os, sys, time
import FreeCAD as App
sys.path.insert(0, os.path.join(os.environ["WQCAD_MOD"], "WenQuest"))
import Part
from wenquest import moldflowgui as G, moldflow as MF

V = App.Vector
OUT = os.path.join(os.environ["WQ_REC"], "l28")


def main():
    doc = App.newDocument("Plate")
    p = doc.addObject("Part::Feature", "Plate"); p.Label = "平板"
    p.Shape = Part.makeBox(30, 15, 3)
    doc.recompute()
    doc.saveAs(os.path.join(OUT, "wqcad-l28c-plate.FCStd"))
    print("solver", MF.available(), MF.solver_tag(), flush=True)
    f = G.make_fill(doc, p)
    f.Material = "pp_isoglass_h3v6009d"
    m = MF.materials()[f.Material]
    f.MeltTemperature, f.MoldTemperature = float(m["T_melt_C"]), float(m["T_mold_C"])
    f.EjectTemperature = float(m.get("T_eject_C") or 121)
    f.Mode, f.FillTime = "time", 1.0
    G.add_point(f, "gate", V(0, 7.5, 1.5), V(-1, 0, 0))
    f.PackTime, f.CoolTime = 2.0, 10.0
    G.auto_channels(f, per_half=1)
    c = G.run_cooling(f)
    print("cool", {k: c[k] for k in c if not isinstance(c[k], (list,))}, f.MoldTemperature, f.MoldTemperatureB, flush=True)
    f.MoldTemperature, f.MoldTemperatureB = 30.0, 70.0      # 课文讲“两半模温差”：下半模 30、上半模 70
    doc.save()
    cell = MF.cell_size(G.min_wall(p.Shape), f.MeshLevel)
    print("estimate", MF.estimate(p.Shape.Volume, cell), cell, flush=True)
    t0 = time.time()
    G.start(f)
    G.wait(f, 9000)
    print("solved in", round((time.time() - t0) / 60, 1), "min", f.Status, flush=True)
    doc.save()
    w = G.run_warp(f)
    doc.save()
    print(G.summary_text(f), flush=True)
    json.dump({"fill": json.loads(f.Summary), "pack": json.loads(f.PackSummary), "cool": json.loads(f.CoolSummary), "warp": json.loads(f.WarpSummary),
               "minutes": (time.time() - t0) / 60}, open(os.path.join(OUT, "result.json"), "w"), ensure_ascii=False, indent=1)
    print("ALLDONE", flush=True)


main()
