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
sys.path.insert(0, os.path.join(MOD, "WenQuest", "tests"))
from run_gui import add_mod  # noqa: E402  26.3 换了模块登记表，照测试里的做法加
for d in dirs:
    add_mod(d)
FreeCAD.ParamGet("User parameter:BaseApp/Preferences/NotificationArea").SetBool("NotificationAreaEnabled", False)
g = FreeCAD.ParamGet("User parameter:BaseApp/Preferences/General")
g.SetString("Language", "English" if os.environ.get("WQ_LANG") == "en" else "Chinese (Simplified)")
FreeCAD.ParamGet("User parameter:BaseApp/Preferences/Mod/Start").SetBool("FirstStart2024", False)
try:                                   # 26.3 有限元模块的 vtk 检查在“python 启动”时必然误报、弹框卡死（见 run_gui.py）
    from femguiutils import vtk_module_handling
    vtk_module_handling.vtk_module_compatible = lambda folder: True
except ImportError:
    pass
import FreeCADGui  # noqa: E402

FreeCADGui.showMainWindow()
import os  # noqa: E402,F811  26.3 开界面时会清掉主模块里先导入的名字：再导入一次
import runpy  # noqa: E402,F811
import sys  # noqa: E402,F811

import __main__  # noqa: E402
import FreeCAD  # noqa: E402,F811
import FreeCADGui  # noqa: E402,F811

__main__.App = __main__.FreeCAD = FreeCAD
__main__.Gui = __main__.FreeCADGui = FreeCADGui
from wenquest import WORKBENCH  # noqa: E402
FreeCADGui.activateWorkbench(WORKBENCH)
if os.environ.get("WQ_FAP_DIR"):          # 第三版录屏：接上 AI 工作台和加工页（装好的问渠 CAD 自带，这里从源码接）
    sys.path.insert(0, os.environ["WQ_FAP_DIR"])
    from freecad_addon.gui import workbench as _fap
    from wenquest import layout as _lay, machining as _mach
    _fap.register()
    FreeCADGui.activateWorkbench(_lay.AI_WORKBENCH)
    _mach.register()
    FreeCADGui.activateWorkbench(WORKBENCH)
script = sys.argv[1]
sys.argv = [script]
runpy.run_path(script, run_name="__main__")
import os  # noqa: E402,F811
from PySide6 import QtWidgets  # noqa: E402

QtWidgets.QApplication.instance().exec()
os._exit(0)
