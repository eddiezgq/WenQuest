"""算例 32.6.1：全书收口，本书审自己（32.6 节）。全书最后一个算例。

题目只有一个：**前三十一章里，有多少条结论是被自己的程序推翻的？推翻的是哪一类？**

数据是 `conventions/revised_facts.py` 里那份清单：每一条都登记了“原本打算写的”“实测是什么”
和一个能翻回去核的出处。三类的分类规则写死在 `_ch32.audit()` 里（方向错 / 量级错 / 换个口径结论就变），
本算例只做统计，不改规则。

本算例**只想说一件事**：这些错是被自己的程序抓出来的，而抓得出来，是因为每条结论都配了一段能重跑的代码。
它**不下**“本书因此是可靠的”这类结论——清单里只有被抓到的错，抓不到的错不在里面（见结尾自查与“回答不了什么”）。

程序数（`PROGRAMS`）是数各章 `code/ex*.py` 文件得到的（2026-12-21），写死在这里，不在运行时读盘。
"""
import re

import numpy as np

from _ch32 import audit
from bookout import out
from revised_facts import (ADOPTED_FROM, ADOPTED_BASIS, COVERAGE_CAVEAT, FORMALISED_FROM,
                           NOT_COUNTED, REVISED, check)

check()

# 各章 code/ex*.py 的个数（第 1—31 章；不含数学篇 chM1—chM4 的 27 个）
PROGRAMS = {1: 6, 2: 11, 3: 8, 4: 7, 5: 11, 6: 7, 7: 8, 8: 6, 9: 9, 10: 4, 11: 8, 12: 7, 13: 9, 14: 6, 15: 8, 16: 8,
            17: 7, 18: 7, 19: 6, 20: 7, 21: 7, 22: 6, 23: 7, 24: 6, 25: 6, 26: 7, 27: 6, 28: 7, 29: 7, 30: 7, 31: 7}
NAME = {"direction": "方向错", "magnitude": "量级错", "yardstick": "换个口径结论就变"}
KINDS = ("direction", "magnitude", "yardstick")


def span_text(chs):
    """把一串章号写成“1—19、21、22”。"""
    chs = sorted(chs)
    parts, i = [], 0
    while i < len(chs):
        j = i
        while j + 1 < len(chs) and chs[j + 1] == chs[j] + 1:
            j += 1
        parts.append(str(chs[i]) if j == i else f"{chs[i]}—{chs[j]}")
        i = j + 1
    return "、".join(parts)


v = {}

# ================================================================ 一、总数与三类
a = audit(REVISED)
v["n"] = a["n"]
for k in KINDS:
    v[f"n_{k}"] = a["by_kind"][k]
    v[f"share_{k}"] = a[f"share_{k}"]
assert v["n_direction"] + v["n_magnitude"] + v["n_yardstick"] == v["n"]

print(f"前三十一章里，被自己的输出推翻、照实报的条目一共收到 **{v['n']} 条**，"
      f"分布在 {a['n_chapters_with']} 章里。")
print("按 `audit()` 的三类规则归类：")
for k in KINDS:
    print(f"  {NAME[k]:<8}{v[f'n_{k}']:>3} 条，占 {v[f'share_{k}']:.1%}")

# ================================================================ 二、分章分布
by_ch = a["by_chapter"]
chs_with = sorted(by_ch)
chs_zero = [c for c in range(1, 32) if c not in by_ch]
v["n_chapters_with"] = a["n_chapters_with"]
v["n_chapters_zero"] = len(chs_zero)
v["chapters_with_text"] = span_text(chs_with)
v["chapters_zero_text"] = span_text(chs_zero)
v["first_chapter"] = a["first_chapter"]
v["last_chapter"] = a["last_chapter"]
assert v["n_chapters_with"] + v["n_chapters_zero"] == 31

ranked = sorted(by_ch.items(), key=lambda kv: (-kv[1], kv[0]))
top = ranked[:3]
for i, (c, n) in enumerate(top, 1):
    v[f"top{i}_ch"] = c
    v[f"top{i}_n"] = n
