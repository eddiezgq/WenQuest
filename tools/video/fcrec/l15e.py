"""第 15 课（第三版）：企业零件库——标准件库里选“企业零件库”，插入演示带盖杯、演示模具（虚构的演示件）。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, L, Qt, QtCore, QtWidgets
import steps, v2, v3


def insert(d, size, n):
    yield from d.rb("WQ_StandardParts")
    yield from d.until(lambda: v2.modal() is not None)
    dlg = v2.modal()
    yield 600
    cb = lambda i: [c for c in dlg.findChildren(QtWidgets.QComboBox)][i]
    if n == 1:
        yield d.say(L("类型选“企业零件库”", "Set Type to Enterprise library"))
    yield from steps.combo_pick(d, cb(0), L("企业零件库", "Enterprise library"))
    log("combos", [[c.itemText(k) for k in range(min(8, c.count()))] for c in dlg.findChildren(QtWidgets.QComboBox)])
    yield 800
    if size:
        log("sizes", size)
        yield from steps.combo_pick(d, cb(2), size)
    yield 1200
    yield from v2.press(d, dlg, "ok")


def new_asm(name):
    """镜头外：新文件，里面一个装配体"""
    doc = App.newDocument(name)
    Gui.runCommand("Assembly_CreateAssembly")
    return doc


def script(d):
    yield d.skip(True)
    doc = new_asm(L("演示装配", "DemoAssembly"))
    yield 2000
    yield d.skip(False)
    yield d.say(L("自己公司的零件，也能像标准件一样插进来。这里用的是虚构的演示件", "Your own parts can be inserted just like standard parts. The parts shown here are fictional"))
    yield 3500
    yield d.say(L("在装配体里，点装配体页上的“标准件库”", "In an assembly, click Standard Parts on the Assembly tab"))
    yield from insert(d, L("演示杯带盖", "Demo cup with lid"), 1)
    yield d.skip(True)
    solids = lambda: sum(len(o.Shape.Solids) for o in App.ActiveDocument.Objects if o.isDerivedFrom("Part::Feature") and not o.Shape.isNull())
    yield from d.until(lambda: solids() >= 2, 60000)
    yield 1500
    yield d.skip(False)
    v2.check_eq("cup parts", solids(), 2)
    v2.iso_fit()
    yield 800
    yield d.say(L("杯子和盖子按配好的位置一起进来。插入以前，软件查过两件是不是实体、有没有干涉", "The cup and its lid come in together, in place. Before inserting, the software checked that both are solid and do not clash"))
    yield 1500
    yield from v3.turn(50)
    yield 2500
    yield d.say(L("换一个文件，再插一副演示模具", "In another file, insert a demo mold"))
    yield d.skip(True)
    doc = new_asm(L("演示模具装配", "DemoMold"))
    yield 2000
    yield d.skip(False)
    had = solids()
    yield from insert(d, L("演示模具", "Demo mold"), 2)
    yield d.skip(True)
    yield from d.until(lambda: solids() > had, 60000)
    yield 1500
    yield d.skip(False)
    log("solids", had, solids(), [(o.Name, o.Label) for o in doc.Objects])
    v2.check_eq("mold parts", solids() > had, True)
    v2.iso_fit()
    yield 2000
    yield from v3.turn(-40)
    yield d.say(L("做法很简单：一个系列一个文件夹，放上三维文件和一张清单。文件只在你的电脑上，不上传", "It is simple: one folder per family, holding the 3D files and a list. The files stay on your computer"))
    yield 5000
    yield d.say(L("清单怎么写，见这一课下面的例子", "The list format is shown below in this lesson"))
    yield 2000


def main():
    d = Director()
    d.run(script(d))


boot(main)
