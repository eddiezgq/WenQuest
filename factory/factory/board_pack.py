# -*- coding: utf-8 -*-
"""读问渠电子的产品包（wqeda.product/1.0），给电路板厂写一份板子清单（第 209 轮）。

    python -m factory.board_pack add 产品包.json [--plant 清单.yaml] [--built 实物产品包.json]

写出 清单.d/<板名>.json（产品包原样留底）和 清单.d/<板名>.yaml（生成的，不手改）；factory.plant 读清单时把它们合进来。
设计的归设计：物料、用量、限值、测试项目照产品包抄。工厂的归工厂：单价、供应商、工时、散布取 board_pack_rules.yaml（示例值）。
--built：演示设计错误用——限值按“产品包”，仿真实测按“实物产品包”（装错或设计错的那块）的标称值。
"""
import argparse
import json
import os
import re
import sys

FORMAT = "wqeda.product/1.0"
HERE = os.path.dirname(os.path.abspath(__file__))
PLANT = os.path.join(os.path.dirname(HERE), "plants", "wenquest-pcb.yaml")
NEED = ("name", "rev", "design_sha256", "board", "items", "build", "ict", "fct", "gaps")


class PackError(ValueError):
    """产品包读不了：说清楚是哪一处"""


def _yaml(path):
    import yaml
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f)


def rules():
    return _yaml(os.path.join(HERE, "board_pack_rules.yaml"))


def read(path):
    with open(path, encoding="utf-8") as f:
        p = json.load(f)
    if not isinstance(p, dict) or p.get("format") != FORMAT:
        raise PackError("不是产品包，或版本不认识：要 {}，这份写的是 {}".format(FORMAT, p.get("format") if isinstance(p, dict) else "—"))
    lost = [k for k in NEED if k not in p]
    if lost:
        raise PackError("产品包缺：" + "、".join(lost))
    if not re.fullmatch(r"[A-Z][A-Z0-9-]*", p["name"]):
        raise PackError("板名只用大写字母、数字和 -：{}".format(p["name"]))
    return p


def new_item(it, r):
    """主清单里没有的物料 → 一条物料；类别认不出来就停，不猜"""
    values = sorted({ln["value"] for ln in it["lines"] if ln["value"]})
    for x in r["items"]:
        m = re.fullmatch(x["match"], it["code"])
        if m:
            v = "、".join(values[:3]) + ("等" if len(values) > 3 else "")
            name = "{} {}".format(x["name"].format(*m.groups(), v=v), x["en"].format(*m.groups(), v=v))
            return {"code": it["code"], "name": " ".join(name.split()), "kind": "buy", "uom": "Nos", "price": x["usd"], "supplier": x["supplier"]}
    raise PackError("认不出这种物料：{}（{}）。在 board_pack_rules.yaml 的 items 里加一条，写明供应商和单价".format(
        it["code"], "、".join(values) or "没写型号"))


def minutes(step, r, count):
    s = r["steps"].get(step)
    if s is None:
        raise PackError("本厂没有这道工序：{}".format(step))
    return [s["operation"], round(s["minutes"] + s.get("seconds_each", 0) * count.get(s.get("per"), 0) / 60, 2)]


def kind(t):
    """一条功能测试怎么记：range 有上下限；count 只判合格不合格；open 限值没定"""
    if t["lo"] is not None and t["hi"] is not None and t["nominal"] is not None:
        return "range"
    if t["lo"] is None and t["hi"] is None and "未知" in t["source"]:
        return "open"
    return "count"


