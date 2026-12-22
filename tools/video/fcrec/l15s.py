"""第 15 课 标准件库里的国标件（第 203 轮）：〔装配体 → 标准件库〕插 GB/T 5782 M8 螺栓和 GB/T 276 轴承 6204，量尺寸。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps

V = App.Vector


def choose(d, sp, want_cat, want_std, want_size, want_len=None):
    yield from d.rb("WQ_StandardParts")
    yield from v2.wait_dialog(d)
    yield 800
    dlg = sp.ask_part.dialog
    cat, std, size, length = dlg.findChildren(QtWidgets.QComboBox)[:4]
    cats = [cat.itemText(i) for i in range(cat.count())]
    log("cats", cats)
    log("std by cat", [[str(x)[:60] for x in sp.standards(cat.itemData(i))][:3] for i in range(cat.count())])
    i = next(i for i in range(cat.count()) if any(want_std in str(x) for x in sp.standards(cat.itemData(i))))
    yield from steps.combo_pick(d, cat, i)
    stds = [std.itemText(i) for i in range(std.count())]
    log("stds", stds)
    yield from steps.combo_pick(d, std, next(i for i, n in enumerate(stds) if want_std in n))
    yield from steps.combo_pick(d, size, size.findText(want_size))
    if want_len:
        yield from steps.combo_pick(d, length, length.findText(want_len))
    yield 1200
    yield from v2.press(d, dlg)
    yield 2500


def script(d):
    import AssemblyApp  # noqa: F401
    from wenquest import stdparts as sp
    yield d.skip(True)
    doc = App.newDocument(L("国标件", "GBParts"))
    asm = doc.addObject("Assembly::AssemblyObject", "Assembly")
    doc.recompute()
    Gui.ActiveDocument.ActiveView.setActiveObject("assembly", asm)
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("〔装配体 → 标准件库〕：类型 → 标准 → 规格 → 长度，一级一级选。国标排在最前面",
                  "Assembly → Standard Parts: type, standard, size, length. GB standards come first"))
    yield 1500
    yield from choose(d, sp, None, "5782", "M8", "40")
    bolts = [o for o in asm.Group if "5782" in getattr(o, "WQStandardPart", "")]
    v2.check_eq("bolt", len(bolts), 1)
    yield 900
    log("bolt", bolts[0].WQStandardPart, sp.table_row("GB5782", "M8"))
    v2.iso_fit()
    yield 700
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.say(L("GB/T 5782 六角头螺栓，M8，长 40", "A GB/T 5782 hex bolt, M8, 40 long"))
    yield 3500
    yield d.say(L("再插一个轴承：深沟球轴承，GB/T 276，型号 6204", "Now a bearing: deep-groove ball bearing, GB/T 276, size 6204"))
    yield from choose(d, sp, None, "GB/T 276", "6204")
    br = [o for o in asm.Group if o not in bolts and hasattr(o, "Shape") and o.Shape.Volume > 0][-1]
    br.Placement = App.Placement(V(0, 60, 0), App.Rotation())
    doc.recompute()
    r = sp.table_row(sp.BEARING, "6204")
    bb = br.Shape.optimalBoundingBox(False, False)
    dims = sorted([round(bb.XLength, 3), round(bb.YLength, 3), round(bb.ZLength, 3)])
    log("bearing", r, dims)
    v2.check_eq("6204 D, B", dims, [14.0, 47.0, 47.0])
    v2.iso_fit()
    yield d.say(L("6204：内径 20、外径 47、宽 14，和国标表一致。里面的钢球只是示意，不能拿来算寿命",
                  "6204: bore 20, outside diameter 47, width 14, as in the standard. The balls inside are only illustrative; do not use them for life calculations"))
    yield 5500


def main():
    d = Director()
    d.run(script(d))


boot(main)
