"""第 23 课 焊件（第二版）②：切割清单——斜接框（RHS60x40x4），没设材料时重量“未知”；设 S235JR（7.8 g/cm³）后
〔焊件 → 切割清单〕：1060、45°/45°、2 根，单重 736 × 1000 × 7.8e-6 = 5.741 kg；660、2 根；〔焊件 → 切割清单表〕放进工程图。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps

V = App.Vector
RHS = "RHS60x40x4"


def _material(name):
    import Materials
    mm = Materials.MaterialManager()
    for uuid, m in mm.Materials.items():
        if m.Name == name:
            return mm.getMaterial(uuid)


def script(d):
    from wenquest import weldment, profiles
    yield d.skip(True)
    doc = App.newDocument(L("切割清单", "CutListDemo"))
    sk = doc.addObject("Sketcher::SketchObject", L("框中心线", "FrameSketch"))
    pts = [V(0, 0, 0), V(1000, 0, 0), V(1000, 600, 0), V(0, 600, 0)]
    for i in range(4):
        sk.addGeometry(Part.LineSegment(pts[i], pts[(i + 1) % 4]))
    doc.recompute()
    m = weldment.structural_member(doc, [(sk, [])], profiles.find(RHS), "Miter")
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("上一段的斜接框：四根 RHS60x40x4", "The mitred frame from the last clip: four RHS60x40x4 members"))
    yield 2600
    yield d.say(L("〔焊件 → 切割清单〕：同样长度、同样切角的杆归成一组", "Weldments → Cut List: members of the same length and end cuts are grouped"))
    yield from d.rb("WQ_CutList")
    yield 2000
    cl = [o for o in doc.Objects if getattr(o, "WQType", "") == "WQCutList"][0]
    rows = weldment.cut_list_rows(cl.Table)
    log("rows", rows)
    v2.check_eq("rows", [rows[1][1:6], rows[2][1:6]], [[RHS, "1060.00", "45°", "45°", "2"], [RHS, "660.00", "45°", "45°", "2"]])
    v2.check_eq("no material", rows[1][6] in ("未知", "unknown"), True)
    yield d.say(L("两组：1060 两根、660 两根，两端都是 45°；还没设材料，重量写“未知”，不当 0",
                  "Two groups: 2 × 1060 and 2 × 660, 45° at both ends; no material yet, so weight says unknown, not 0"))
    yield 4000
    yield d.say(L("给框设材料 S235JR（密度 7.8 g/cm³）", "Give the frame material S235JR (density 7.8 g/cm³)"))
    yield from v2.tree_click(d, m.Label)
    log("prop fallback material: set by script (no ribbon material dialog recorded)")
    m.ShapeMaterial = _material("Steel-S235JR")
    doc.recompute()
    yield 1500
    rows = weldment.cut_list_rows(cl.Table)
    log("rows2", rows)
    unit = 736 * 1000 * 7.8e-6
    v2.check("unit kg", float(rows[1][6]), round(unit, 3), 1e-9)
    v2.check("hand", unit, 5.741, 5e-4)
    yield d.say(L("清单自己更新：长边一根 736 × 1000 × 7.8 × 10⁻⁶ = %s kg（斜接杆体积按中心线长算）" % rows[1][6],
                  "The list updates itself: one long member 736 × 1000 × 7.8 × 10⁻⁶ = %s kg (a mitred member's volume uses its centreline length)" % rows[1][6]))
    yield 4500
    yield d.say(L("清单是一张电子表格；点下面的标签回到三维视图，〔焊件 → 切割清单表〕把它放进工程图",
                  "The list is a spreadsheet; click the tab below to return to the 3D view, then Weldments → Cut List Table puts it on a drawing"))
    yield from v2.mdi_tab_3d(d)
    log("cutlistdrawing active", Gui.Command.get("WQ_CutListDrawing").isActive(), len(weldment.leaves(doc)))
    yield from d.rb("WQ_CutListDrawing")
    yield 3500
    v = [o for o in doc.Objects if o.TypeId == "TechDraw::DrawViewSpreadsheet"]
    v2.check_eq("table view", len(v), 1)
    yield d.say(L("改草图尺寸，杆、清单、表都跟着重算", "Change the sketch and the members, the list and the table all follow"))
    yield 3000

    v2.save_answer(doc, 'wqcad-l23-frame')

def main():
    d = Director()
    d.run(script(d))


boot(main)
