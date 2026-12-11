"""第 16 课 新功能（第二版）：干涉检查——装配里两个 20 × 20 × 20 的块，第二个挪 (10, 0, 15)：重叠 10 × 20 × 5 = 1000 mm³，
红色画出重叠的那块；点一行，其他零件变透明。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2

V = App.Vector


def script(d):
    import AssemblyApp  # noqa: F401
    from wenquest import interference as IF
    yield d.skip(True)
    doc = App.newDocument(L("干涉", "Interference"))
    asm = doc.addObject("Assembly::AssemblyObject", "Assembly")
    a = doc.addObject("Part::Box", L("块A", "BlockA")); a.Length = a.Width = a.Height = 20
    b = doc.addObject("Part::Box", L("块B", "BlockB")); b.Length = b.Width = b.Height = 20
    b.Placement.Base = V(10, 0, 15)
    asm.addObject(a); asm.addObject(b)
    doc.recompute()
    b.ViewObject.ShapeColor = (0.55, 0.7, 0.9)
    v2.iso_fit()
    yield 1500
    Gui.ActiveDocument.ActiveView.fitAll()
    yield d.skip(False)
    yield d.say(L("装配里两个 20 × 20 × 20 的块，第二个挪了 (10, 0, 15)——穿进去了多少？", "Two 20 × 20 × 20 blocks in an assembly; the second is moved (10, 0, 15). How much do they overlap?"))
    yield 2800
    yield d.say(L("〔装配体 → 干涉检查〕：列出每一对干涉的零件和重叠体积，红色画出重叠的那块", "Assembly → Interference Detection: every interfering pair with its overlap volume, the overlap drawn in red"))
    yield from d.rb("WQ_Interference")
    yield from d.until(lambda: IF._LAST_PANEL is not None and IF._LAST_PANEL.table.rowCount() > 0, 8000)
    yield 1500
    pnl = IF._LAST_PANEL
    vol = float(pnl.table.item(0, 2).text().replace(",", "")) if pnl.table.rowCount() else None
    v2.check("overlap 1000", vol, 1000, 1e-3)
    yield d.say(L("干涉体积 1000 = 10 × 20 × 5", "Interference volume 1000 = 10 × 20 × 5"))
    rect = pnl.table.visualItemRect(pnl.table.item(0, 0))
    p = pnl.table.viewport().mapToGlobal(rect.center())
    yield d.move(p, 800)
    yield 400
    d.click(p)
    yield 1500
    yield d.say(L("点这一行：其他零件变透明，重叠的那块看得清清楚楚", "Click the row: everything else turns transparent and the overlap stands out"))
    yield 3500
    yield d.say(L("贴着（面重合）的默认不算；勾“贴合也算”才列出来", "Touching faces don't count unless you tick “Treat coincidence as interference”"))
    yield 3000
    b = d.find(QtWidgets.QPushButton, L("关闭", "Close")) or d.find(QtWidgets.QPushButton, L("确定", "OK"))
    if b is not None:
        p = d.center(b); yield d.move(p, 700); d.click(p)
    else:
        Gui.Control.closeDialog()
    yield 1200


def main():
    d = Director()
    d.run(script(d))


boot(main)
