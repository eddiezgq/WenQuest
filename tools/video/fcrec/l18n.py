"""第 18 课 新功能（第二版）：孔表——板上 Φ10 在 (20, 15)、(80, 15)、(50, 45)，Φ6 在 (50, 15)；出工程图，选俯视图，
〔注解 → 表格 → 孔表〕：A1–A3、B1，坐标、直径都对。真操作。"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2

V = App.Vector


def script(d):
    from wenquest import drawing, newdoc
    yield d.skip(True)
    doc = App.newDocument(L("孔表", "HoleTable"))
    o = doc.addObject("Part::Feature", L("安装板", "MountPlate"))
    s = Part.makeBox(100, 60, 20)
    for x, y, r in ((20, 15, 5), (80, 15, 5), (50, 45, 5), (50, 15, 3)):
        s = s.cut(Part.makeCylinder(r, 20, V(x, y, 0)))
    o.Shape = s
    doc.recompute()
    _d, page = newdoc.new_drawing(doc=doc)
    yield 600
    grp = drawing.standard_3_view(page, [o])
    yield 6000
    yield d.skip(False)
    top = [v for v in grp.Views if v.Type == "Top"][0]
    yield d.say(L("一块安装板的工程图：俯视图上三个 Φ10、一个 Φ6 的孔", "A drawing of a mounting plate: three Φ10 holes and one Φ6 in the top view"))
    yield 2800
    yield d.say(L("在设计树里选俯视图，〔注解 → 表格 → 孔表〕", "Select the top view in the tree, Annotation → Tables → Hole Table"))
    yield from v2.tree_click(d, top.Label)
    yield from d.rb("WQ_HoleTable")
    yield 3000
    sym = [v for v in page.Views if "WQHoleTable" in v.PropertiesList]
    rows = [tuple(r) for r in json.loads(sym[0].WQHoleTable)["rows"]] if sym else []
    v2.check_eq("rows", rows, [("A1", 20, 15, 10), ("A2", 80, 15, 10), ("A3", 50, 45, 10), ("B1", 50, 15, 6)])
    yield d.say(L("每个孔的编号、X、Y、直径（原点左下角），同一直径一组：A1–A3 是 Φ10，B1 是 Φ6", "Each hole's tag, X, Y and size (origin lower left), grouped by size: A1–A3 are Φ10, B1 is Φ6"))
    yield 4500
    yield d.say(L("孔标注、坐标标注都在〔注解〕页；表格下拉里还有修订表、切割清单表", "Hole callouts and ordinate dimensions are on the Annotation tab; the Tables drop-down also has revision and cut-list tables"))
    yield 3000


def main():
    d = Director()
    d.run(script(d))


boot(main)
