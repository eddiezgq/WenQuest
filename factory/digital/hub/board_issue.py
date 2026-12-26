# -*- coding: utf-8 -*-
"""从产品包投产的板子（第 209 轮）：一块板现在什么状态、还有什么待定；同一项测试连着几块不合格，起草一张问题单送回设计。

起草只看测量记录，规则写死、不经过 AI；人确认以后才算开单。单子格式 wqeda.issue/1.0，问渠电子的面板能打开并定位到器件。
连着不合格也可能是整批来料或治具的毛病：单子上写明，由人分辨。"""
from __future__ import annotations

FORMAT = "wqeda.issue/1.0"
RUN = 5                         # 最近连着几块都不合格才起草：个别板子随机不合格不算设计问题
OP = "功能测试 FCT"
WHY = "最近连着 {n} 块都不合格，不像个别板子的问题。先查设计；也可能是整批来料或治具，请人分辨。"


def _plant():
    from factory import plant
    return (plant.active() or {}).get("BOARDS") or {}


def _tests(db, mode, name):
    """这块板的功能测试记录 → {特性: [记录，旧的在前]}"""
    out = {}
    for r in db.messages(["quality.measurement"], mode=mode, order="desc", limit=20000):
        d = r["data"]
        if d.get("item") == name and d.get("operation") == OP:
            out.setdefault(d["characteristic"], []).append({
                "seq": r["_seq"], "serial": d["part_serial"], "work_order": d.get("work_order"), "value": d["value_mm"],
                "ok": d["result"] == "pass", "lo": d["lower_tol_mm"], "hi": d["upper_tol_mm"], "nominal": d["nominal_mm"],
                "unit": d.get("unit"), "name": d.get("name")})
    return {k: v[::-1] for k, v in out.items()}


def tail(rows, ok):
    """最后面连着几条是 ok（或不 ok）"""
    n = 0
    for r in reversed(rows):
        if r["ok"] != ok:
            break
        n += 1
    return n


def draft(board, code, rows, mode):
    n = tail(rows, False)
    if n < RUN:
        return None
    b, last = board["back"].get(code) or {}, rows[-n:]
    return {
        "format": FORMAT, "board": board["name"], "rev": board["rev"], "design_sha256": board["design_sha256"],
        "test": {"code": code, "name": last[-1]["name"], "unit": last[-1]["unit"], "lo": last[-1]["lo"], "hi": last[-1]["hi"],
                 "source": b.get("source"), "how": b.get("how"), "tests": b.get("tests") or []},
        "unit_id": b.get("unit_id"), "refs": b.get("refs") or [], "consecutive": n,
        "measured": [{k: r[k] for k in ("serial", "value", "work_order")} for r in last[-10:]],
        "after_seq": last[-1]["seq"], "simulated": mode == "teach", "why": WHY.format(n=n),
    }


def overview(db, mode):
    out = []
    for name, b in _plant().items():
        t = _tests(db, mode, name)
        rows = [{"code": k, "name": v[-1]["name"], "unit": v[-1]["unit"], "lo": v[-1]["lo"], "hi": v[-1]["hi"], "nominal": v[-1]["nominal"],
                 "n": len(v), "fail": sum(not r["ok"] for r in v), "last": v[-1]["value"], "fail_run": tail(v, False)} for k, v in t.items()]
        order = {k: i for i, k in enumerate(b["back"])}
        rows.sort(key=lambda r: order.get(r["code"], -1))
        serials = {r["serial"]: True for v in t.values() for r in v}
        for v in t.values():
            for r in v:
                serials[r["serial"]] &= r["ok"]
        issues = listed(db, mode, name)
        for i in issues:
            after = [r for r in t.get(i["issue"]["test"]["code"], []) if r["seq"] > i["issue"]["after_seq"]]
            i["passed_since"] = tail(after, True)
            i["fixed"] = i["passed_since"] >= RUN and i["design_now"] != i["issue"]["design_sha256"]
        opened = {i["issue"]["test"]["code"] for i in issues if i["state"] == "open"}
        drafts = [d for d in (draft(b, k, v, mode) for k, v in t.items()) if d and d["test"]["code"] not in opened]
        out.append({k: b[k] for k in ("name", "rev", "state", "pending", "gaps", "notice", "design_sha256")} | {
            "boards": len(serials), "bad": sum(not ok for ok in serials.values()), "tests": rows, "drafts": drafts, "issues": issues,
            "simulated": mode == "teach", "defect_demo": bool(b.get("limits_from"))})
    return out


