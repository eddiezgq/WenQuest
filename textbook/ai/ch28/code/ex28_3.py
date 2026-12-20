"""算例 28.3.1：反馈回路——推荐系统自己制造自己的训练数据（28.3 节）。

一件事：**不加探索，回路会把目录越推越窄，而一门起步没被曝光的好课永远出不来。**

跑若干轮“推荐 → 曝光 → 收数据 → 再训练”：每一轮用累计的点击重训矩阵分解，
推 10 条，收这一轮的点击，再进下一轮。每轮记三个数：
  * **覆盖率**：这一轮全平台的推荐位一共露出过多少比例的课；
  * **曝光基尼系数**：曝光分配有多不平均（0 = 人人有份，1 = 全被一门课占了）；
  * **一门高质量但起步没被曝光的课的排名**：它在模型心里排第几。

再把“留 20% 的位置随机探索”这一条开关打开，同样跑一遍，两条曲线并排看。

学完数据在本回路里**延迟三轮才看得到**（见 `_ch28.DELAY_ROUNDS`），
所以再训练一直只用点击——这正是真实平台的处境，也是回路收窄的直接原因。
"""
import numpy as np

from _ch28 import DELAY_ROUNDS, build_log, closed_loop, gini, make_platform
from bookout import out

K = 10
ROUNDS = 8
SEED = 3
v = {"k": K, "rounds": ROUNDS, "delay_rounds": DELAY_ROUNDS, "explore_frac": 0.2}

P = make_platform(SEED)
v["n_users"], v["n_items"] = P["n_users"], P["n_items"]
warm = build_log(P, rounds=4, k=K, seed=SEED)
v["warm_rounds"] = warm["rounds"]

# ---------- 挑出“那门好课”：开局一次曝光都没有，但平均学完概率排在最前面
never = np.flatnonzero(warm["exposure"].sum(axis=0) == 0)
v["n_never_exposed"] = int(never.size)
mean_done = P["p_done"].mean(axis=0)
watch = int(never[np.argmax(mean_done[never])])
v["watch_item"] = watch
v["watch_quality"] = float(P["quality"][watch])
v["watch_appeal"] = float(P["appeal"][watch])
v["watch_mean_done"] = float(mean_done[watch])
v["watch_quality_rank"] = int((P["quality"] > P["quality"][watch]).sum()) + 1
v["watch_done_rank"] = int((mean_done > mean_done[watch]).sum()) + 1
v["warm_gini"] = gini(warm["exposure"].sum(axis=0))
v["warm_coverage"] = float((warm["exposure"].sum(axis=0) > 0).mean())

print(f"合成课程平台：{v['n_users']} 个用户、{v['n_items']} 门课；开局先用上一版策略跑 "
      f"{warm['rounds']} 轮攒日志，覆盖率 {v['warm_coverage']:.2f}、基尼系数 {v['warm_gini']:.3f}")
print(f"开局一次都没被曝光的课有 {v['n_never_exposed']} 门。**盯住其中最好的那一门**："
      f"第 {watch} 号，真实质量 {v['watch_quality']:.3f}（全平台第 {v['watch_quality_rank']} "
      f"/ {v['n_items']}），平均学完概率 {v['watch_mean_done']:.3f}（第 {v['watch_done_rank']} 名），"
      f"可是标题吸引力只有 {v['watch_appeal']:.3f}")

# ---------- 两种做法各跑一遍
runs = {}
for tag, ex in (("exploit", 0.0), ("explore", 0.2)):
    runs[tag] = closed_loop(P, rounds=ROUNDS, k=K, seed=SEED, explore=ex,
                            warm=warm, watch=watch)

print(f"\n{'轮次':<6}{'覆盖率(纯吃老本)':>16}{'基尼(纯吃老本)':>15}{'好课排名':>10}"
      f"{'覆盖率(留20%探索)':>18}{'基尼(留20%探索)':>16}{'好课排名':>10}")
for t in range(ROUNDS):
    a, b = runs["exploit"], runs["explore"]
    print(f"{t + 1:<6}{a['coverage'][t]:16.3f}{a['gini'][t]:15.3f}{a['watch_rank'][t]:10d}"
          f"{b['coverage'][t]:18.3f}{b['gini'][t]:16.3f}{b['watch_rank'][t]:10d}")

for tag in runs:
    r = runs[tag]
    v[f"cov_first_{tag}"] = float(r["coverage"][0])
    v[f"cov_last_{tag}"] = float(r["coverage"][-1])
    v[f"gini_first_{tag}"] = float(r["gini"][0])
    v[f"gini_last_{tag}"] = float(r["gini"][-1])
    v[f"ent_first_{tag}"] = float(r["entropy"][0])
    v[f"ent_last_{tag}"] = float(r["entropy"][-1])
    v[f"rank_first_{tag}"] = int(r["watch_rank"][0])
    v[f"rank_last_{tag}"] = int(r["watch_rank"][-1])
    v[f"dones_total_{tag}"] = int(sum(r["n_dones"]))
    v[f"ctr_last_{tag}"] = float(r["ctr"][-1])
    v[f"cov_curve_{tag}"] = [float(x) for x in r["coverage"]]
    v[f"gini_curve_{tag}"] = [float(x) for x in r["gini"]]
    v[f"rank_curve_{tag}"] = [int(x) for x in r["watch_rank"]]