v["top3_sum"] = sum(n for _, n in top)
v["top3_share"] = v["top3_sum"] / v["n"]
v["max_per_chapter"] = ranked[0][1]

print(f"\n【分章分布】有条目的章：第 {v['chapters_with_text']} 章（{v['n_chapters_with']} 章）；"
      f"**一条都没有的章：第 {v['chapters_zero_text']} 章（{v['n_chapters_zero']} 章）**。")
print(f"最多的三章：第 {v['top1_ch']} 章 {v['top1_n']} 条、第 {v['top2_ch']} 章 {v['top2_n']} 条、"
      f"第 {v['top3_ch']} 章 {v['top3_n']} 条，合计 {v['top3_sum']} 条，占 {v['top3_share']:.0%}。")
print(f"（同一章里最多也只有 {v['max_per_chapter']} 条；注意“一条都没有”不等于“没有错”，见下面“从第几章起”。）")

# ================================================================ 三、从第几章起才系统采用
v["adopted_from"] = ADOPTED_FROM
v["formalised_from"] = FORMALISED_FROM
n_before = sum(n for c, n in by_ch.items() if c < ADOPTED_FROM)
n_mid = sum(n for c, n in by_ch.items() if ADOPTED_FROM <= c < FORMALISED_FROM)
n_late = sum(n for c, n in by_ch.items() if c >= FORMALISED_FROM)
p_before = sum(PROGRAMS[c] for c in range(1, ADOPTED_FROM))
p_mid = sum(PROGRAMS[c] for c in range(ADOPTED_FROM, FORMALISED_FROM))
p_late = sum(PROGRAMS[c] for c in range(FORMALISED_FROM, 32))
ch_before, ch_mid, ch_late = ADOPTED_FROM - 1, FORMALISED_FROM - ADOPTED_FROM, 32 - FORMALISED_FROM
for name, n, p, c in (("before", n_before, p_before, ch_before), ("mid", n_mid, p_mid, ch_mid),
                      ("late", n_late, p_late, ch_late)):
    v[f"n_{name}"] = n
    v[f"programs_{name}"] = p
    v[f"chapters_{name}"] = c
    v[f"per_program_{name}"] = n / p
    v[f"per_chapter_{name}"] = n / c
assert n_before + n_mid + n_late == v["n"]
assert all(c in by_ch for c in range(ADOPTED_FROM, 32)), "采用之后的每一章都应当至少有一条"
v["rate_ratio_late_over_mid"] = v["per_program_late"] / v["per_program_mid"]
v["rate_ratio_mid_over_before"] = v["per_program_mid"] / v["per_program_before"]

print(f"\n【从第几章起才系统采用】本书把 ADOPTED_FROM 定在**第 {ADOPTED_FROM} 章**（第 {FORMALISED_FROM} 章起固定成表）。")
print(ADOPTED_BASIS)
print("三段对照（条数 / 算例程序数）：")
print(f"  第 1—{ch_before} 章（没有这个做法）：{v['n_before']} 条 / {v['programs_before']} 个程序，"
      f"每个程序 {v['per_program_before']:.3f} 条")
print(f"  第 {ADOPTED_FROM}—{FORMALISED_FROM - 1} 章（正文里零散标出）：{v['n_mid']} 条 / {v['programs_mid']} 个程序，"
      f"每个程序 {v['per_program_mid']:.2f} 条")
print(f"  第 {FORMALISED_FROM}—31 章（先写打算、再并排对照）：{v['n_late']} 条 / {v['programs_late']} 个程序，"
      f"每个程序 {v['per_program_late']:.2f} 条")
print(f"  后两段之比 {v['rate_ratio_late_over_mid']:.1f} 倍，中段与前段之比 {v['rate_ratio_mid_over_before']:.0f} 倍。")
print("  **这三个数不能读成“后面的章错得更多”**：后面的章没有写得更马虎，是记录做法变了——"
      "同样一个程序，先写下打算再对照，收得出的条数多得多。这正是这个计数是下界的第一个理由。")

