"""第 17 课 新功能（第二版）：自动生成工程图——100 × 60 × 20 的板 + 两个 Φ10 通孔，一键出前、俯、左、轴测四个视图，
尺寸 100、60、20，孔标注“2× ⌀10 THRU”，标题栏名称来自自定义属性。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2

V = App.Vector


def script(d):
    from wenquest import custprops
    yield d.skip(True)
    doc = App.newDocument(L("自动出图", "AutoDrawing"))
    o = doc.addObject("Part::Feature", L("底板", "Plate"))
    s = Part.makeBox(100, 60, 20)
    for x in (25, 75):
        s = s.cut(Part.makeCylinder(5, 20, V(x, 30, 0)))
    o.Shape = s
    doc.recompute()
    custprops.set_text(o, Description=L("底板", "Base plate"), PartNumber="WQLS-17-001")
    doc.recompute()
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("一块 100 × 60 × 20 的板，两个 Φ10 通孔；自定义属性里填了名称“底板”", "A 100 × 60 × 20 plate with two Φ10 through holes; its custom properties say “Base plate”"))
    yield 2800
    yield d.say(L("选中零件，〔特征 → 自动生成工程图〕", "Select the part, Features → Auto-Generate Drawing"))
    yield from v2.tree_click(d, o.Label)
    log("active", Gui.Command.get("WQ_AutoDrawing").isActive(), [x.Name for x in Gui.Selection.getSelection()])
    yield from d.rb("WQ_AutoDrawing")
    yield 3000
    log("docs", [(x.Name, [o.TypeId for o in x.Objects if "TechDraw" in o.TypeId][:3]) for x in App.listDocuments().values()])
    yield from d.until(lambda: [p for p in doc.Objects if p.TypeId == "TechDraw::DrawPage"], 15000)
    yield 6000
    page = [p for p in doc.Objects if p.TypeId == "TechDraw::DrawPage"][0]
    grp = [v for v in page.Views if v.TypeId == "TechDraw::DrawProjGroup"]
    types = sorted(v.Type for v in grp[0].Views) if grp else []
    iso = [v for v in page.Views if v.Name.startswith("Isometric")]
    v2.check_eq("3 views + iso", (types, len(iso)), (["Front", "Left", "Top"], 1))
    dims = [x for x in doc.Objects if x.TypeId == "TechDraw::DrawViewDimension"]
    vals = sorted(round(float(x.getRawValue()), 6) for x in dims if x.Type in ("DistanceX", "DistanceY"))
    v2.check_eq("dims", vals, [20, 60, 100])
    hc = [x for x in dims if x.Type == "Diameter"]
    v2.check_eq("hole callout", bool(hc) and hc[0].FormatSpec.startswith("2× ⌀") and hc[0].FormatSpec.endswith(" THRU"), True)
    v2.check_eq("title", page.Template.EditableTexts.get("title"), L("底板", "Base plate"))
    try:
        Gui.SendMsgToActiveView("ViewFit")
    except Exception:
        pass
    yield d.say(L("四个视图、长宽高三个尺寸、孔标注“2× ⌀10 THRU”，标题栏的名称、图号也填好了", "Four views, the three overall dimensions, the callout “2× ⌀10 THRU”, and the title block filled in"))
    yield 4500
    yield d.say(L("出来以后照样能改——当个起点，比从空图纸开始快得多", "You can edit it as usual — a much faster start than an empty sheet"))
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
