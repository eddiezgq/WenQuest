"""第 28 课 保压、冷却、翘曲②：看结果。打开 prep_l28.py 算好的平板：〔模具冷却〕〔翘曲〕现场算，〔结果〕看体积收缩率、冻结层。字幕里的数都从结果里取。真操作。"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps

SRC = os.path.join(os.environ.get("WQ_REC", "/tmp"), "l28", "wqcad-l28c-plate.FCStd")


def pick_result(d, text):
    yield from d.rb("WQ_FillResults")
    yield from v2.wait_dialog(d)
    yield 600
    dlg = v2.modal()
    yield from steps.combo_pick(d, dlg.findChild(QtWidgets.QComboBox), text)
    yield from v2.press(d, dlg)
    yield 1500


def script(d):
    yield d.skip(True)
    src = App.openDocument(SRC)
    out = os.path.join(os.environ.get("WQ_REC", "/tmp"), "l28", L("平板保压结果", "PlatePacked") + ".FCStd")
    src.saveCopy(out)
    App.closeDocument(src.Name)
    doc = App.openDocument(out)
    f = [o for o in doc.Objects if getattr(o, "WQType", "") == "WQFill"][0]
    f.Label, f.Part.Label = L("填充分析", "Fill Analysis"), L("平板", "Plate")
    k = json.loads(f.PackSummary)
    log("pack", f.PackSummary)
    yield 800
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("同一块平板，已经算完", "The same plate, now solved"))
    yield 2500
    yield d.say(L("〔填充分析 → 结果〕，选“体积收缩率”", "Fill Analysis → Results, choose Volumetric shrinkage"))
    yield from v2.tree_click(d, f.Label)
    yield from pick_result(d, L("体积收缩率", "Volumetric shrinkage"))
    yield d.say(L("平均 %.3g %%，最小 %.3g %%，最大 %.3g %%。收缩各处不一样，零件就会翘" % (k["shrink_avg_pct"], k["shrink_min_pct"], k["shrink_max_pct"]),
                  "Average %.3g %%, from %.3g %% to %.3g %%. Uneven shrinkage is what makes a part warp" % (k["shrink_avg_pct"], k["shrink_min_pct"], k["shrink_max_pct"])))
    yield 5500
    yield d.say(L("再看“冻结层（保压结束）”", "Next, Frozen layer (end of packing)"))
    yield from pick_result(d, L("冻结层", "Frozen layer"))
    fz = k.get("frozen_pct_pack_end")
    yield d.say(L("蓝色是已经冻住的塑料。保压结束时，整个零件冻了 %.3g %%" % fz, "Blue is frozen plastic. At the end of packing %.3g %% of the part is frozen" % fz))
    yield 5500
    yield d.say(L("〔填充分析 → 翘曲〕：按各处的收缩率算变形", "Fill Analysis → Warpage: computes the deformation from the local shrinkage"))
    yield from d.rb("WQ_FillWarp")
    yield from d.until(lambda: v2.modal() is not None, 240000)
    w = json.loads(f.WarpSummary)
    log("warp", f.WarpSummary)
    yield d.say(L("结果摘要最后一行：线收缩 %.3g %%，翘曲最大 %.3g mm" % (-w["shrink_lin"] * 100, w["warp_max_mm"]),
                  "The last line of the summary: linear shrinkage %.3g %%, warpage up to %.3g mm" % (-w["shrink_lin"] * 100, w["warp_max_mm"])))
    yield from v2.msg_ok(d, 6500)
    yield 1500
    yield d.say(L("红的地方变形最大。两半模温度越接近，这个数越小", "Red marks the largest deformation. The closer the two mold halves are in temperature, the smaller it gets"))
    yield 6000
    yield d.say(L("〔填充分析 → 模具冷却〕：按水路算两半模的型腔面温度", "Fill Analysis → Mold Cooling: computes the cavity-wall temperature of both halves from the channels"))
    yield from d.rb("WQ_FillCool")
    yield from d.until(lambda: v2.modal() is not None, 240000)
    c = json.loads(f.CoolSummary)
    log("cool", f.CoolSummary)
    h = c["T_cavity_halves_C"]
    yield d.say(L("两边都通 30 °C 的水，下半模 %.3g °C、上半模 %.3g °C，几乎一样，并写回模温" % (h["A"], h["B"]),
                  "With 30 °C water on both sides the halves come out at %.3g °C and %.3g °C, nearly equal, and are written back as mold temperatures" % (h["A"], h["B"])))
    yield from v2.msg_ok(d, 6500)
    yield 1500
    yield d.say(L("用新模温再点一次“计算”，就能看两边一样热时翘多少", "Run again with these temperatures to see the warpage when both halves are equally warm"))
    yield 5000


def main():
    d = Director()
    d.run(script(d))


boot(main)