# ================================================================ 四、哪一类最多，以及这意味着什么
order = sorted(KINDS, key=lambda k: -v[f"n_{k}"])
v["top_kind"] = order[0]
v["top_kind_name"] = NAME[order[0]]
assert order[0] == "direction", "叙述按“方向错最多”写；若数据变了，下面这段解释要重写"

n_rev = sum(1 for r in REVISED if r["kind"] == "direction" and r["sub"] == "reversed")
n_abs = sum(1 for r in REVISED if r["kind"] == "direction" and r["sub"] == "absent")
assert n_rev + n_abs == v["n_direction"]
v["n_dir_reversed"] = n_rev
v["n_dir_absent"] = n_abs
v["share_dir_reversed"] = n_rev / v["n"]
v["n_effect_smaller_or_absent"] = n_abs + v["n_magnitude"]
v["share_effect_smaller_or_absent"] = v["n_effect_smaller_or_absent"] / v["n"]

print(f"\n【哪一类最多】**{v['top_kind_name']}最多：{v['n_direction']} 条，占 {v['share_direction']:.0%}**；"
      f"其次量级错 {v['n_magnitude']} 条，最少的是换个口径结论就变，{v['n_yardstick']} 条（{v['share_yardstick']:.0%}）。")
print(f"方向错里再分两种（只是描述，不是第四类）：**真的反过来**了的 {v['n_dir_reversed']} 条"
      f"（升变降、好变坏、次序倒了），**预想的效应没出现**的 {v['n_dir_absent']} 条（实测为零或落在噪声里）。")

# ---- 分类本身有多不稳：19 条标了“另一个候选”
n_alt = sum(1 for r in REVISED if "alt" in r)
v["n_hesitated"] = n_alt
v["share_hesitated"] = n_alt / v["n"]
lo, hi = {}, {}
for k in KINDS:
    own_alt = sum(1 for r in REVISED if r["kind"] == k and "alt" in r)
    into = sum(1 for r in REVISED if r.get("alt") == k)
    lo[k] = v[f"n_{k}"] - own_alt
    hi[k] = v[f"n_{k}"] + into
    v[f"n_{k}_lo"] = lo[k]
    v[f"n_{k}_hi"] = hi[k]
v["direction_still_first"] = bool(lo["direction"] > max(hi["magnitude"], hi["yardstick"]))
print(f"\n分类不是铁板一块：{v['n_hesitated']} 条（{v['share_hesitated']:.0%}）在 `alt` 里留着另一个候选。"
      f"把犹豫的条目全往最不利的方向改，方向错在 {v['n_direction_lo']}—{v['n_direction_hi']} 条之间、"
      f"量级错在 {v['n_magnitude_lo']}—{v['n_magnitude_hi']} 条之间、"
      f"口径在 {v['n_yardstick_lo']}—{v['n_yardstick_hi']} 条之间。")
print("  即使取最不利的读法，" + ("方向错仍然是最多的一类。" if v["direction_still_first"]
                               else "方向错不再稳居第一——所以“哪一类最多”只能说“大致是方向错”，不能说死。"))
print("  分类原本是同一个人归的一遍。第六节补了第二位评分者独立再归一遍——结果见下。")

print("\n**这意味着什么**（只说算得出来的）：")
print(f"  1. 清单里的错，**主要是事先想好的那句话站不住**（方向错占 {v['share_direction']:.0%}、量级错占 {v['share_magnitude']:.0%}），"
      f"而**不是尺子选错**（只占 {v['share_yardstick']:.0%}）。"
      "注意这份清单本来就是“话与数不符”的登记册，它看不到“数算错了”这一类——那一类靠审稿与核对抓，不在这里。")
print(f"  2. 但“方向错”里有 {v['n_dir_absent']} 条是预想的效应**根本没出现**，不是反过来。"
      f"把这些与量级错并成一组，“预想的效应比想的小、或者没有”共 {v['n_effect_smaller_or_absent']} 条，"
      f"占 {v['share_effect_smaller_or_absent']:.0%}；真的反过来的只有 {v['n_dir_reversed']} 条（{v['share_dir_reversed']:.0%}）。"
      "所以更准确的说法是：**我们最常高估一个效应的大小，其次才是把它的符号弄反。**")

