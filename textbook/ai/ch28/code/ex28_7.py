"""算例 28.7.1：冷启动与探索的代价（28.7 节）。

两件事：
  1. **一门新课要被曝光多少次，它的质量估计才可信？** 这是一道二项分布的题，
     可以直接算，而且答案大得出乎意料。
  2. **不探索、按固定比例探索、按不确定度探索，三种做法在总学完数上差多少？**

本算例把一批新课放进平台，跑若干轮。每轮每个用户 10 个推荐位，
推什么由三种做法各自决定；学完要等若干轮才看得到（见 `_ch28.DELAY_ROUNDS`），
所以**今天的探索，要到几周后才换得到信息**——这正是在线课程比电商难的地方。
"""
import math

import numpy as np

from _ch28 import (DELAY_ROUNDS, cold_start_platform, make_platform,
                   run_policy, se_binom)
from bookout import out

K = 10
ROUNDS = 30
N_NEW = 40                  # 新课数量
SEEDS = (0, 1, 2)
v = {"k": K, "rounds": ROUNDS, "n_new": N_NEW, "n_seeds": len(SEEDS),
     "delay_rounds": DELAY_ROUNDS}

# ================================ 一、要多少次曝光，质量估计才压得住
# 新课的“质量”就是它的学完率 p。曝光 n 次、点进去的有 n·q 次、学完的有 n·q·p 次，
# 所以**真正带来信息的是点击数，不是曝光数**。
P0 = make_platform(0)
q_bar = float(P0["p_click"].mean())            # 平均点击概率
p_bar = float(P0["p_done"].mean())             # 平均学完概率（给点击之后）
v["click_rate_bar"] = q_bar
v["done_rate_bar"] = p_bar
print(f"合成课程平台：平均点击概率 {q_bar:.3f}，点进去之后平均学完概率 {p_bar:.3f}")
print("\n要把学完率的标准误压到     需要点击数   折成曝光数（点击率 %.3f）" % q_bar)
for se_target in (0.10, 0.05, 0.03, 0.02, 0.01):
    n_click = math.ceil(p_bar * (1 - p_bar) / se_target ** 2)
    n_imp = math.ceil(n_click / q_bar)
    tag = f"{int(se_target * 100):02d}"
    v[f"need_clicks_se{tag}"] = n_click
    v[f"need_imps_se{tag}"] = n_imp
    print(f"{se_target:>18.2f}{n_click:>15d}{n_imp:>18d}")
v["se_after_100_imps"] = se_binom(p_bar, max(1, int(100 * q_bar)))
v["se_target_main"] = 0.05
assert v["need_imps_se05"] > 10 * K, "把标准误压到 0.05 要的曝光量不是一两张榜能给的"
print(f"**一门新课曝光 100 次，大约只换到 {int(100 * q_bar)} 次点击，"
      f"学完率的标准误还有 {v['se_after_100_imps']:.3f}**——"
      f"也就是说真实质量落在 ±{2 * v['se_after_100_imps']:.2f} 这么宽的区间里，"
      f"这时候下“这门课不行”的结论，是在掷硬币。"
      f"要压到 ±0.05，得有 {v['need_imps_se05']} 次曝光。")

# ================================ 二、三种做法比总学完数
POLICIES = [("greedy", "不探索（只吃当前估计）", 0.0)]
EPS_GRID = (0.005, 0.01, 0.02, 0.05, 0.10, 0.20, 0.40)
POLICIES += [("eps", f"固定比例探索 {e * 100:g}%", e) for e in EPS_GRID]
POLICIES += [("ucb", "按不确定度探索", 0.0)]

PLATFORMS = {sd: cold_start_platform(sd, n_new=N_NEW) for sd in SEEDS}
_P0, _n0 = PLATFORMS[SEEDS[0]]
_old = np.setdiff1d(np.arange(_P0["n_items"]), _n0)
v["new_quality_mean"] = float(_P0["quality"][_n0].mean())
v["old_quality_mean"] = float(_P0["quality"][_old].mean())
v["n_new_in_top20pct"] = int((_P0["quality"][_n0] > np.quantile(_P0["quality"], 0.8)).sum())
print(f"\n一批 {N_NEW} 门新课上线（改版之后做的，平均质量 {v['new_quality_mean']:.3f}，"
      f"老课 {v['old_quality_mean']:.3f}）；全平台质量前 20% 的课里有 "
      f"{v['n_new_in_top20pct']} 门是这批新课")
