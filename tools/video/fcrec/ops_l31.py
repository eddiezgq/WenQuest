"""第 31 课用的本机质量平台（WenQuest Ops 演示公司，虚构）：录屏前后在库里做的、不在镜头里的步骤。

    python3 ops_l31.py reset     # 清空演示库，建账号，建一个只能“问渠 CAM 发送”的令牌（打印令牌），
                                 # 建好并接受 WQ-PB-1 的特性清单（1 = Ø20 ±0.05 孔径，2 = 型腔深度 6 ±0.1）
    python3 ops_l31.py state     # 打印库里现在的程序、工序表、首件、测头结果、刀补（核对用）

环境：WQO_REPO（wenquest-ops 仓库）、WQO_DB（演示库）、WQO_PW（演示账号王丹的密码）、WQO_EN=1（英文）。"""
import json
import os
import sys

sys.path.insert(0, os.environ.get("WQO_REPO", "/home/claude/wenquest-ops"))
from wqops import company as C  # noqa: E402
from wqops.hub import accounts as Acc  # noqa: E402
from wqops.hub import db as DB  # noqa: E402
from wqops.hub import integration as IG  # noqa: E402
from wqops.hub.quality import char_lists as CL  # noqa: E402

URL = os.environ.get("WQO_DB", "postgresql://wqo:wqo@localhost:5432/wqo_test2")
DANA = "dana@demo.example"
PW = os.environ.get("WQO_PW", "Owner pass 2026x")
EN = os.environ.get("WQO_EN") == "1"
ITEM = "WQ-PB-1"


def chars_doc() -> dict:
    """课文定的演示图纸（虚构）：1 = Ø20 孔径 ±0.05（与例子 08 测头工序的公差一样），2 = 型腔深度 6 ±0.1"""
    return {"format": "wqo-characteristics/1",
            "part": {"code": ITEM, "name": "Probe block" if EN else "测头检测块", "drawing_no": ITEM, "drawing_rev": "A",
                     "general_tolerance": "ISO 2768-m"},
            "characteristics": [
                {"no": "1", "kind": "diameter", "nominal": 20, "unit": "mm", "upper_dev": 0.05, "lower_dev": -0.05,
                 "source": "drawing", "view": "Top view" if EN else "俯视图"},
                {"no": "2", "kind": "distance", "nominal": 6, "unit": "mm", "upper_dev": 0.1, "lower_dev": -0.1,
                 "source": "drawing", "view": "Section A-A" if EN else "A-A 剖视"}]}


def reset():
    with DB.connect(URL) as c:
        c.execute("drop schema public cascade")
        c.execute("create schema public")
        DB.migrate(c)
        Acc.sync(c, C.load(C.DEMO_FILE))
        Acc.set_password(c, DANA, PW)
        lst = CL.create(c, DANA, "json", chars_doc(), file_name="WQ-PB-1.characteristics.json")
        CL.accept(c, DANA, lst["id"])
        _, tok = IG.new_token(c, DANA, "WenQuest CAM (demo)" if EN else "问渠 CAM（演示）", ["cam:send"])
    print(tok)


def state():
    with DB.connect(URL) as c:
        for t in ("cam_programs", "cam_operation_tables", "first_piece_triggers", "probe_results", "cam_offsets"):
            try:
                rows = c.execute(f"select * from {t} order by id").fetchall()  # noqa: S608
            except Exception as exc:  # noqa: BLE001
                print(t, "?", exc)
                c.rollback()
                continue
            print("==", t, len(rows))
            for r in rows:
                print(json.dumps({k: (v if isinstance(v, (int, float, str, list, dict, type(None))) else str(v))
                                  for k, v in dict(r).items() if k not in ("text", "raw")}, ensure_ascii=False)[:900])


def dry(what):
    """试走一遍用（不录屏时代替网页上的人）：approve-prog / fp-pass / probe-confirm / off-approve"""
    from wqops.hub.quality import cam_offsets as CF
    from wqops.hub.quality import cam_programs as CP
    from wqops.hub.quality import first_piece as FP
    from wqops.hub.quality import probe as PB
    with DB.connect(URL) as c:
        u = Acc.get(c, DANA)
        if what == "approve-prog":
            for p in CP.listing(c, "pending"):
                print(CP.approve(c, u, p["id"], PW)["status"])
        elif what == "fp-pass":
            for t in FP.listing(c, "open"):
                print(FP.record(c, DANA, t["id"], "pass", "")["status"])
        elif what == "probe-confirm":
            for p in PB.listing(c, "pending"):
                print(PB.decide(c, DANA, p["id"], True)["status"])
        elif what == "off-approve":
            for o in CF.listing(c, "pending"):
                print(CF.approve(c, u, o["id"], PW, "demo")["status"])


if __name__ == "__main__":
    if sys.argv[1] == "dry":
        dry(sys.argv[2])
    else:
        {"reset": reset, "state": state}[sys.argv[1]]()