# 分阶段的类别构成：口径类是否因为记录做法变了而变多
for name, lo_c, hi_c in (("mid", ADOPTED_FROM, FORMALISED_FROM), ("late", FORMALISED_FROM, 32)):
    rs = [r for r in REVISED if lo_c <= r["ch"] < hi_c]
    for k in KINDS:
        v[f"{name}_n_{k}"] = sum(1 for r in rs if r["kind"] == k)
    v[f"{name}_share_yardstick"] = v[f"{name}_n_yardstick"] / len(rs)
print(f"  口径类占的比例：第 {ADOPTED_FROM}—{FORMALISED_FROM - 1} 章 {v['mid_share_yardstick']:.0%}，"
      f"第 {FORMALISED_FROM}—31 章 {v['late_share_yardstick']:.0%}——两段差得不多，"
      "说明记录做法变了主要改变的是“收得到多少条”，不是“收到哪一类”。")

# ================================================================ 五、可重跑：每一条都有出处程序
prog_re = re.compile(r"ex\d+_\d+")
cited = [set(prog_re.findall(r["source"])) for r in REVISED]
v["n_with_program"] = sum(1 for s in cited if s)
v["n_programs_cited"] = len(set().union(*cited))
v["n_programs_in_scope"] = sum(PROGRAMS[c] for c in chs_with)
v["share_programs_cited"] = v["n_programs_cited"] / v["n_programs_in_scope"]
assert v["n_with_program"] == v["n"], "每一条都应当能指到一个算例程序"
print(f"\n【每一条是怎么抓到的】{v['n_with_program']} 条里每一条都能指到一个算例程序，"
      f"共涉及 {v['n_programs_cited']} 个程序（有条目的那 {v['n_chapters_with']} 章共 {v['n_programs_in_scope']} 个程序，"
      f"占 {v['share_programs_cited']:.0%}）。")
print("  这些条目里的实测数，在正文里是由程序直接填进去的，所以正文与程序不会各说各话；"
      "抓得出来，是因为每条结论都配了一段能重跑的代码——**没有这段代码，“原本打算写的”会一直留在正文里**。")

# ================================================================ 六、自查：这个计数低估了多少
v["n_not_counted"] = len(NOT_COUNTED)
v["n_unrecorded_chapters"] = sum(1 for c in range(1, ADOPTED_FROM) if c not in by_ch)
v["n_unrecorded_programs"] = sum(PROGRAMS[c] for c in range(1, ADOPTED_FROM) if c not in by_ch)
print("\n【自查：这个计数是下界，低估了多少】")
print(COVERAGE_CAVEAT)
print(f"可以量的只有两处：看过但没收的 {v['n_not_counted']} 处（正文标了“反直觉”“照实读”，却没写原先打算什么，"
      f"所以不收，见 `NOT_COUNTED`）；以及第 1—{ADOPTED_FROM - 1} 章里没有记录的 {v['n_unrecorded_chapters']} 章、"
      f"{v['n_unrecorded_programs']} 个程序。")

# ---- 假设扫描（不是估计）：未记录的程序，若按别的阶段的记录密度收，会多出多少条
rates = [("前段实际密度", v["per_program_before"]), ("第 23—28 章的密度", v["per_program_mid"]),
         ("第 29—31 章的密度", v["per_program_late"])]
fracs = [1.0, 0.5, 0.25]            # 这些程序里有多少比例本来就在检验一个事先的预想
v["scan_rate_names"] = [n for n, _ in rates]
v["scan_rates"] = [r for _, r in rates]
v["scan_fracs"] = fracs
scan = [[v["n"] + v["n_unrecorded_programs"] * r * f for f in fracs] for _, r in rates]
v["scan_total"] = [[float(x) for x in row] for row in scan]
v["scan_min"] = float(np.min(scan))
v["scan_max"] = float(np.max(scan))
# 第二条轴：第 23—28 章若也按第 29—31 章那样记
v["upgrade_mid"] = v["programs_mid"] * (v["per_program_late"] - v["per_program_mid"])
v["scan_max_with_upgrade"] = v["scan_max"] + v["upgrade_mid"]
v["scan_span_x"] = v["scan_max_with_upgrade"] / v["scan_min"]