print(f"\n{ROUNDS} 轮、{len(SEEDS)} 个实例取平均（学完延迟 {DELAY_ROUNDS} 轮入账）")
print(f"{'做法':<22}{'总学完数':>10}{'相对不探索':>12}{'末 5 轮':>10}"
      f"{'新课曝光':>10}{'好新课被发现的比例':>18}")
res = {}
for pol, label, eps in POLICIES:
    tots, tails, curves, nimp, found = [], [], [], [], []
    for sd in SEEDS:
        P, new_items = PLATFORMS[sd]
        r = run_policy(P, new_items, pol, eps=eps, seed=sd, k=K, rounds=ROUNDS)
        tots.append(r["total"])
        tails.append(sum(r["per_round"][-5:]))
        curves.append(r["per_round"])
        nimp.append(r["new_imps"])
        found.append(r["good_new_found"] / max(r["n_good_new"], 1))
    key = f"eps{int(round(eps * 1000)):03d}" if pol == "eps" else pol
    res[key] = {"label": label, "total": float(np.mean(tots)),
                "tail": float(np.mean(tails)), "new_imps": float(np.mean(nimp)),
                "found": float(np.mean(found)),
                "curve": np.mean(np.array(curves), axis=0)}
v["policy_keys"] = list(res)
base = res["greedy"]["total"]
for key, r in res.items():
    v[f"total_{key}"] = r["total"]
    v[f"tail_{key}"] = r["tail"]
    v[f"rel_{key}"] = r["total"] / base
    v[f"curve_{key}"] = [float(x) for x in r["curve"]]
    v[f"newimps_{key}"] = r["new_imps"]
    v[f"found_{key}"] = r["found"]
    print(f"{r['label']:<22}{r['total']:10.0f}{r['total'] / base:12.3f}{r['tail']:10.0f}"
          f"{r['new_imps']:10.0f}{r['found']:18.2f}")

# ---------- 断言：探索值得做；但**“不探索最差”这句话被自己的输出推翻了**
v["worst_key"] = min(res, key=lambda k: res[k]["total"])
v["best_key"] = max(res, key=lambda k: res[k]["total"])
v["best_label"] = res[v["best_key"]]["label"]
v["worst_label"] = res[v["worst_key"]]["label"]
v["greedy_is_worst"] = bool(v["worst_key"] == "greedy")
base_found = res["greedy"]["found"]
v["greedy_found"] = base_found
v["best_gain_pct"] = (res[v["best_key"]]["total"] / base - 1) * 100
assert res[v["best_key"]]["total"] > base, "总得有一种探索比不探索强，否则这一节没得讲"
assert base_found == 0.0, "不探索时，好的新课一门都发现不了——这是冷启动的定义"
print(f"\n**不探索的代价是看不见的**：它的总学完数 {base:.0f} 看着不低，"
      f"可它给新课的曝光是 {res['greedy']['new_imps']:.0f} 次——"
      f"质量进前 20% 的新课，它**一门都没发现**（发现比例 {base_found:.2f}）。"
      f"最好的做法是“{v['best_label']}”，总学完数多 {v['best_gain_pct']:.1f}%。")

# **照实报**：原本打算写“不探索的总学完数最低”。不是。
assert not v["greedy_is_worst"], \
    "照实报：不探索不是最差的那一个——探索过头比不探索差得多"
