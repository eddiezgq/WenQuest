"""第 25 课 PDM（第二版）②：审批——〔PDM → 提交审核〕；设计者自己点〔PDM → 批准〕被拒（不许批自己的）；
换审核人乙，〔PDM → 批准〕写“同意”：状态“已批准”，修订版 A。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2, steps
from l25common import vault_with_part


def comment(d, text):
    yield from v2.wait_dialog(d)
    yield 600
    dlg = v2.modal()
    ed = dlg.findChild(QtWidgets.QLineEdit)
    if text:
        yield from steps.type_into(d, ed, text)
    yield from v2.press(d, dlg)
    yield 1500


def script(d):
    from wenquest import pdm, pdmgui
    yield d.skip(True)
    v, doc, o, rel = vault_with_part(added=True)
    pdmgui.show_panel()
    yield 500
    v2.iso_fit()
    yield 1200
    yield d.skip(False)
    yield d.say(L("针杆在库里，编辑中。改好了交给别人审：〔PDM → 提交审核〕",
                  "The needle bar is in the vault, In work. When it's ready, hand it over: PDM → Submit for Review"))
    yield from d.rb("WQ_PdmSubmit")
    yield from comment(d, "")
    v2.check_eq("review", v.record(rel)["state"], "review")
    yield d.say(L("设计者甲自己点〔PDM → 批准〕：被拒，不许批自己的", "Alice, the designer, presses PDM → Approve herself: refused, you can't approve your own work"))
    yield from d.rb("WQ_PdmApprove")
    yield from comment(d, "")                    # 先问意见
    yield from v2.msg_ok(d, 3000)                # 再报：不许批自己的
    v2.check_eq("refused", ("自己" in d._msg) or ("own" in d._msg), True)
    v2.check_eq("still review", v.record(rel)["state"], "review")
    yield d.say(L("换审核人乙登录，〔PDM → 批准〕，意见写“同意”", "Now Bob, the reviewer, presses PDM → Approve and comments “OK”"))
    os.environ[pdm.USER_ENV] = L("乙", "Bob")
    yield 1500
    yield from d.rb("WQ_PdmApprove")
    yield from comment(d, L("同意", "OK"))
    rec = v.record(rel)
    log("rec", rec["state"], rec["revision"], rec["card"].get("approver"))
    v2.check_eq("released", (rec["state"], rec["revision"], rec["card"]["approver"]), ("released", "A", L("乙", "Bob")))
    pdmgui.refresh_panel()
    yield d.say(L("已批准，修订版 A；批准人、日期写进数据卡，工程图标题栏跟着填",
                  "Released, revision A; approver and date go into the data card and the drawing title block"))
    yield 4000
    yield d.say(L("再要改：〔PDM → 变更〕回到编辑中，改完再审，就是修订版 B", "To change it again: PDM → Change goes back to In work; after review it becomes revision B"))
    yield 3500


def main():
    d = Director()
    d.run(script(d))


boot(main)