def listed(db, mode, name):
    now = (_plant().get(name) or {}).get("design_sha256")
    rows = db.q("select * from board_issue where mode=%s and board=%s order by id desc limit 50", (mode, name))
    return [{"id": r["id"], "ts": str(r["ts"]), "by": r["user_name"], "state": r["state"], "issue": r["issue"], "design_now": now,
             "closed_by": r["closed_by"], "closed_at": str(r["closed_at"] or "")} for r in rows]


def confirm(db, mode, user, name, code):
    """人确认 → 开单。单子按库里的记录现起草，不收网页传来的内容"""
    b = _plant().get(name)
    if b is None:
        raise KeyError(name)
    d = draft(b, code, _tests(db, mode, name).get(code) or [], mode)
    if d is None:
        raise ValueError("这一项最近没有连着 {} 块不合格，不用开单".format(RUN))
    if any(i["state"] == "open" and i["issue"]["test"]["code"] == code for i in listed(db, mode, name)):
        raise ValueError("这一项已经有一张没关的单子")
    from psycopg.types.json import Jsonb
    d["confirmed_by"] = user
    db.x("insert into board_issue (mode, user_name, board, code, state, issue) values (%s,%s,%s,%s,'open',%s)", (mode, user, name, code, Jsonb(d)))
    return listed(db, mode, name)[0]


def close(db, mode, user, iid):
    r = db.one("select * from board_issue where id=%s and mode=%s", (iid, mode))
    if r is None:
        raise KeyError(iid)
    db.x("update board_issue set state='closed', closed_by=%s, closed_at=now() where id=%s and state='open'", (user, iid))


def export(db, mode, iid):
    r = db.one("select * from board_issue where id=%s and mode=%s", (iid, mode))
    if r is None:
        raise KeyError(iid)
    return dict({k: v for k, v in r["issue"].items() if k != "after_seq"}, id="{}-{}".format(r["board"], r["id"]), ts=str(r["ts"]), state=r["state"])


def page(i):
    """一页中文，给人看"""
    t = i["test"]
    lim = ("{} ".format(t["lo"]) if t["lo"] == t["hi"] else "{} ~ {} ".format(t["lo"], t["hi"])) + (t["unit"] or "")
    L = ["# 问题单 {}".format(i["id"]), "", "板子：{} {} 版（设计 {}）".format(i["board"], i["rev"], i["design_sha256"][:12]),
         "确认：{}，{}".format(i.get("confirmed_by") or "—", i["ts"][:16]), ""]
    if i["simulated"]:
        L += ["**测量是仿真值，不是真机数据。**", ""]
    L += ["## 哪一项不合格", "", "- {}，限值 {}".format(t["name"], lim), "- 怎么测：{}".format(t["how"] or "—"), "- 限值出处：{}".format(t["source"] or "—"),
          "", "## 量到多少", "", "| 序列号 | 工单 | 读数 |", "|---|---|---|"]
    L += ["| {} | {} | {} |".format(m["serial"], m["work_order"] or "—", m["value"]) for m in i["measured"]]
    L += ["", "## 先看哪里", "", "- 功能块单元：{}".format(i["unit_id"] or "—"), "- 器件：{}".format("、".join(i["refs"]) or "—"), "", i["why"]]
    return "\n".join(L) + "\n"
