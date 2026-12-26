# -*- coding: utf-8 -*-
"""第 209 轮：电路板厂读产品包投产、连着不合格起草问题单。仿真在子进程里按电路板厂清单跑。"""
import copy
import json
import os
import subprocess
import sys

import pytest
import yaml

DIG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAC = os.path.dirname(DIG)
sys.path[:0] = [DIG, FAC]
from factory import board_pack as B  # noqa: E402
from factory import plant as P  # noqa: E402
from hub import board_issue as I  # noqa: E402
from test_pcb_plant import RUN  # noqa: E402

PCB = os.path.join(FAC, "plants", "wenquest-pcb.yaml")
PACK = os.path.join(FAC, "plants", "wenquest-pcb.d", "mc-comm.json")
IDLE = "fct_rs485_2_idle_v"


def _load(path):
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f)


@pytest.fixture()
def shop(tmp_path):
    """电路板厂清单的一份拷贝（没有板子清单），投板在这里试，不动仓库里的"""
    p = tmp_path / "wenquest-pcb.yaml"
    with open(PCB, encoding="utf-8") as f:
        p.write_text(f.read(), encoding="utf-8")
    return p


def _wrong(tmp_path):
    """装错的那块：第二路 RS-485 的偏置电阻用成 680 Ω，空闲电压按问渠电子的公式掉到 0.139 V"""
    pack = B.read(PACK)
    t = next(x for x in pack["fct"] if x["code"] == IDLE)
    t["nominal"] = 3.3 * 60 / (60 + 2 * 680)
    pack["design_sha256"] = "0" * 64
    f = tmp_path / "wrong.json"
    f.write_text(json.dumps(pack, ensure_ascii=False), encoding="utf-8")
    return f


def _sim(plant, batches):
    r = subprocess.run([sys.executable, "-c", RUN.format(dig=DIG, fac=FAC, setup=repr({"batches": batches}))], capture_output=True, text=True,
                       env=dict(os.environ, WQ_PLANT_FILE=str(plant)), cwd=DIG, timeout=300)
    assert r.returncode == 0, r.stderr[-3000:]
    return json.loads(r.stdout)


class DB:
    """只有测量记录和问题单表的假库"""

    def __init__(self, ms, plant):
        meas = {(m["item"], c["code"]): c for m in P.merge(_load(plant), [_load(f) for f in P.board_files(str(plant))])["measurements"] for c in m["chars"]}
        self.rows, self.issues = [], []
        self.add(ms, meas)

    def add(self, ms, meas):
        seen = {}
        for m in ms:
            c, k = meas[(m["item"], m["char"])], (m["wo"], m["item"], m["char"])
            seen[k] = seen.get(k, 0) + 1
            self.rows.append({"type": "quality.measurement", "_seq": len(self.rows), "data": {
                "part_serial": "{}-{}".format(m["wo"], seen[k]), "item": m["item"], "work_order": m["wo"], "operation": m["op"], "characteristic": m["char"],
                "name": c["name"], "unit": c["unit"], "nominal_mm": c["nominal"], "lower_tol_mm": c["lo"], "upper_tol_mm": c["hi"],
                "value_mm": m["v"], "result": m["result"]}})

    def messages(self, types=None, mode=None, order="asc", limit=None):
        return self.rows[::-1][:limit]

    def q(self, sql, args):
        return [i for i in self.issues[::-1] if i["board"] == args[1]]

    def one(self, sql, args):
        return next((i for i in self.issues if i["id"] == args[0]), None)

    def x(self, sql, args):
        if sql.startswith("insert"):
            mode, user, board, code, issue = args
            self.issues.append({"id": len(self.issues) + 1, "ts": "2026-12-26 09:00", "mode": mode, "user_name": user, "board": board, "code": code,
                                "state": "open", "issue": json.loads(json.dumps(issue.obj)), "closed_by": None, "closed_at": None})
        else:
            i = self.one("", (args[1],))
            i.update(state="closed", closed_by=args[0], closed_at="x")


def test_kept_file_is_what_the_command_writes(shop):
    path, _ = B.add(PACK, str(shop))
    with open(path, encoding="utf-8") as a, open(PACK[:-5] + ".yaml", encoding="utf-8") as b:
        assert a.read() == b.read()


