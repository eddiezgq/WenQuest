"""第 25 课 PDM（第二版）①：添加、检出、检入——练习库里一个针杆零件：〔PDM → 添加文件〕第 1 版“编辑中”；
〔PDM → 检出〕，长度 120 → 122，〔PDM → 检入〕写“加长 2 mm”：第 2 版，锁放开。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps
from l25common import vault_with_part


def script(d):
    from wenquest import pdmgui
    yield d.skip(True)
    v, doc, o, rel = vault_with_part()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("库已经建好（〔PDM → 新建库〕选一个空文件夹），针杆零件存在库文件夹里",
                  "The vault is ready (PDM → New Vault, pick an empty folder); the needle bar part is saved inside it"))
    yield 3500
    yield d.say(L("〔PDM → 添加文件〕：针杆进库，第 1 版，状态“编辑中”", "PDM → Add Files: the part enters the vault as version 1, state In work"))
    yield from d.rb("WQ_PdmAdd")
    yield 1500
    rec = v.record(rel)
    v2.check_eq("added", (len(rec["versions"]), rec["state"]), (1, "wip"))
    yield from d.rb("WQ_PdmPanel")
    yield 1500
    yield d.say(L("要改先〔PDM → 检出〕：文件锁在你名下，别人不能同时改", "To change it, PDM → Check Out first: the file is locked to you"))
    yield from d.rb("WQ_PdmCheckOut")
    yield 1500
    v2.check_eq("mine", v.is_mine(rel), True)
    yield d.say(L("长度 120 改成 122", "Change the length from 120 to 122"))
    yield from v2.tree_click(d, o.Label)
    g = v2.prop_group("Height")
    yield from v2.prop_set(d, "122 mm", g, "Height")
    yield 800
    if abs(o.Height.Value - 122) > 1e-9:
        log("prop fallback Height", o.Height)
        o.Height = 122
        doc.recompute()
    yield d.say(L("〔PDM → 检入〕，写这次改了什么：“加长 2 mm”", "PDM → Check In, and say what changed: “2 mm longer”"))
    yield from d.rb("WQ_PdmCheckIn")
    yield from v2.wait_dialog(d)
    yield 600
    dlg = v2.modal()
    ed = dlg.findChild(QtWidgets.QLineEdit)
    yield from steps.type_into(d, ed, L("加长 2 mm", "2 mm longer"))
    yield from v2.press(d, dlg)
    yield 2000
    rec = v.record(rel)
    log("rec", rec["versions"][-1])
    v2.check_eq("checked in", (len(rec["versions"]), v.lock_owner(rec)), (2, None))
    pdmgui.refresh_panel()
    yield d.say(L("第 2 版，锁放开了。每一版都留着，〔PDM → 历史记录〕里能取回、回退",
                  "Version 2, and the lock is released. Every version is kept; PDM → History can get or roll back any of them"))
    yield 4000


def main():
    d = Director()
    d.run(script(d))


boot(main)
