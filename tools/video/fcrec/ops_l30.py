"""第 30 课 ② 用的本机质量平台（WenQuest Ops 演示公司，虚构）：录屏前后在库里做的、不在镜头里的步骤。

    python3 ops_l30.py reset          # 清空演示库，建账号，建一个只能“发送特性清单”的令牌，打印令牌
    python3 ops_l30.py fai            # 清单接受以后：写检验规程并发布、开首件报告、录实测值（7 号 ⌀8 h7 填 8.004）

环境：WQO_REPO（wenquest-ops 仓库）、WQO_DB（演示库）、WQO_PW（演示账号王丹的密码）。"""
import datetime as dt
import os
import sys

sys.path.insert(0, os.environ.get("WQO_REPO", "/home/claude/wenquest-ops"))
from wqops import company as C  # noqa: E402
from wqops.hub import accounts as Acc  # noqa: E402
from wqops.hub import db as DB  # noqa: E402
from wqops.hub import integration as IG  # noqa: E402
from wqops.hub.quality import char_lists as CL  # noqa: E402
from wqops.hub.quality import fai as F  # noqa: E402

URL = os.environ.get("WQO_DB", "postgresql://wqo:wqo@localhost:5432/wqo_test2")
DANA = "dana@demo.example"
PW = os.environ.get("WQO_PW", "Owner pass 2026x")
# 首件实测值（编号是第 ① 段改图以后的号）：7 号 ⌀8 h7 填 8.004，超上限 8.000
VALUES = {"2": "11.98", "3": "45.2", "4": "0.6", "5": "0.03", "6": "0.012", "7": "8.004", "8": "12.05", "9": "3.04"}


def reset():
    with DB.connect(URL) as c:
        c.execute("drop schema public cascade")
        c.execute("create schema public")
        DB.migrate(c)
        Acc.sync(c, C.load(C.DEMO_FILE))
        Acc.set_password(c, DANA, PW)
        _, tok = IG.new_token(c, DANA, "问渠 CAD（演示）", ["chars:send"])
    print(tok)


def fai():
    with DB.connect(URL) as c:
        owner = Acc.get(c, DANA)
        lst = [x for x in CL.lists(c, "WQ-PIN-8") if x["status"] == "accepted"][0]
        s = CL.new_spec(c, DANA, lst["id"])
        en = os.environ.get("WQO_EN") == "1"
        rows = [dict(r, method=r["method"] or ("Caliper / micrometer" if en else "卡尺 / 千分尺"),
                     gauge="Micrometer 0–25" if en else "千分尺 0–25", sampling="1 first piece" if en else "首件 1 件",
                     frequency="First piece of each lot" if en else "每批首件",
                     record="FAI report" if en else "首件报告") for r in s["rows"]]
        CL.update_spec(c, DANA, s["id"], rows)
        spec = CL.release(c, owner, s["id"], PW)
        r = F.create(c, DANA, spec["id"], "new_part", serial="SN-0001")
        F.enter(c, DANA, r["id"], [{"no": k, "value": v} for k, v in VALUES.items()], today=dt.date.today())
        v = F.view(c, r["id"], dt.date.today())
        print(r["id"], v["counts"])


if __name__ == "__main__":
    {"reset": reset, "fai": fai}[sys.argv[1]]()
