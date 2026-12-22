"""第 28 课 保压、冷却、翘曲①：设置。平板 30 × 15 × 3（PP 玻纤滑石），浇口和充填已设好：〔保压冷却〕2 s / 80 % / 10 s，〔水路〕每半模 1 根，
〔计算〕点“是”开始划网格，看到进度就停——整套算完要一两个小时，结果在下一段（l28d 打开 prep_l28.py 算好的文件）。真操作。"""
import os, sys
os.environ.setdefault("WQ_OPENFOAM_BASHRC", "/opt/openfoam8/etc/bashrc")
os.environ.setdefault("WQ_OPENFOAM_VERSION", "8")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def number(d, val, hold=1100):
    yield from v2.wait_dialog(d)
    yield 500
    yield from v2.fill(d, [val])
    yield hold
    yield from v2.press(d)
    yield 300


def script(d):
    from wenquest import moldflowgui as G, moldflow as MF
    V = App.Vector
    yield d.skip(True)
    doc = App.newDocument(L("保压冷却", "PackCool"))
    p = doc.addObject("Part::Feature", "Plate"); p.Label = L("平板", "Plate")
    p.Shape = Part.makeBox(30, 15, 3)
    f = G.make_fill(doc, p)
    f.Material = "pp_isoglass_h3v6009d"
    m = MF.materials()[f.Material]
    f.MeltTemperature, f.MoldTemperature, f.MoldTemperatureB = float(m["T_melt_C"]), 30.0, 70.0
    f.EjectTemperature = float(m.get("T_eject_C") or 121)
    f.Mode, f.FillTime = "time", 1.0
    G.add_point(f, "gate", V(0, 7.5, 1.5), V(-1, 0, 0))
    doc.recompute()
    log("solver", MF.available())
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("平板 30 × 15 × 3，浇口在左端，1 秒充满。两半模故意给不同温度：下半模 30 °C，上半模 70 °C",
                  "A 30 × 15 × 3 plate, gate at the left end, filled in 1 s. The mold halves are deliberately different: 30 °C below, 70 °C above"))
    yield 4500
    yield d.say(L("〔填充分析 → 保压冷却〕：保压时间 2 秒", "Fill Analysis → Pack / Cool: packing time 2 s"))
    yield from v2.tree_click(d, f.Label)
    yield from d.rb("WQ_FillPack")
    yield from number(d, 2)
    yield d.say(L("保压压力填 0：用切换时浇口压力的 80 %", "Packing pressure 0: use 80 % of the switch-over pressure"))
    yield from number(d, 0, 1800)
    yield d.say(L("保压后再冷却 10 秒", "Then 10 s of cooling"))
    yield from number(d, 10)
    yield d.say(L("顶出温度用材料自带的值", "Keep the material's own ejection temperature"))
    yield from number(d, None, 1500)
    yield d.say(L("模具柔度填 0：模具当作完全刚性", "Mold compliance 0: treat the mold as rigid"))
    yield from number(d, 0, 1800)
    v2.check("pack", f.PackTime, 2, 1e-9)
    v2.check("cooltime", f.CoolTime, 10, 1e-9)
    v2.check("eject", f.EjectTemperature, float(m.get("T_eject_C") or 121), 1e-6)
    yield 600
    yield d.say(L("〔填充分析 → 水路〕：孔径 8，每根 5 L/min，水温 30 °C，每半模 1 根",
                  "Fill Analysis → Cooling Channels: diameter 8, 5 L/min each, water at 30 °C, one per mold half"))
    yield from d.rb("WQ_FillChannels")
    for v in (8, 5, 30, 1):
        yield from number(d, v, 700)
    yield from v2.msg_ok(d, 2200)
    v2.check("channels", len(f.ChannelPoints), 2, 1e-9)
    yield 500
    yield d.say(L("〔填充分析 → 计算〕：先报格子数和充填的预计时间，点“是”开始",
                  "Fill Analysis → Run: it shows the cell count and the estimated filling time; click Yes to start"))
    yield from d.rb("WQ_FillRun")
    yield from v2.msg_ok(d, 3500)
    yield 1500
    yield d.say(L("后台划网格、算充填，再接着算保压和冷却。这一例在 2 核的电脑上整套要两个多小时，算的时候可以继续干别的",
                  "Meshing and filling run in the background, then packing and cooling follow. This example took over two hours on a 2-core machine; you can keep working meanwhile"))
    yield 6500
    log("status", f.Status, G.RUNS)
    v2.check_eq("running", f.Name in G.RUNS, True)
    yield d.skip(True)
    G.stop(f)
    yield 500


def main():
    d = Director()
    d.run(script(d))


boot(main)