def test_old_boards_do_not_change():
    raw = _load(PCB)
    out = P.merge(raw, [_load(f) for f in P.board_files(PCB)])
    for k in ("items", "routings", "boms", "products", "measurements"):
        assert out[k][:len(raw[k])] == raw[k]
    assert {k: out["stock"]["opening"][k] for k in raw["stock"]["opening"]} == raw["stock"]["opening"]
    assert out["stock"]["safety"] == raw["stock"]["safety"] and P.merge(raw, []) is raw
    assert P.validate(out) == []


def test_bom_and_limits_are_copied_from_the_design():
    pack, got = B.read(PACK), _load(PACK[:-5] + ".yaml")
    want, have = {}, {}
    for i in pack["items"]:
        want[i["code"]] = want.get(i["code"], 0) + i["qty"]
    for b in got["boms"]:
        for c, q in b["components"]:
            have[c] = have.get(c, 0) + q
    for extra in ("PCB-MC-COMM", "SMT-MC-COMM", "PASTE-SAC305", "BAG-ESD"):
        have.pop(extra)
    assert have == want
    chars = {c["code"]: c for c in got["measurements"][1]["chars"]}
    tests = {t["code"]: t for t in pack["fct"]}
    for code, c in chars.items():
        if c["unit"] not in ("次", "条"):
            assert (c["lo"], c["hi"], c["nominal"]) == tuple(tests[code][k] for k in ("lo", "hi", "nominal"))
    names = [c["name"] for c in chars.values()]
    assert len(names) == len(set(names))                       # 两路 RS-485 分得开（ERPNext 检验参数不能重名）
    # 每一条测试要么在检验里，要么列为待定：没有悄悄丢掉的
    assert set(chars) - {"ict_fail"} | {p["code"] for p in got["board"]["pending"]} == set(tests)
    assert got["board"]["state"] == "试产" and len(got["board"]["pending"]) == 3


def test_unknown_material_stops(shop, tmp_path):
    pack = B.read(PACK)
    pack["items"].append({"code": "ZZZ-9", "qty": 1, "stage": "smt", "lines": [{"value": "怪东西", "package": "", "refs": ["X9"]}]})
    f = tmp_path / "p.json"
    f.write_text(json.dumps(pack), encoding="utf-8")
    with pytest.raises(B.PackError, match="ZZZ-9"):
        B.add(str(f), str(shop))
    assert P.board_files(str(shop)) == []                      # 没写半份


@pytest.mark.parametrize("change, said", [({"format": "x/2"}, "版本"), ({"name": "DRV-JOINT"}, "已经有"), ({"name": "../x"}, "板名")])
def test_bad_packs_are_refused(shop, tmp_path, change, said):
    f = tmp_path / "p.json"
    f.write_text(json.dumps(dict(B.read(PACK), **change)), encoding="utf-8")
    with pytest.raises(ValueError, match=said):
        B.add(str(f), str(shop))


def test_twenty_boards_from_blank_to_tested():
    ms = _sim(PCB, [["SMT-MC-COMM", 20], ["MC-COMM", 20]])
    fct = [m for m in ms if m["item"] == "MC-COMM"]
    assert {m["op"] for m in fct} == {I.OP}
    n = {}
    for m in fct:
        n[m["char"]] = n.get(m["char"], 0) + 1
    assert set(n.values()) == {20} and len(n) == 17
    assert len([m for m in ms if m["item"] == "SMT-MC-COMM" and m["char"] == "spi_volume"]) == 20


def _board(plant):
    return {b["board"]["name"]: b["board"] for b in (_load(f) for f in P.board_files(str(plant)))}


def test_good_design_drafts_nothing_in_200_boards(monkeypatch):
    monkeypatch.setattr(I, "_plant", lambda: _board(PCB))
    o = I.overview(DB(_sim(PCB, [["MC-COMM", 200]]), PCB), "teach")[0]
    assert o["boards"] == 200 and o["drafts"] == [] and o["issues"] == []


def test_one_bad_board_is_not_a_design_problem(monkeypatch):
    monkeypatch.setattr(I, "_plant", lambda: _board(PCB))
    db = DB(_sim(PCB, [["MC-COMM", 12]]), PCB)
    for r in [r for r in db.rows if r["data"]["characteristic"] == IDLE][-4:]:
        r["data"]["result"] = "fail"
    o = I.overview(db, "teach")[0]
    assert o["bad"] == 4 and o["drafts"] == []                 # 连着 4 块还不到 5 块
    with pytest.raises(ValueError, match="不用开单"):
        I.confirm(db, "teach", "张三", "MC-COMM", IDLE)