v["worst_total"] = res[v["worst_key"]]["total"]
v["worst_vs_greedy_pct"] = (1 - v["worst_total"] / base) * 100
print(f"**照实报：原本以为“不探索”会垫底，不是。** 垫底的是“{v['worst_label']}”，"
      f"总学完数比不探索还少 {v['worst_vs_greedy_pct']:.0f}%。"
      f"探索是**有价格的**：每一个拿去探索的推荐位，都是一个本可以推已知好课的位子。"
      f"本平台 {ROUNDS} 轮里值得发现的东西只有 {N_NEW} 门课，"
      f"把四成位置拿去撒随机，赔的比赚的多得多。")

# ---------- 探索比例与总学完数的关系：最优比例在哪
eps_keys = [k for k in res if k.startswith("eps")]
eps_vals = [int(k[3:]) / 1000 for k in eps_keys]
eps_tot = [res[k]["total"] for k in eps_keys]
i_star = int(np.argmax(eps_tot))
v["eps_grid"] = [0.0] + eps_vals
v["eps_totals"] = [base] + [float(x) for x in eps_tot]
v["eps_star"] = float(eps_vals[i_star])
v["eps_star_total"] = float(eps_tot[i_star])
v["eps_star_gain_pct"] = (v["eps_star_total"] / base - 1) * 100
v["eps_interior_optimum"] = bool(0 < i_star < len(eps_vals) - 1)
assert v["eps_interior_optimum"], "最优探索比例要落在扫描区间内部，不然说明区间没扫够"
print("探索比例与总学完数：" + "、".join(f"{e * 100:g}%→{t:.0f}"
                                 for e, t in zip(v["eps_grid"], v["eps_totals"])))
print(f"**最优固定探索比例在 {v['eps_star'] * 100:g}%**（总学完数 {v['eps_star_total']:.0f}，"
      f"比不探索多 {v['eps_star_gain_pct']:.1f}%），两头都更差——是个内点最优，"
      f"而且这个最优值**很小**：10 个推荐位里连半个都不到。")

v["ucb_over_eps_pct"] = (res["ucb"]["total"] / v["eps_star_total"] - 1) * 100
v["ucb_newimps_ratio"] = res["ucb"]["new_imps"] / max(res[eps_keys[i_star]]["new_imps"], 1)
v["ucb_is_best"] = bool(v["best_key"] == "ucb")
print(f"**按不确定度探索比最好的固定比例还多 {v['ucb_over_eps_pct']:+.1f}%**，"
      f"而它花在新课上的曝光只有后者的 {v['ucb_newimps_ratio']:.2f} 倍——"
      f"它不是把位置平均撒给所有课，而是**只把位置给“还不知道好不好”的那几门**，"
      f"一旦问号变成句号就收手。"
      if v["ucb_is_best"] else
      f"**照实报**：按不确定度探索没有赢过最好的固定比例（{v['ucb_over_eps_pct']:+.1f}%）。")
assert v["ucb_is_best"], "按不确定度探索应当是三类做法里最好的那一个"

# ---------- 代价花在前面，收益落在后面
v["greedy_tail"] = res["greedy"]["tail"]
v["best_tail"] = res[v["best_key"]]["tail"]
v["tail_gain_pct"] = (v["best_tail"] / v["greedy_tail"] - 1) * 100
v["early_greedy"] = float(res["greedy"]["curve"][:5].sum())
v["early_best"] = float(res[v["best_key"]]["curve"][:5].sum())
v["early_cost_pct"] = (1 - v["early_best"] / v["early_greedy"]) * 100
print(f"\n**收益落在后面**：前 5 轮，最好的做法比不探索"
      f"{'少' if v['early_cost_pct'] > 0 else '多'}学完 {abs(v['early_cost_pct']):.1f}%；"
      f"末 5 轮多 {v['tail_gain_pct']:.0f}%。"
      f"加上学完本身要延迟 {DELAY_ROUNDS} 轮入账，"
      f"**一个只看本周数字的团队，永远会把探索砍掉**。")

print("\n这个算例回答不了什么：这里新课的真实质量是固定的，现实中课程会被改版、"
      "助教会换人，质量本身在动，那时“估准了”也会过期；"
      "本算例也没有算探索对用户的伤害——被推了一门烂课的人，下次可能根本不来了，"
      "这笔账本章的两层行为模型里没有。")

out(**v)
