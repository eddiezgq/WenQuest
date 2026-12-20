"""算例 28.1.1：先打赢“推最热门的”（28.1 节）。

一件事：**一个没有任何参数、没有任何个性化的流行度基线，不是闹着玩的对手。**

本算例在同一份日志、同一套划分口径（按时间划分，最后两轮当测试）上，把自己手写的
矩阵分解（交替最小二乘）和流行度基线放在一起比命中率与归一化折损累计增益；
然后把矩阵分解的**调参预算**一档一档调小——从随机搜 16 组降到只试 1 组——
看它从哪一档开始打不过基线。

全部用合成数据。公开数据集与论文里的数在 `tab28_1.py`，本算例一个都不引。
"""
import numpy as np

from _ch28 import (als_fit, als_scores, build_log, hit_rate, make_platform, ndcg,
                   popularity_scores, split_time, topk)
from bookout import out

K = 10                      # 推荐位 10 条
ROUNDS = 8                  # 日志攒 8 轮，最后 2 轮当测试
N_TEST_ROUNDS = 2
SEEDS = (0, 1)              # 两个平台实例，报平均，免得结论靠一个随机种子撑着
BUDGETS = (1, 2, 4, 8, 16)  # 调参预算：随机搜几组超参

v = {"k": K, "rounds": ROUNDS, "test_rounds": N_TEST_ROUNDS, "n_seeds": len(SEEDS),
     "budget_max": max(BUDGETS), "n_budgets": len(BUDGETS)}

# ---------- 超参搜索空间（矩阵分解；流行度基线**没有超参可调**，这正是它的便宜之处）
GRID = []
_g = np.random.default_rng(28101)
for _ in range(max(BUDGETS)):
    GRID.append({"d": int(_g.choice([2, 4, 8, 16, 32, 64])),
                 "reg": float(10 ** _g.uniform(-1.3, 0.7)),
                 "alpha": float(10 ** _g.uniform(0.0, 1.9)),
                 "iters": int(_g.choice([4, 6, 8, 10]))})
v["grid_d_min"], v["grid_d_max"] = min(c["d"] for c in GRID), max(c["d"] for c in GRID)

P0 = make_platform(SEEDS[0])
v["n_users"], v["n_items"], v["n_topics"] = P0["n_users"], P0["n_items"], P0["n_topics"]
print(f"合成课程平台：{v['n_users']} 个用户、{v['n_items']} 门课、{v['n_topics']} 个主题；"
      f"推荐位 {K} 条，日志 {ROUNDS} 轮，**按时间划分**，最后 {N_TEST_ROUNDS} 轮当测试")

# ---------- 一、跑：每个种子上，流行度基线一次，矩阵分解把 16 组超参全跑一遍
pop_hr, pop_nd = [], []
mf_hr = np.zeros((len(SEEDS), len(GRID)))
mf_nd = np.zeros((len(SEEDS), len(GRID)))
val_nd = np.zeros((len(SEEDS), len(GRID)))

for si, sd in enumerate(SEEDS):
    P = make_platform(sd)
    log = build_log(P, rounds=ROUNDS, k=K, seed=sd)
    tr, te = split_time(log["per_round"], N_TEST_ROUNDS)
    # 验证集：训练段的最后一轮（**选超参只许看它，不许看测试**）
    tr_in, val = split_time(log["per_round"][:-N_TEST_ROUNDS], 1)
    mask = tr > 0
    mask_in = tr_in > 0

    L = topk(popularity_scores(tr), K, mask=mask)
    pop_hr.append(hit_rate(L, te))
    pop_nd.append(ndcg(L, te))

    for ci, c in enumerate(GRID):
        U, V = als_fit(tr_in, d=c["d"], reg=c["reg"], alpha=c["alpha"],
                       iters=c["iters"], seed=sd)
        val_nd[si, ci] = ndcg(topk(als_scores(U, V), K, mask=mask_in), val)
        U, V = als_fit(tr, d=c["d"], reg=c["reg"], alpha=c["alpha"],
                       iters=c["iters"], seed=sd)
        Lm = topk(als_scores(U, V), K, mask=mask)
        mf_hr[si, ci] = hit_rate(Lm, te)
        mf_nd[si, ci] = ndcg(Lm, te)

v["pop_hr"] = float(np.mean(pop_hr))
v["pop_ndcg"] = float(np.mean(pop_nd))
v["mf_best_hr"] = float(np.mean([mf_hr[s].max() for s in range(len(SEEDS))]))
v["mf_best_ndcg"] = float(np.mean([mf_nd[s].max() for s in range(len(SEEDS))]))
v["mf_worst_hr"] = float(np.mean([mf_hr[s].min() for s in range(len(SEEDS))]))
v["mf_worst_ndcg"] = float(np.mean([mf_nd[s].min() for s in range(len(SEEDS))]))

print(f"\n同一套划分口径下（{len(SEEDS)} 个平台实例取平均）：")
print("方法                                     命中率@10   归一化折损累计增益@10")
print(f"{'流行度基线（无参数、无个性化）':<34}{v['pop_hr']:10.3f}{v['pop_ndcg']:18.3f}")
print(f"{'矩阵分解（16 组超参里最好的一组）':<32}{v['mf_best_hr']:10.3f}{v['mf_best_ndcg']:18.3f}")
print(f"{'矩阵分解（16 组里最差的一组）':<34}{v['mf_worst_hr']:10.3f}{v['mf_worst_ndcg']:18.3f}")

