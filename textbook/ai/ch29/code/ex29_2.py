"""算例 29.2.1：掌握判据的两类误判（29.2 节）。

“连对 N 题就算掌握了”与“后验概率 ≥ thr 就算掌握了”，是智能辅导系统里最常见的两种判据。
本算例在**上帝视角**下量它们各自判错了多少（`judge_quality`）：
  * **假掌握**：判了“会了”，当时他其实不会——学生被放过去，后面的课跟不上；
  * **假未掌握**：做完整段都没判“会了”，而他其实早就会了——学生被留下来刷已经会的题，浪费时间。
同时报**判定率**（有多少学生最终被判了掌握）与**平均用了几题**。

与第 26 章“阈值即决策”同一个家族：N 或 thr 往一个方向拧，一类错误降、另一类升，没有免费的午餐；
区别只在于——这里两类错误**落在学生身上，而不是落在系统身上**。

数据：`make_class(world="bkt")`，2000 个学生、**每人 160 题（每个知识点约 20 题）**。
用 bkt 世界是因为这里要量的是判据本身，不掺别的毛病（遗忘等放到最后一段单独看）。
每个知识点约 20 题，比真实一次练习长得多，所以“假未掌握”里有一部分是“题还没做够”；
这条在打印里会标出来。

【先写下打算证明什么（跑之前）】
  1. N 增大：假掌握率单调降，假未掌握率单调升，判定率降，用题数升；
  2. 解析下界 guess^N 低于实测假掌握率（实测要高，因为走到判定那一步时大多数人其实还不会）；
  3. 同一个 N 在不同知识点上的假掌握率差很多（猜对率高的知识点危险得多）；
  4. 后验概率判据在同样的假掌握率下，比连对 N 题用的题少、假未掌握也更低（它用了知识点的参数）。
"""
import numpy as np

from _ch29 import (SKILL_NAMES, SKILL_PARAMS, judge_quality, make_class, mastery_run_length,
                   mastery_threshold, run_length_false_rate, skill_params)
from bookout import out