def chars(pack, r, built=None):
    """→ (检验特性, 限值没定的, 每个特性指回设计哪里)"""
    real = {t["code"]: t for t in (built or pack)["fct"]}
    names = [t["name"] for t in pack["fct"]]
    out, wait, back = [], [], {}

    def bad(t, x):
        """实物的标称值在不在限值里：一头限值的项目用"""
        v = x["nominal"]
        return v is not None and ((t["lo"] is not None and v < t["lo"]) or (t["hi"] is not None and v > t["hi"]))

    for t in pack["fct"]:
        name = t["name"] + ("（{}）".format(t["unit_id"]) if names.count(t["name"]) > 1 else "")
        k, x = kind(t), real.get(t["code"])
        if k == "open":
            wait.append({"code": t["code"], "name": name})
            continue
        if x is None:
            raise PackError("实物产品包里没有这一项测试：{}".format(t["code"]))
        if k == "range":
            c = {"code": t["code"], "name": name, "unit": t["unit"], "nominal": t["nominal"], "lo": t["lo"], "hi": t["hi"],
                 "sigma": float("{:.3g}".format((t["hi"] - t["lo"]) / r["sigma_ratio"]))}
            if built and x["nominal"] != t["nominal"]:
                c["actual"] = x["nominal"]
        else:
            c = {"code": t["code"], "name": name + "，不合格次数", "unit": "次", "nominal": 0, "lo": 0, "hi": 0, "sigma": 0}
            if built and bad(t, x):
                c["actual"] = 1
        out.append(c)
        back[t["code"]] = {"refs": t["refs"], "unit_id": t["unit_id"], "source": t["source"], "how": t["how"]}
    if pack["ict"]:
        c = {"code": "ict_fail", "name": "在线测试不合格条数（共 {} 条）".format(len(pack["ict"])), "unit": "条",
             "nominal": 0, "lo": 0, "hi": 0, "sigma": 0}
        there = {t["code"]: t for t in (built or pack)["ict"]}
        wrong = [t["code"] for t in pack["ict"] if t["code"] not in there or bad(t, there[t["code"]])]
        if wrong:
            c["actual"] = len(wrong)
        out.insert(0, c)
        byc = {t["code"]: t for t in pack["ict"]}
        back["ict_fail"] = {"refs": sorted({q for w in wrong for q in byc[w]["refs"]}), "unit_id": None, "tests": wrong,
                            "source": "在线测试.csv", "how": "针床逐条测"}
    return out, wait, back


def build(pack, main, r, built=None):
    """产品包 + 主清单 → 板子清单（和主清单同样的几节，外加 board：来自设计的说明）"""
    if built and built["name"] != pack["name"]:
        raise PackError("实物产品包是另一块板：{}，不是 {}".format(built["name"], pack["name"]))
    name, have = pack["name"], {i["code"]: i for i in main["items"]}
    if name in have:
        raise PackError("主清单里已经有 {}：手写的板子不用产品包盖".format(name))
    count = dict(pack["build"], ict=len(pack["ict"]), fct=len(pack["fct"]))
    w, h = pack["board"]["size_mm"]
    area, pcb, smt = w * h / 100, "PCB-" + name, "SMT-" + name
    bare = {"code": pcb, "name": "{0} 光板 {1} 层 {2:g} × {3:g} mm（外协） {0} bare PCB".format(name, pack["board"]["layers"], w, h), "kind": "buy",
            "uom": "Nos", "supplier": r["pcb"]["supplier"],
            "price": round(max(r["pcb"]["min_usd"], area * pack["board"]["layers"] * r["pcb"]["usd_per_cm2_layer"]), 2)}
    fresh = [bare] + [new_item(i, r) for i in {i["code"]: i for i in pack["items"]}.values() if i["code"] not in have]
    use = {"smt": [[pcb, 1]], "back": [[smt, 1]]}
    for i in pack["items"]:
        use["smt" if i["stage"] == "smt" else "back"].append([i["code"], i["qty"]])
    use["smt"].append([r["paste"]["item"], round(area * r["paste"]["kg_per_cm2"], 5)])
    use["back"] += [list(x) for x in r["extra"]]
    for k, rows in use.items():                 # 同一种物料既后焊又当附件：合成一行
        s = {}
        for c, q in rows:
            s[c] = s.get(c, 0) + q
        use[k] = [[c, q] for c, q in s.items()]
    price = {**{c: i.get("price") for c, i in have.items()}, **{i["code"]: i["price"] for i in fresh}}
    cost = sum(q * (price.get(c) or 0) for rows in use.values() for c, q in rows if c != smt)
    steps = pack["build"]["steps"]
    routes = {"smt": "RT-SMT-{0} 贴片线（{0}） SMT line ({0})".format(name), "back": "RT-后段-{0} 后段（{0}） Back end ({0})".format(name)}
    like = next(m for m in main["measurements"] if m["item"] == r["smt_like"])
    cs, wait, back = chars(pack, r, built)
    title = " ".join((pack.get("title") or "").split())
    out = {
        "board": {
            "name": name, "rev": pack["rev"], "design_sha256": (built or pack)["design_sha256"], "engine": pack.get("engine"),
            "state": "试产" if wait else "可出货", "pending": wait, "gaps": pack["gaps"], "notice": pack.get("notice"),
            "limits_from": pack["design_sha256"] if built else None, "back": back,
        },
        "items": fresh + [
            {"code": smt, "name": "{0} 贴片板 {0} SMT assembly".format(name), "kind": "sub", "uom": "Nos"},
            {"code": name, "name": "{} {} board".format(title or name + " 电路板", name), "kind": "fg", "uom": "Nos",
             "note": "来自问渠电子产品包 {} 版（设计示例，未经硬件验证）；单价、工时是示例值".format(pack["rev"])},
        ],
        "routings": [
            {"name": routes["smt"], "steps": [minutes(s, r, count) for s in steps if s in r["smt_steps"]]},
            {"name": routes["back"], "steps": [minutes(s, r, count) for s in steps if s not in r["smt_steps"]]},
        ],
        "boms": [{"item": smt, "routing": routes["smt"], "components": use["smt"]},
                 {"item": name, "routing": routes["back"], "components": use["back"]}],
        "products": [{"item": name, "price": round(cost * r["markup"], 2)}],
        "stock": {"opening": {i["code"]: r["open_boards"] * sum(q for rows in use.values() for c, q in rows if c == i["code"]) for i in fresh}},
        "measurements": [{"item": smt, "operation": like["operation"], "chars": [dict(c) for c in like["chars"]]},
                         {"item": name, "operation": r["steps"]["fct"]["operation"], "chars": cs}],
    }
    return out