def test_design_error_goes_round(shop, tmp_path, monkeypatch):
    """埋错 → 测出来 → 问题单指到那一路的器件 → 改回来 → 再投合格 → 才说可以关单"""
    monkeypatch.setattr(I, "_plant", lambda: _board(shop))
    B.add(PACK, str(shop), str(_wrong(tmp_path)))
    good = B.read(PACK)["design_sha256"]
    assert _board(shop)["MC-COMM"]["design_sha256"] == "0" * 64  # 这一批按有错的设计做的
    db = DB(_sim(shop, [["MC-COMM", 10]]), shop)
    o = I.overview(db, "teach")[0]
    assert [d["test"]["code"] for d in o["drafts"]] == [IDLE] and o["bad"] == 10 and o["defect_demo"]
    d = o["drafts"][0]
    assert {"R193", "R194", "R195", "R196"} <= set(d["refs"]) and "U192" in d["refs"] and d["unit_id"] == "rs485_2"
    assert not any(r.startswith("R9") for r in d["refs"])      # 不会指到第一路
    i = I.confirm(db, "teach", "张三", "MC-COMM", IDLE)
    with pytest.raises(ValueError, match="已经有"):
        I.confirm(db, "teach", "张三", "MC-COMM", IDLE)
    e = I.export(db, "teach", i["id"])
    assert e["format"] == I.FORMAT and e["confirmed_by"] == "张三" and e["simulated"] and "after_seq" not in e
    assert "仿真值" in I.page(e) and "U192" in I.page(e)
    assert I.overview(db, "teach")[0]["drafts"] == [] and not I.overview(db, "teach")[0]["issues"][0]["fixed"]
    B.add(PACK, str(shop))                                     # 改好的产品包再投一次
    assert _board(shop)["MC-COMM"]["design_sha256"] == good and not os.path.exists(P.board_files(str(shop))[0][:-5] + ".built.json")
    db.add(_sim(shop, [["MC-COMM", 10]]), {(m["item"], c["code"]): c for m in _load(P.board_files(str(shop))[0])["measurements"] for c in m["chars"]})
    o = I.overview(db, "teach")[0]
    assert o["issues"][0]["fixed"] and o["issues"][0]["passed_since"] == 10 and not o["defect_demo"]
    I.close(db, "teach", "李四", i["id"])
    assert I.overview(db, "teach")[0]["issues"][0]["state"] == "closed"


def test_two_boards_share_new_materials():
    raw, b = _load(PCB), _load(PACK[:-5] + ".yaml")
    c = json.loads(json.dumps(copy.deepcopy(b)).replace("MC-COMM", "MC-TWO"))
    out = P.merge(raw, [b, c])
    assert P.validate(out) == [] and out["stock"]["opening"]["DIO-SMA"] == 2 * b["stock"]["opening"]["DIO-SMA"]
    assert len([i for i in out["items"] if i["code"] == "DIO-SMA"]) == 1


@pytest.mark.skipif(not __import__("shutil").which("node"), reason="没有 Node")
def test_english_page_has_no_chinese_test_names():
    """“新板投产”的英文页：板子的测试名、单位、待定项、还缺什么，都要译得出来（录演示视频时发现漏了）"""
    boards = _load(PACK[:-5] + ".yaml")
    words = set()

    def walk(o, key=""):
        if isinstance(o, dict):
            for k, v in o.items():
                walk(v, k)
        elif isinstance(o, list):
            for v in o:
                walk(v, key)
        elif isinstance(o, str) and key in ("name", "unit", "gaps"):
            words.add(o)

    walk({"tests": boards["measurements"], "gaps": boards["board"]["gaps"], "pending": boards["board"]["pending"]})
    js = """
import fs from 'node:fs';
import { compileTemplates, hasCjk, sortPhrases, translate } from './src/lib/i18n-core.js';
const L = (n) => JSON.parse(fs.readFileSync('src/locales/' + n + '.json', 'utf8'));
const P = sortPhrases([...L('en_phrases'), ...L('en_names')]), T = compileTemplates(L('en_templates')), E = L('en');
const w = JSON.parse(fs.readFileSync(0, 'utf8'));
console.log(JSON.stringify(w.filter((s) => hasCjk(translate(s, E, P, T)))));
"""
    r = subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(sorted(words)), capture_output=True, text=True,
                       cwd=os.path.join(DIG, "web"), timeout=60)
    assert r.returncode == 0, r.stderr[-2000:]
    assert len(words) > 15 and json.loads(r.stdout) == []