# ---------- 断言一：纯吃老本时，覆盖率下降、基尼系数上升
v["cov_drop_pct"] = (1 - v["cov_last_exploit"] / v["cov_first_exploit"]) * 100
v["gini_rise"] = v["gini_last_exploit"] - v["gini_first_exploit"]
assert v["cov_last_exploit"] < v["cov_first_exploit"], "纯吃老本时覆盖率应当随轮次下降"
assert v["gini_last_exploit"] > v["gini_first_exploit"], "曝光基尼系数应当随轮次上升"
print(f"\n**纯吃老本**：覆盖率从 {v['cov_first_exploit']:.3f} 掉到 "
      f"{v['cov_last_exploit']:.3f}（降 {v['cov_drop_pct']:.0f}%），"
      f"曝光基尼系数从 {v['gini_first_exploit']:.3f} 升到 {v['gini_last_exploit']:.3f}"
      f"（＋{v['gini_rise']:.3f}），熵从 {v['ent_first_exploit']:.2f} 比特降到 "
      f"{v['ent_last_exploit']:.2f} 比特——三把尺子一个方向")

# ---------- 断言二：那门好课的排名在没有探索时一路下沉
v["rank_worsened"] = bool(v["rank_last_exploit"] > v["rank_first_exploit"])
v["rank_drop"] = v["rank_last_exploit"] - v["rank_first_exploit"]
print(f"**那门好课**：纯吃老本时排名从第 {v['rank_first_exploit']} 名走到第 "
      f"{v['rank_last_exploit']} 名（{'下沉' if v['rank_drop'] > 0 else '上浮'} "
      f"{abs(v['rank_drop'])} 名）；留 20% 探索时从第 {v['rank_first_explore']} 名走到第 "
      f"{v['rank_last_explore']} 名")
assert v["rank_last_exploit"] > v["n_items"] * 0.5, \
    "没有探索时，那门好课应当一直压在后半段出不来"
# **照实写**：它不是“一路下沉”，是**一开始就在底部，然后再也不动**——
# 模型对一门没有任何点击记录的课只会给同一个（最低的那一档）分，连下沉的余地都没有。
v["rank_stuck"] = bool(abs(v["rank_drop"]) <= 3)
if v["rank_stuck"]:
    print(f"**照实报**：它不是一路下沉，是**从第一轮起就钉在第 {v['rank_first_exploit']} 名附近"
          f"再也不动**（{ROUNDS} 轮只动了 {abs(v['rank_drop'])} 名）。没有点击记录的课，"
          f"矩阵分解给它的向量一直是零附近的初值——**不是它被排挤下去，是它从来没进过这场比赛**。")
assert v["rank_last_explore"] < v["rank_last_exploit"], \
    "留了探索位，那门好课应当比纯吃老本时靠前"
v["rank_gain"] = v["rank_last_exploit"] - v["rank_last_explore"]
print(f"**探索位把它往前拉了 {v['rank_gain']} 名**——它的质量一直是第 "
      f"{v['watch_quality_rank']} 名，变的只是有没有人看见过它")

# ---------- 代价：探索位要付的那一笔
v["cov_gain"] = v["cov_last_explore"] - v["cov_last_exploit"]
v["gini_gain"] = v["gini_last_exploit"] - v["gini_last_explore"]
v["ctr_cost_pct"] = (1 - v["ctr_last_explore"] / v["ctr_last_exploit"]) * 100
v["dones_gain_pct"] = (v["dones_total_explore"] / v["dones_total_exploit"] - 1) * 100
print(f"\n探索的代价与回报：末轮覆盖率高 {v['cov_gain']:.3f}、基尼系数低 {v['gini_gain']:.3f}，"
      f"代价是末轮点击率低 {v['ctr_cost_pct']:.0f}%；"
      f"{ROUNDS} 轮总学完数{'多' if v['dones_gain_pct'] >= 0 else '**少**'} "
      f"{abs(v['dones_gain_pct']):.0f}%")
if v["dones_gain_pct"] < 0:
    print("**照实报**：在本平台这 8 轮里，20% 的随机探索并没有把总学完数换回来——"
          "随机探索是最笨的那种探索，它把位置平均撒给所有课，包括大量确实不好的课。"
          "算例 28.7 会比按不确定度探索，那一种才换得回来。")

print("\n这个算例回答不了什么：真实平台的回路里还有编辑运营、搜索、外部流量在不断注入新曝光，"
      "不会像这里收得这么干净；本算例也只跑了 8 轮、200 门课，"
      "目录大一个量级时坍缩的速度与形状都要重算。")

out(**v)