HEAD = "# 由 python -m factory.board_pack 从产品包生成，不手改：要改就改设计、重出产品包再投一次。单价、工时、散布是示例值。\n"


def dump(board):
    import yaml

    class D(yaml.SafeDumper):
        def ignore_aliases(self, data):
            return True
    return HEAD + yaml.dump(board, Dumper=D, allow_unicode=True, sort_keys=False, width=150, default_flow_style=None)


def add(pack_path, plant=PLANT, built_path=None):
    """→ (板子清单文件, 板子清单)。合起来校验不过就不写"""
    from . import plant as P
    pack, main = read(pack_path), _yaml(plant)
    built = read(built_path) if built_path else None
    board = build(pack, main, rules(), built)
    folder = P.board_dir(plant)
    others = [b for b in P.board_files(plant) if os.path.basename(b) != pack["name"].lower() + ".yaml"]
    errs = P.validate(P.merge(main, [_yaml(b) for b in others] + [board]))
    if errs:
        raise P.PlantError(errs)
    os.makedirs(folder, exist_ok=True)
    stem = os.path.join(folder, pack["name"].lower())
    for src, end in ((pack, ".json"), (built, ".built.json")):
        if src:
            with open(stem + end, "w", encoding="utf-8") as f:
                f.write(json.dumps(src, ensure_ascii=False, indent=1) + "\n")
        elif os.path.exists(stem + end):
            os.remove(stem + end)
    with open(stem + ".yaml", "w", encoding="utf-8") as f:
        f.write(dump(board))
    return stem + ".yaml", board


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add", help="投一块新板子")
    a.add_argument("pack")
    a.add_argument("--plant", default=PLANT)
    a.add_argument("--built")
    x = ap.parse_args(argv)
    try:
        path, b = add(x.pack, x.plant, x.built)
    except ValueError as e:                     # PackError、PlantError、json 解析
        print("没有投产：{}".format(e), file=sys.stderr)
        return 1
    d = b["board"]
    print("{} {} 版已进工厂（{}）：新物料 {} 种，功能测试 {} 项。写到 {}".format(
        d["name"], d["rev"], d["state"], len(b["items"]) - 2, len(b["measurements"][1]["chars"]), path))
    for w in d["pending"]:
        print("  限值待定：" + w["name"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
