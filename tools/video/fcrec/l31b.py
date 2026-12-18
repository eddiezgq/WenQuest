"""第 31 课 ②（第一段，问渠 CAM）：机床用雷尼绍打印宏 O9730 打出来的测头结果（演示文件，三件，1 号特性 Ø20）→
作业面板〔读入测头结果…〕选文件、填批号 → 确认框：每件一行“件号 n · 1=实测值”→ 发给质量确认。真操作。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import FreeCAD as App, FreeCADGui as Gui
from director import Director, boot, log, Qt, QtWidgets, QtCore, L
import v2
import l31common as K

LOT = "L-1218"


def script(d):
    yield d.skip(True)
    K.cam_workbench()
    K.server()
    doc = K.open_doc()
    yield 1500
    K.view(doc)
    yield 800
    j = K.job(doc)
    yield d.skip(False)
    yield d.say(L("新程序上机：测头工序那一行是 G65 P9814 D20.0 H0.05 W2.——W2. 让雷尼绍打印宏把每件的结果打到机床的输出设备上",
                  "The new program runs. The probing line is G65 P9814 D20.0 H0.05 W2. — W2. makes the Renishaw print macro "
                  "print each part's result to the machine's output device"))
    yield 6000
    yield d.say(L("打印出来的结果文件（演示用，三件；课文里有全文可下载）：每件一段 COMPONENT NO、FEATURE NO 1、SIZE D20 的实测值",
                  "The printout (a demo file, three parts; full text and download in the lesson): per part COMPONENT NO, "
                  "FEATURE NO 1, the measured SIZE D20"))
    yield 5000
    yield d.say(L("双击作业，〔读入测头结果…〕，选这个文件", "Double-click the job: Read probe results…, pick the file"))
    yield from K.open_panel(d, j.Label)
    jp = K.panel()
    yield d.skip(True)
    yield from K.click(d, jp.calc)                      # 打开文档后先算一遍，拿到正式程序（不在画面里：上一段算过同一个作业）
    yield from d.until(lambda: jp.result is not None, 120000)
    yield 800
    yield d.skip(False)
    yield from K.click(d, jp.probe_in)
    yield from v2.file_dialog(d, K.PRINTOUT)
    yield from d.until(lambda: isinstance(v2.modal(), QtWidgets.QInputDialog), 8000)
    dlg = v2.modal()
    yield d.say(L("批号填 %s（可不填）" % LOT, "Lot %s (optional)" % LOT))
    yield from v2.type_into(d, dlg.findChild(QtWidgets.QLineEdit), LOT)
    yield 600
    yield from v2.press(d, dlg)
    yield from K.question(d, True, 7000)
    log("probe box", d._msg)
    yield 1200
    log("probe status", jp.status.text())
    yield d.say(L("每件一份报文发给质量：程序里那一行前面的 (CHAR 1) 告诉它，打印的特征 1 就是图纸 1 号特性。判定在质量服务器做",
                  "One message per part goes to quality: the (CHAR 1) before that line says printed feature 1 is drawing "
                  "characteristic 1. The verdict is made on the quality server"))
    yield 6500


def main():
    d = Director()
    d.run(script(d))


if __name__ == "__main__":
    boot(main)
