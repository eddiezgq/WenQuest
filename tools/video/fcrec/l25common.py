"""第 25 课两段共用：建一个练习库（录屏机上的文件夹），放进一个零件。"""
import os, shutil
import FreeCAD as App
from director import L


def vault_with_part(added=False):
    from wenquest import pdm, pdmgui
    os.environ[pdm.USER_ENV] = L("甲", "Alice")
    root = os.path.join(os.environ.get("WQ_REC", "/tmp"), L("问渠库", "WQVault"))
    if os.path.isdir(root):
        shutil.rmtree(root)
    v = pdm.Vault.create(root)
    pdmgui.set_vault(v)
    doc = App.newDocument(L("针杆", "NeedleBar"))
    o = doc.addObject("Part::Cylinder", L("针杆杆身", "NeedleBarShaft"))  # 和文档名不同：设计树里点得准
    o.Radius, o.Height = 4, 120
    doc.recompute()
    p = v.abspath(L("零件/针杆.FCStd", "parts/NeedleBar.FCStd"))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    doc.saveAs(p)
    if added:
        pdmgui.add([p])
    return v, doc, o, os.path.relpath(p, v.root).replace(os.sep, "/")
