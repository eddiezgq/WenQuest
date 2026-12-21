"""第 31 课刀补一节（第 199 轮，l31c）的镜头外准备，用录屏的设置目录跑（HOME=$WQ_REC/home 或 home_en）：

    FAP_LANG=zh|en freecadcmd prep_l31c.py      # 环境：WQ_REC、FAP_REPO、WQ_LANG=en（英文）

1. 机床：示例车床 EX-LATHE 在机床窗口里复制成“演示数控车床（虚构）”WQ-L1，写上“X 向磨耗按直径输入”和出处
   （演示数据；真实企业照自己机床的刀补画面填）。存到这个设置目录的 ~/.freecad-ai-parts/machines/。
2. 作业：例子 01 阶梯轴（freecad-ai-parts examples/wenquest-cam/01-shaft-turning/shaft.step），新建车削作业、
   螺纹手填、规则起草，各道工序确认；两道精车勾“磨损模式刀尖圆弧补偿”（程序出 T0202、G42 / G40）；
   零件号 WQ-SH-1，机床 WQ-L1。存成 $WQ_REC/answers/wqcad-l31c-shaft[-en].FCStd。
加工记录（刀补提议的依据）要用录屏时算出的程序哈希，在剧本 l31c.py 里不在画面时写。"""
import os
import sys

FAP = os.environ.get("FAP_REPO", "/home/claude/freecad-ai-parts")
sys.path.insert(0, FAP)
import FreeCAD as App  # noqa: E402
import Part  # noqa: E402

EN = os.environ.get("WQ_LANG") == "en"
if EN:
    App.ParamGet("User parameter:BaseApp/Preferences/General").SetString("Language", "English")
from analysis.cam import machines as M  # noqa: E402
from freecad_addon.fc import cam_objects as CO  # noqa: E402

MACHINE = "WQ-L1"
ITEM = "WQ-SH-1"
ANS = os.path.join(os.environ.get("WQ_REC", "/tmp"), "answers")
OUT = os.path.join(ANS, "wqcad-l31c-shaft" + ("-en" if EN else "") + ".FCStd")


def machine():
    m = M.copy_model("EX-LATHE", MACHINE, "Demo CNC lathe (fictional)" if EN else "演示数控车床（虚构）")
    m["offsets"] = {"lathe_x_wear": "diameter"}
    m["field_sources"] = {"offsets.lathe_x_wear": {
        "kind": "manual",
        "ref": ("Demo: X wear entered on diameter on the FANUC lathe offset page (fictional machine)" if EN
                else "演示：FANUC 车床刀补画面 X 磨耗按直径输入（虚构机床）")}}
    print("machine", M.save_model(m))


def job():
    os.makedirs(ANS, exist_ok=True)
    doc = App.newDocument("Shaft")
    m = doc.addObject("Part::Feature", "Shaft")
    m.Label = "Shaft" if EN else "阶梯轴"
    m.Shape = Part.read(os.path.join(FAP, "examples", "wenquest-cam", "01-shaft-turning", "shaft.step"))
    doc.recompute()
    j = CO.new_job(doc, m, "turn", machine=MACHINE, threads="0, -26, 24, 1.5")
    j.Item = ITEM
    CO.draft(j)
    for s in CO.setups(j):
        for o in CO.ops(s):
            o.Status = "已确认"
            if o.OpKind == "finish":
                o.WearComp = True
    doc.recompute()
    doc.saveAs(OUT)
    print("saved", OUT, [(o.Label, o.OpKind, o.ToolNumber) for s in CO.setups(j) for o in CO.ops(s)])


machine()
job()