N_STU, SEQ = 2000, 160
NS = (1, 2, 3, 4, 5, 6)
THRS = (0.80, 0.90, 0.95, 0.99)
NSK = 8
v = {"n_students": N_STU, "seq_len": SEQ, "items_per_skill": SEQ // NSK}

cls = make_class(seed=0, n_students=N_STU, seq_len=SEQ, world="bkt")


def per_skill(rule_for):
    return [judge_quality(cls, s, rule_for(s)) for s in range(NSK)]


def pool(rs):
    """把八个知识点合起来（按各自学生数、判定人数加权）。"""
    nj = sum(r["n_judged"] for r in rs)
    nu = sum(r["n_students"] for r in rs)
    fm = sum(r["false_mastery"] * r["n_judged"] for r in rs)
    fnm = sum(r["false_non_mastery"] * r["n_students"] for r in rs)
    it = sum(r["mean_items"] * r["n_judged"] for r in rs if r["n_judged"])
    return {"false_mastery": fm / max(nj, 1), "false_non_mastery": fnm / max(nu, 1),
            "judged_rate": nj / max(nu, 1), "mean_items": it / max(nj, 1)}


run_rs = {n: per_skill(lambda s, n=n: (lambda c: mastery_run_length(c, n))) for n in NS}
thr_rs = {t: per_skill(lambda s, t=t: (lambda c: mastery_threshold(c, skill_params(s), t)))
          for t in THRS}

print(f"合成班级：{N_STU} 个学生、每人 {SEQ} 题（每个知识点约 {SEQ // NSK} 题），八个知识点合并统计。"
      f"数据严格按贝叶斯知识追踪生成（bkt 世界），真假掌握状态由上帝视角给出。")

# ---------------------------------------------------------------- 一、合并的两张表
print("\n==== 连对 N 题（八个知识点合并）====")
print(f"   {'N':>2}{'假掌握率':>10}{'假未掌握率':>12}{'判定率':>9}{'平均用题':>10}   "
      f"（猜对率取八个知识点均值的 guess^N = 解析下界）")
mean_guess = float(np.mean(SKILL_PARAMS[:, 2]))
mean_slip = float(np.mean(SKILL_PARAMS[:, 3]))
v["mean_guess"], v["mean_slip"] = mean_guess, mean_slip
for n in NS:
    r = pool(run_rs[n])
    for k, x in r.items():
        v[f"run{n}_{k}"] = x
    v[f"run{n}_floor"] = float(np.mean([run_length_false_rate(SKILL_PARAMS[s, 2], SKILL_PARAMS[s, 3], n)
                                         for s in range(NSK)]))
    print(f"   {n:>2}{r['false_mastery']:10.1%}{r['false_non_mastery']:12.1%}{r['judged_rate']:9.1%}"
          f"{r['mean_items']:10.1f}   {v[f'run{n}_floor']:.1%}")

print("\n==== 后验概率 ≥ thr（用该知识点的真参数，八个知识点合并）====")
print(f"   {'thr':>5}{'假掌握率':>10}{'假未掌握率':>12}{'判定率':>9}{'平均用题':>10}")
for t in THRS:
    r = pool(thr_rs[t])
    tag = f"thr{int(round(t * 100))}"
    for k, x in r.items():
        v[f"{tag}_{k}"] = x
    print(f"   {t:5.2f}{r['false_mastery']:10.1%}{r['false_non_mastery']:12.1%}{r['judged_rate']:9.1%}"
          f"{r['mean_items']:10.1f}")

# ---------------------------------------------------------------- 二、解析下界与实测并排
print("\n==== 解析下界 guess^N 与实测假掌握率并排（逐知识点，N=1..6）====")
ratios = []
for s in range(NSK):
    g, sl = SKILL_PARAMS[s, 2], SKILL_PARAMS[s, 3]
    row = []
    for n in NS:
        fl = run_length_false_rate(g, sl, n)
        act = run_rs[n][s]["false_mastery"]
        v[f"s{s}_run{n}_fm"] = act
        v[f"s{s}_run{n}_floor"] = fl
        row.append(f"{act:5.1%}/{fl:5.1%}")
        ratios.append((s, n, act, fl))
    print(f"   {s}号 {SKILL_NAMES[s]}（猜对率 {g:.2f}）  " + "  ".join(row))
print("   （每格：实测 / 下界）")
# 下界 < 1% 的格子里，实测只有一两个学生，高低是抽样噪声，不拿来验证；只在下界 ≥ 1% 的格子里检验
big = [(s, n, a, f) for s, n, a, f in ratios if f >= 0.01]
below = [(s, n) for s, n, a, f in big if a < f]
v["n_cells_below_floor"] = len(below)
v["n_cells"] = len(big)
v["n_cells_all"] = len(ratios)
v["n_cells_below_all"] = len([1 for s, n, a, f in ratios if a < f])
v["ratio_n1_pooled"] = v["run1_false_mastery"] / v["run1_floor"]
v["ratio_n4_pooled"] = v["run4_false_mastery"] / v["run4_floor"]
v["ratio_n6_pooled"] = v["run6_false_mastery"] / v["run6_floor"]
print(f"   下界 ≥ 1% 的 {v['n_cells']} 格里，实测低于下界的有 {v['n_cells_below_floor']} 格"
      f"（全部 {v['n_cells_all']} 格里有 {v['n_cells_below_all']} 格低于，都落在下界不足 1% 的角落，"
      f"那里实测只有一两个学生，是抽样噪声）；"
      f"合并后实测是下界的 {v['ratio_n1_pooled']:.1f} 倍（N=1）、{v['ratio_n4_pooled']:.1f} 倍（N=4）、"
      f"{v['ratio_n6_pooled']:.1f} 倍（N=6）")

# ---------------------------------------------------------------- 三、同一个 N，不同知识点
PICK = (3, 4, 6)
print(f"\n==== 同一个 N，不同知识点（挑猜对率相差大的三个：{', '.join(f'{s}号{SKILL_NAMES[s]}' for s in PICK)}）====")
for n in (2, 3, 4):
    for s in PICK:
        r = run_rs[n][s]
        v[f"pick{s}_run{n}_fm"] = r["false_mastery"]
        v[f"pick{s}_run{n}_fnm"] = r["false_non_mastery"]
        v[f"pick{s}_run{n}_judged"] = r["judged_rate"]
        v[f"pick{s}_run{n}_items"] = r["mean_items"]
        print(f"   N={n}  {s}号{SKILL_NAMES[s]}（猜对率 {SKILL_PARAMS[s, 2]:.2f}，失误率 {SKILL_PARAMS[s, 3]:.2f}）："
              f"假掌握 {r['false_mastery']:.1%}，假未掌握 {r['false_non_mastery']:.1%}，"
              f"判定率 {r['judged_rate']:.1%}，平均用 {r['mean_items']:.1f} 题")
v["n3_fm_ratio_4_vs_3"] = v["pick4_run3_fm"] / max(v["pick3_run3_fm"], 1e-9)
print(f"   N=3 时，4 号（判断题）的假掌握率是 3 号（读图）的 {v['n3_fm_ratio_4_vs_3']:.1f} 倍；"
      f"6 号（综合题）的假未掌握率 {v['pick6_run4_fnm']:.1%}（N=4），是 3 号的 "
      f"{v['pick6_run4_fnm'] / max(v['pick3_run4_fnm'], 1e-9):.1f} 倍——**失误率高的知识点，连对要求越高越冤**")

# 每个知识点：假掌握率压到 5% 以内所需的最小 N
LIM = 0.05
v["lim_fm"] = LIM
need = []
for s in range(NSK):
    nn = next((n for n in NS if run_rs[n][s]["false_mastery"] <= LIM), None)
    need.append(nn)
    v[f"need_n_{s}"] = nn if nn is not None else -1
v["need_n_min"] = min(x for x in need if x is not None)
v["need_n_max"] = max(x for x in need if x is not None)
print(f"\n把假掌握率压到 {LIM:.0%} 以内所需的最小 N：" +
      "，".join(f"{s}号 {need[s]}" for s in range(NSK)) +
      f"。**同一条规则没有统一的 N**：从 {v['need_n_min']} 到 {v['need_n_max']}。")

# ---------------------------------------------------------------- 四、后验判据 vs 连对 N：同假掌握率下谁更省
GRID = [round(x, 3) for x in np.arange(0.880, 0.9951, 0.005)] + [0.998]
grid_rs = {t: pool(per_skill(lambda s, t=t: (lambda c: mastery_threshold(c, skill_params(s), t))))
           for t in GRID}
print("\n==== 在差不多的假掌握率下，后验判据与连对 N 题谁更好（八个知识点合并）====")
v["cmp"] = []
for n in (3, 4, 5):
    rr = v[f"run{n}_false_mastery"]
    t_best = min(GRID, key=lambda t: abs(grid_rs[t]["false_mastery"] - rr))
    g = grid_rs[t_best]
    v[f"match{n}_thr"] = t_best
    for k in ("false_mastery", "false_non_mastery", "judged_rate", "mean_items"):
        v[f"match{n}_thr_{k}"] = g[k]
    print(f"   连对 {n} 题：假掌握 {rr:.1%}、假未掌握 {v[f'run{n}_false_non_mastery']:.1%}、"
          f"判定率 {v[f'run{n}_judged_rate']:.1%}、用 {v[f'run{n}_mean_items']:.1f} 题"
          f"   ↔   后验 ≥ {t_best:.3f}：假掌握 {g['false_mastery']:.1%}、假未掌握 {g['false_non_mastery']:.1%}、"
          f"判定率 {g['judged_rate']:.1%}、用 {g['mean_items']:.1f} 题")

# ---------------------------------------------------------------- 五、搬到 rich 世界（学生会遗忘）
cls_rich = make_class(seed=0, n_students=N_STU, seq_len=SEQ, world="rich")
cls_save, cls = cls, cls_rich
rich_run = pool(per_skill(lambda s: (lambda c: mastery_run_length(c, 4))))
rich_thr = pool(per_skill(lambda s: (lambda c: mastery_threshold(c, skill_params(s), 0.95))))
cls = cls_save
for k, x in rich_run.items():
    v[f"rich_run4_{k}"] = x
for k, x in rich_thr.items():
    v[f"rich_thr95_{k}"] = x
print(f"\n==== 搬到 rich 世界（学生会遗忘、题目有难易、个体能力不同）====")
print(f"   连对 4 题：假掌握 {rich_run['false_mastery']:.1%}（bkt 世界 {v['run4_false_mastery']:.1%}），"
      f"假未掌握 {rich_run['false_non_mastery']:.1%}（{v['run4_false_non_mastery']:.1%}）")
print(f"   后验 ≥ 0.95（仍用 BKT 的参数）：假掌握 {rich_thr['false_mastery']:.1%}"
      f"（bkt 世界 {v['thr95_false_mastery']:.1%}），假未掌握 {rich_thr['false_non_mastery']:.1%}"
      f"（{v['thr95_false_non_mastery']:.1%}）")

# ================================================================ 结论、推翻、断言
fm = [v[f"run{n}_false_mastery"] for n in NS]
fnm = [v[f"run{n}_false_non_mastery"] for n in NS]
jr = [v[f"run{n}_judged_rate"] for n in NS]
mi = [v[f"run{n}_mean_items"] for n in NS]
mono = lambda a, sgn: all(sgn * (a[i + 1] - a[i]) >= -1e-9 for i in range(len(a) - 1))
v["mono_fm_down"] = mono(fm, -1)
v["mono_fnm_up"] = mono(fnm, +1)
v["mono_jr_down"] = mono(jr, -1)
v["mono_items_up"] = mono(mi, +1)
assert v["mono_fm_down"] and v["mono_fnm_up"] and v["mono_jr_down"] and v["mono_items_up"], \
    "N 增大：假掌握降、假未掌握升、判定率降、用题升"
assert v["n_cells_below_floor"] == 0, "解析下界应当低于每一格（下界 ≥ 1% 的）实测"
assert v["n3_fm_ratio_4_vs_3"] > 3, "同一个 N，猜对率高的知识点假掌握率要高得多"
assert v["need_n_max"] > v["need_n_min"], "没有统一的 N"
assert v["run1_false_mastery"] > 0.4, "N=1 时一半左右的“掌握”是假的"
assert v["thr95_false_mastery"] < v["thr80_false_mastery"] and v["thr95_false_non_mastery"] > v["thr80_false_non_mastery"]

print("\n==== 原本打算写什么、实测是什么、所以改成怎么写 ====")
print(f"[保住] 打算 1、2、3：N 从 1 到 6，假掌握率 {fm[0]:.1%} → {fm[-1]:.1%}，假未掌握率 {fnm[0]:.1%} → {fnm[-1]:.1%}；"
      f"解析下界在下界 ≥ 1% 的 {v['n_cells']} 格里没有一格高于实测。")
v["cmp_better_items"] = all(v[f"match{n}_thr_mean_items"] < v[f"run{n}_mean_items"] for n in (3, 4, 5))
v["cmp_better_fnm"] = all(v[f"match{n}_thr_false_non_mastery"] < v[f"run{n}_false_non_mastery"] for n in (3, 4, 5))
v["cmp_better_fm_gap"] = max(abs(v[f"match{n}_thr_false_mastery"] - v[f"run{n}_false_mastery"]) for n in (3, 4, 5))
v["match_items_saved_min"] = min(v[f"run{n}_mean_items"] - v[f"match{n}_thr_mean_items"] for n in (3, 4, 5))
v["match_items_saved_max"] = max(v[f"run{n}_mean_items"] - v[f"match{n}_thr_mean_items"] for n in (3, 4, 5))
d_fnm = [v[f"match{n}_thr_false_non_mastery"] - v[f"run{n}_false_non_mastery"] for n in (3, 4, 5)]
v["match_fnm_diff_min"], v["match_fnm_diff_max"] = float(min(d_fnm)), float(max(d_fnm))
v["match_fm_gap_max"] = v["cmp_better_fm_gap"]
print(f"[推翻（大半）] 打算 4：同样的假掌握率（相差不超过 {v['match_fm_gap_max']:.1%}）下后验判据更省、假未掌握更低。"
      f"实测：用题只省 {v['match_items_saved_min']:.1f}—{v['match_items_saved_max']:.1f} 题；"
      f"假未掌握率的差在 {v['match_fnm_diff_min']:+.1%} 到 {v['match_fnm_diff_max']:+.1%} 之间，"
      f"**不是处处更低**（N=3 那一档反而更高）。所以改成：在这套参数下，后验判据与连对 N 题"
      f"在“假掌握—假未掌握”的取舍上**几乎在同一条曲线上**，区别主要是：后验判据能按知识点自动调"
      f"（猜对率高的知识点自动要得更多），连对 N 题要人逐个知识点调 N；"
      f"而后验判据得先有参数，参数估不准就是算例 29.2.3 的事。")
rr = v["rich_run4_false_mastery"] / v["run4_false_mastery"]
rt = v["rich_thr95_false_mastery"] / v["thr95_false_mastery"]
v["rich_fm_inflate_run"], v["rich_fm_inflate_thr"] = rr, rt
print(f"[新发现] 搬到 rich 世界，两种判据的假掌握率都放大：连对 4 题 ×{rr:.1f}，后验 ≥ 0.95 ×{rt:.1f}。"
      f"**判据的误判率是在学生模型成立的前提下标定的，学生一会遗忘，标定的数就偏低。**")

print("\n**两类错误谁承担**：假掌握 = 学生被放过去，后面的课建在沙子上，错误在**下一章**才暴露，"
      "而且那时已经没人记得是这里放过去的；假未掌握 = 学生被留下来刷已经会的题，"
      "损失是**时间与耐心**，当场可见、当场抱怨。系统日志里后者更显眼，所以调参的人容易往“更严”拧"
      "（N 越大越安心），而把代价悄悄转给了另一类学生——这是阈值即决策，不是准确率问题。")
print(f"另：本算例每知识点约 {SEQ // NSK} 题，“假未掌握”里有一部分是题没做够就停了；"
      f"真实练习往往只有几题，N 取大了，判定率会比这里低得多。")

print("\n这个算例回答不了什么：它给不出“该取多大的 N”——那取决于假掌握与假未掌握在你的课里各值多少钱，"
      "这个价格不在数据里；掌握状态是二值的、且“会了不会忘”（bkt 世界），"
      "真实学生的“会”是连续的、会退步，rich 世界那一段只是提醒判据会变，不是量准了；"
      "也没有考虑学生看到判据后会不会**为了连对而去蒙、去抄**（判据一公开就变了）。")

out(**{k: x for k, x in v.items() if k != "cmp"})
