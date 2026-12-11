"""用本机编好的问渠 CAD（conda FreeCAD 1.1 + 内核补丁库 + 问渠界面层 + 插件）启动界面，再跑录屏剧本（第二版录屏，命令区）。

    WQCAD_MOD=…/wenquest-cad/mod WQ_ADDONS=…/addons-pinned PYTHONPATH=…/fcov/lib python wqlaunch.py 剧本.py
HOME 由 rec.sh 设好（中文、英文各一套设置）。界面语言：WQ_LANG=en → English，否则 Chinese (Simplified)。
"""
import os
import runpy
import sys

import FreeCAD

MOD = os.environ["WQCAD_MOD"]
dirs = [os.path.join(MOD, "WenQuest")]
if os.environ.get("WQ_ADDONS"):
    A = os.environ["WQ_ADDONS"]
    dirs += [os.path.join(A, d) for d in sorted(os.listdir(A))]
    dirs.append(os.path.join(MOD, "WenQuestSheetMetal"))   # 问渠钣金扩展（要钣金插件）
for d in dirs:
    FreeCAD.__ModDirs__.append(d)
    sys.path.append(d)
FreeCAD.ParamGet("User parameter:BaseApp/Preferences/NotificationArea").SetBool("NotificationAreaEnabled", False)
g = FreeCAD.ParamGet("User parameter:BaseApp/Preferences/General")
g.SetString("Language", "English" if os.environ.get("WQ_LANG") == "en" else "Chinese (Simplified)")
FreeCAD.ParamGet("User parameter:BaseApp/Preferences/Mod/Start").SetBool("FirstStart2024", False)
import FreeCADGui  # noqa: E402

FreeCADGui.showMainWindow()
import __main__  # noqa: E402

__main__.App = __main__.FreeCAD = FreeCAD
__main__.Gui = __main__.FreeCADGui = FreeCADGui
script = sys.argv[1]
sys.argv = [script]
runpy.run_path(script, run_name="__main__")
from PySide6 import QtWidgets  # noqa: E402

QtWidgets.QApplication.instance().exec()
os._exit(0)
