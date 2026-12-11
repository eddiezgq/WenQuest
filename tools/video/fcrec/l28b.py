"""第 28 课 模具（第二版）②：型芯型腔——60 × 40 × 20 的塑件，〔模具 → 切削分割〕开模 +Z、四周留 20：模块 100 × 80 × 60；
型芯 100 × 80 × 20 = 160000，型腔 100 × 80 × 40 − 48000 = 272000，加塑件正好 480000；〔模具 → 模具清单〕。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui, Part
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2


def script(d):
    yield d.skip(True)
    doc = App.newDocument(L("型芯型腔", "CoreCavity"))
    p = doc.addObject("Part::Feature", L("塑件", "Molding"))
    p.Shape = Part.makeBox(60, 40, 20)
    doc.recompute()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("塑件 60 × 40 × 20，没有孔，不用补关闭曲面", "A 60 × 40 × 20 molding with no holes, so no shut-off surfaces are needed"))
    yield 3000
    yield d.say(L("选中它，〔模具 → 切削分割〕：开模方向 +Z", "Select it, Mold → Tooling Split: pull direction +Z"))
    yield from v2.tree_click(d, p.Label)
    yield from d.rb("WQ_CoreCavity")
    yield from v2.wait_dialog(d)
    yield 1500
    yield from v2.press(d)
    yield 800
    yield d.say(L("模块在塑件四周各留 20", "The block extends 20 beyond the part on every side"))
    yield from v2.wait_dialog(d)
    yield 600
    yield from v2.fill(d, [20])
    yield from v2.press(d)
    yield 2500
    m = [o for o in doc.Objects if getattr(o, "WQType", "") == "WQMold"][0]
    v2.check("core", m.CoreShape.Volume, 100 * 80 * 20, 1e-6)
    v2.check("cavity", m.CavityShape.Volume, 100 * 80 * 40 - 48000, 1e-6)
    v2.check("sum", m.CoreShape.Volume + m.CavityShape.Volume + 48000, 480000, 1e-6)
    v2.iso_fit()
    yield d.say(L("模块 100 × 80 × 60。分型面平的、落在塑件底面：型芯 100 × 80 × 20 = %.0f" % m.CoreShape.Volume,
                  "Block 100 × 80 × 60. The flat parting plane is at the part's bottom: core 100 × 80 × 20 = %.0f" % m.CoreShape.Volume))
    yield 4000
    yield d.say(L("型腔 100 × 80 × 40 − 塑件 48000 = %.0f；三者加起来正好是整个模块 480000" % m.CavityShape.Volume,
                  "Cavity 100 × 80 × 40 − part 48000 = %.0f; the three add up to the whole block, 480000" % m.CavityShape.Volume))
    yield 4000
    yield d.say(L("〔模具 → 模具清单〕：型芯、型腔的外形和体积（也能导出 CSV）", "Mold → Mold List: size and volume of core and cavity (also exports CSV)"))
    Gui.Selection.clearSelection()
    yield from d.rb("WQ_MoldList")
    yield from v2.msg_ok(d, 4000)
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QFileDialog), 6000)
    if v2.modal() is not None:
        yield from v2.press(d, v2.modal(), "cancel")
    yield 800

    v2.save_answer(doc, 'wqcad-l28-mold')

def main():
    d = Director()
    d.run(script(d))


boot(main)