print(f"\n把 {v['n_unrecorded_programs']} 个没记录的程序按三种记录密度、三种“本来就在检验预想的比例”各算一遍（总条数）：")
print(f"{'':<22}" + "".join(f"{int(f * 100):>8d}%" for f in fracs))
for name, row in zip(v["scan_rate_names"], v["scan_total"]):
    print(f"{name:<18}" + "".join(f"{x:>9.0f}" for x in row))
print(f"再加上“第 {ADOPTED_FROM}—{FORMALISED_FROM - 1} 章若也按后一段的做法记”多出的 {v['upgrade_mid']:.0f} 条，"
      f"这组假设下的总数在 {v['scan_min']:.0f} 到 {v['scan_max_with_upgrade']:.0f} 之间，跨度 {v['scan_span_x']:.1f} 倍。")
print(f"**这不是估计，是假设扫描**：{v['n']} 是下界，上面那一段只说明“没法估准”——"
      "决定上端的两个量（前段程序里本来有多少比例在检验一个事先的预想、那时的预想有多容易被推翻）"
      "恰恰是没有记录就量不出来的。同一个道理，正是本章 32.1 节“外推跨度一拉长、区间就扇开”。")

# ================================================================ 六点五、两位评分者：这份清单自己的尺子准不准
from revised_facts_r2 import RATER2, agreement        # noqa: E402

ag = agreement()
v["rater_n"] = ag["n"]
v["rater_same"] = ag["same"]
v["rater_ratio"] = ag["ratio"]
v["rater_kappa"] = ag["kappa"]
v["rater_pe"] = ag["pe"]
v["rater_worst_a"] = ag["worst_pair"][0]
v["rater_worst_b"] = ag["worst_pair"][1]
v["rater_worst_count"] = ag["worst_count"]
KINDS = ag["kinds"]
for i, a in enumerate(KINDS):
    for j, b in enumerate(KINDS):
        v[f"rater_t_{a}_{b}"] = int(ag["table"][i][j])

print("\n【这份清单自己的尺子准不准：两位评分者独立归了两遍】")
print("第 29 章讲过一件事：一个人评一遍得出的分，不报评分者之间的一致性，")
print("就不知道这个分有多少是尺子的事。这份自审清单不能例外，所以归了两遍——")
print("第二位评分者只看每条的章节、原本打算写的、实测是什么，看不到第一位的分类。")
print(f"\n完全一致 {v['rater_same']}/{v['rater_n']} = {v['rater_ratio']:.1%}；"
      f"**Cohen 的 kappa = {v['rater_kappa']:.3f}**（随机一致的基线 {v['rater_pe']:.3f}）。")
print("\n混淆表（行 = 第一位，列 = 第二位）")
print(f"{'':<14}" + "".join(f"{k:>12}" for k in KINDS))
names = {"direction": "方向错", "magnitude": "量级错", "yardstick": "口径"}
for i, a in enumerate(KINDS):
    print(f"{names[a]:<14}" + "".join(f"{ag['table'][i][j]:>12d}" for j in range(len(KINDS))))

v["rater_yard_both"] = v["rater_t_yardstick_yardstick"]
v["rater_dir_share_r2"] = sum(1 for r in RATER2 if r["kind"] == "direction") / len(RATER2)
v["rater_dir_share_r1"] = v["share_direction"]
v["rater_dir_gap"] = abs(v["rater_dir_share_r1"] - v["rater_dir_share_r2"])
print(f"\n两人的分歧有 {v['rater_worst_count']} 条集中在**方向错与量级错之间**（共 "
      f"{v['rater_n'] - v['rater_same']} 条分歧）；口径那一类两人基本一致"
      f"（都归口径的有 {v['rater_yard_both']} 条）。")