v["mf_gain_ndcg_pct"] = (v["mf_best_ndcg"] / v["pop_ndcg"] - 1) * 100
v["mf_gain_hr_pct"] = (v["mf_best_hr"] / v["pop_hr"] - 1) * 100
assert v["mf_best_ndcg"] > v["pop_ndcg"], "调好了的矩阵分解应当打得过基线，否则本节无从谈起"
print(f"**调好了**，矩阵分解比基线高 {v['mf_gain_ndcg_pct']:.0f}%（归一化折损累计增益）、"
      f"{v['mf_gain_hr_pct']:.0f}%（命中率）")

# ---------- 二、把调参预算一档一档调小
# 预算 b 的意思是“随机搜 b 组、按验证集挑最好的那一组”。到底搜中哪 b 组是碰运气，
# 所以这里**对所有可能的 b 组组合取平均**（随机抽 N_DRAW 次），而不是固定取前 b 组。
N_DRAW = 400
_dg = np.random.default_rng(28102)
print(f"\n调参预算（随机搜几组，{N_DRAW} 次抽样取平均）  命中率@10   增益@10   输给基线的比例")
curve_hr, curve_nd, beats = [], [], []
for b in BUDGETS:
    hs, ns = [], []
    for si in range(len(SEEDS)):
        for _ in range(N_DRAW):
            sub = _dg.choice(len(GRID), size=b, replace=False)
            pick = int(sub[np.argmax(val_nd[si, sub])])   # 只按验证集挑，挑完就用
            hs.append(mf_hr[si, pick])
            ns.append(mf_nd[si, pick])
    curve_hr.append(float(np.mean(hs)))
    curve_nd.append(float(np.mean(ns)))
    lose = float(np.mean(np.asarray(ns) <= v["pop_ndcg"])) * 100    # 这一档下输给基线的比例
    beats.append(lose)
    v[f"mf_hr_b{b}"] = curve_hr[-1]
    v[f"mf_ndcg_b{b}"] = curve_nd[-1]
    v[f"mf_lose_pct_b{b}"] = lose
    print(f"{b:>14}{curve_hr[-1]:23.3f}{curve_nd[-1]:12.3f}{lose:14.0f}%")
print(f"{'流行度基线':>12}{v['pop_hr']:25.3f}{v['pop_ndcg']:12.3f}{'  —':>12}")

v["budgets"] = list(BUDGETS)
# **本节要讲的那件事**：存在合理的超参设置，基线不输——而且小预算下有很大概率正好撞上
v["n_cfg_lose"] = int(np.mean([(mf_nd[s] <= v["pop_ndcg"]).sum() for s in range(len(SEEDS))]))
v["cfg_lose_pct"] = v["n_cfg_lose"] / len(GRID) * 100
v["lose_pct_b1"] = v["mf_lose_pct_b1"]
assert v["n_cfg_lose"] >= 1, "必须存在合理的超参设置让基线不输——这正是 28.1 节要讲的事"
assert v["lose_pct_b1"] >= 20.0, "只试一组超参时，输给基线的概率不应当是个小数目"
print(f"**{len(GRID)} 组超参里有 {v['n_cfg_lose']} 组（{v['cfg_lose_pct']:.0f}%）打不过基线**；"
      f"只试 1 组时有 {v['lose_pct_b1']:.0f}% 的概率输给它，试 {max(BUDGETS)} 组才降到 "
      f"{v[f'mf_lose_pct_b{max(BUDGETS)}']:.0f}%")

# ---------- 三、代价：16 组超参的训练次数与基线的训练次数
v["mf_fits_per_seed"] = 2 * len(GRID)
v["pop_fits_per_seed"] = 1
v["fit_ratio"] = v["mf_fits_per_seed"] / v["pop_fits_per_seed"]
v["spread_ndcg"] = float(np.mean([mf_nd[s].max() - mf_nd[s].min() for s in range(len(SEEDS))]))
v["spread_over_gain"] = v["spread_ndcg"] / (v["mf_best_ndcg"] - v["pop_ndcg"])
print(f"\n代价：矩阵分解每个实例要训 {v['mf_fits_per_seed']} 次（选参 {len(GRID)} + 重训 {len(GRID)}），"
      f"基线 {v['pop_fits_per_seed']} 次（而且那一次只是求个列和）")
print(f"**超参之间的成绩差 {v['spread_ndcg']:.3f}，是它战胜基线那点优势"
      f"（{v['mf_best_ndcg'] - v['pop_ndcg']:.3f}）的 {v['spread_over_gain']:.1f} 倍**——"
      f"所以“某新方法打赢了基线”这句话，不写清楚两边各调了多少，等于没说")

print("\n这个算例回答不了什么：这里的“打赢”只在本合成平台的这套日志上成立；"
      "真实日志的曝光机制、物品数量级、用户活跃度分布都与此不同。"
      "它也没有回答“打赢了离线指标之后在线会不会更好”——那是算例 28.2 的事。")

out(**v)
