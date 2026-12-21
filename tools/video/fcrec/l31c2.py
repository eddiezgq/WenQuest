"""第 31 课 ③ 第二段（第 199 轮，问渠 CAM）：质量批准以后，人在机床上把 T0202 的 X 磨耗改 −0.032，
改完在〔已批准刀补…〕里选这一条、填改完写下的加工记录号（演示 WQ-L1-004）→ 回报。真操作。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App
import FreeCADGui as Gui
from director import Director, L, QtWidgets, boot, log

import l31c as C3
import l31common as K
import v2

REC_ID = "WQ-L1-004"


def script(d):
    yield d.skip(True)
    K.cam_workbench()
    K.server()
    doc = C3.open_shaft()
    yield 1500
    j = K.job(doc)
    yield from K.open_panel(d, j.Label)
    jp = K.panel()
    yield d.skip(False)
    yield d.say(L("回到问渠 CAM：机床上改完了，〔已批准刀补…〕", "Back in WenQuest CAM: the machine has been updated — Approved offsets…"))
    yield from K.click(d, jp.applied)
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QInputDialog), 8000)
    yield d.say(L("列出这台机床批准了、还没上机床的刀补：就是刚才那条", "It lists the approved offsets for this machine not yet applied: the one just approved"))
    yield 3500
    yield from v2.press(d, v2.modal())
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QInputDialog), 8000)
    dlg = v2.modal()
    yield d.say(L("填改完写下的加工记录号（演示 %s）" % REC_ID, "Enter the machining record written after the change (demo %s)" % REC_ID))
    yield from v2.type_into(d, dlg.findChild(QtWidgets.QLineEdit), REC_ID)
    yield 600
    yield from v2.press(d, dlg)
    yield 1500
    log("status", jp.status.text())
    yield d.say(L("回报了：质量那边这条刀补记成“已上机床”，连着加工记录。下一件再量，偏差应该回到中间",
                  "Reported: quality records this offset as applied, linked to the machining record. Measure the next part — it should be back in the middle"))
    yield 6000


def main():
    d = Director()
    d.run(script(d))


if __name__ == "__main__":
    boot(main)