print(f"于是本算例最显眼的那个数——“方向错占多少”——第一位算出 "
      f"{v['rater_dir_share_r1']:.0%}、第二位算出 {v['rater_dir_share_r2']:.0%}，"
      f"相差 {v['rater_dir_gap']:.0%}。")

print("\n**这里有一件和预想不同的事，要分清楚两层。**")
print(f"  原以为“一致性只有 kappa {v['rater_kappa']:.2f}，那头号结论就靠不住了”。实测不是：")
print(f"  **逐条看不稳**——{1 - v['rater_ratio']:.0%} 的条目两人归得不一样；")
print(f"  **合起来却很稳**——“方向错占多少”第一位 {v['rater_dir_share_r1']:.0%}、"
      f"第二位 {v['rater_dir_share_r2']:.0%}，只差 {v['rater_dir_gap']:.0%}。")
print("  原因是分歧几乎全在方向错与量级错之间**对调**，两边互相抵消了一大半"
      f"（{v['rater_t_direction_magnitude']} 条换过去、{v['rater_t_magnitude_direction']} 条换过来）。")
print("  **所以这份清单该怎么用，取决于你要它回答什么**：")
print("    * 问“本书最常栽在哪一类”——合起来的比例是稳的，可以用；")
print("    * 问“这一条属于哪一类”——不稳，kappa 只有 "
      f"{v['rater_kappa']:.2f}，不该当定论。")
print("  两位的分歧也不是谁粗心：第二位的内部规则是“符号反了才算方向错、"
      "只是小到几乎为零算量级错”，第一位把“预想的效应没出现”也放进了方向错。"
      "**两条规则都讲得通**——问题出在**类别的边界本身**，不在评分者。")
print("  这正是第 29 章那条规矩在本书自己身上的一次应用："
      "报一个分类的结果，不连评分者一致性一起报，就不知道这个结果有多少是尺子的事。")
assert 0.0 < v["rater_kappa"] < 1.0, "kappa 要落在 0 和 1 之间才算有话可说"
assert v["rater_worst_count"] >= 2, "分歧要有集中的方向，才说明是边界问题而不是随机"

# ================================================================ 七、结尾
print("\n**这个算例回答不了什么**：")
print(f"  * **它没有回答“本书靠不靠谱”。** {v['n']} 条是被抓到的错；抓不到的错、没被写成预想的错、"
      "读者读到才发现的错，都不在里面。条数多，既可以读成“错得多”，也可以读成“查得严”，这份清单分不开。")
print("  * **它没有分母。** 全书有多少条断言、其中多少条被程序检验过，没有数；所以给不出“每百条结论错几条”这种比率。"
      f"上面的“每个程序 {v['per_program_late']:.2f} 条”是个记录密度，不是出错率。")
print("  * **它只说被推翻的是哪一类，没说为什么会错。** “方向错最多”是对清单的描述，不是对人为什么直觉出错的解释。")
print("  * **它的实测数大多来自合成数据和玩具模型**（各章算例自己的假设写在各章里）。"
      "一条在玩具上被推翻的说法，在真实系统里可能照样成立——第 31 章的 ex31_3.py 结尾就特意声明过这一点。")
print(f"  * **逐条的分类不稳。** 两位评分者独立归了两遍，{1 - v['rater_ratio']:.0%} 的条目归得不一样，kappa {v['rater_kappa']:.2f}；合起来的比例稳（两人只差 {v['rater_dir_gap']:.0%}），但不要拿单独某一条的分类去说事。")
print("  * **它没有替读者查过这些错有没有改干净。** 清单登记的是“正文已经照实改写”的那一版；"
      "没被发现的、改错的，同样不在里面。")
print("\n本算例要留下的只有一句话：**错是被自己的程序抓出来的，不是靠自己想明白的；"
      "所以每一个关于人工智能的数，先问它背后有没有一段能重跑的代码。**")

out(**v)
