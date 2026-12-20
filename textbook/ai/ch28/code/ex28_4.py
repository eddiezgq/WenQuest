"""算例 28.4.1：三种划分口径，同一个模型三个数（28.4 节）。

一件事：**同一份日志、同一个模型、同一个指标，只因为训练集与测试集是怎么切开的，
成绩能差一倍以上。所以“命中率 0.7”这句话不写划分口径，等于没写。**

三种切法（全书第八次露面）：
  * **随机划分**：所有交互混在一起随机抽 25% 当测试——时间顺序被打乱了，
    测试集里的事和训练集里的事可以是同一天、甚至“未来的事教会了过去的模型”；
  * **按时间划分**：最后两轮当测试——预测的是“**以后**”；
  * **按用户划分**：25% 的用户整个拿去做测试，他们在训练集里一条记录都没有——
    预测的是“**没见过的人**”，也就是冷启动。

本算例还把矩阵分解与流行度基线在三种口径下都跑一遍：**换一种切法，谁输谁赢都会换**。
"""
import numpy as np

from _ch28 import (als_fit, als_scores, build_log, hit_rate, make_platform, ndcg,
                   popularity_scores, split_random, split_time, split_user, topk)
from bookout import out

K = 10
ROUNDS = 8
SEEDS = (0, 1, 2)
D, ITERS, REG, ALPHA = 8, 8, 0.3, 18.0        # 超参固定（算例 28.1 里调好的那一档）
v = {"k": K, "rounds": ROUNDS, "n_seeds": len(SEEDS), "d": D, "iters": ITERS,
     "reg": REG, "alpha": ALPHA, "test_frac": 0.25, "test_rounds": 2}

SPLITS = ("random", "time", "user")
NAME = {"random": "随机划分", "time": "按时间划分", "user": "按用户划分"}
acc = {s: {"mf_hr": [], "mf_nd": [], "pop_hr": [], "pop_nd": [], "n_test_u": [],
           "n_test_i": []} for s in SPLITS}

for sd in SEEDS:
    P = make_platform(sd)
    log = build_log(P, rounds=ROUNDS, k=K, seed=sd)
    if sd == SEEDS[0]:
        v["n_users"], v["n_items"] = P["n_users"], P["n_items"]
        v["n_interactions"] = int((log["clicks"] > 0).sum())
    cuts = {"random": split_random(log["per_round"], 0.25, sd),
            "time": split_time(log["per_round"], 2),
            "user": split_user(log["per_round"], 0.25, sd)}
    for s, (tr, te) in cuts.items():
        mask = tr > 0
        U, V = als_fit(tr, d=D, reg=REG, alpha=ALPHA, iters=ITERS, seed=sd)
        Lm = topk(als_scores(U, V), K, mask=mask)
        Lp = topk(popularity_scores(tr), K, mask=mask)
        acc[s]["mf_hr"].append(hit_rate(Lm, te))
        acc[s]["mf_nd"].append(ndcg(Lm, te))
        acc[s]["pop_hr"].append(hit_rate(Lp, te))
        acc[s]["pop_nd"].append(ndcg(Lp, te))
        acc[s]["n_test_u"].append(sum(1 for t in te if t))
        acc[s]["n_test_i"].append(sum(len(t) for t in te))

print(f"合成课程平台：{v['n_users']} 个用户、{v['n_items']} 门课，日志 {ROUNDS} 轮、"
      f"{v['n_interactions']} 对有过点击的“用户—课程”；模型固定为矩阵分解 d={D}、"
      f"reg={REG}、α={ALPHA:.0f}、{ITERS} 轮交替；{len(SEEDS)} 个实例取平均")
print("\n划分口径        测试用户数  测试正样本  矩阵分解命中率@10  增益@10   基线命中率@10  基线增益@10")
for s in SPLITS:
    for key in acc[s]:
        v[f"{key}_{s}"] = float(np.mean(acc[s][key]))
    print(f"{NAME[s]:<14}{v[f'n_test_u_{s}']:10.0f}{v[f'n_test_i_{s}']:12.0f}"
          f"{v[f'mf_hr_{s}']:16.3f}{v[f'mf_nd_{s}']:11.3f}"
          f"{v[f'pop_hr_{s}']:15.3f}{v[f'pop_nd_{s}']:13.3f}")

# ---------- 断言：三个数明显不同，且随机划分最乐观
hrs = {s: v[f"mf_hr_{s}"] for s in SPLITS}
nds = {s: v[f"mf_nd_{s}"] for s in SPLITS}
v["hr_max_split"] = max(hrs, key=hrs.get)
v["hr_min_split"] = min(hrs, key=hrs.get)
v["hr_spread"] = max(hrs.values()) - min(hrs.values())
v["hr_ratio"] = max(hrs.values()) / min(hrs.values())
v["nd_ratio"] = max(nds.values()) / min(nds.values())
assert v["hr_spread"] > 0.10, "三种口径的命中率要明显不同，否则这一节没得讲"
print(f"\n**同一个模型，三个数**：命中率从 {min(hrs.values()):.3f}（{NAME[v['hr_min_split']]}）"
      f"到 {max(hrs.values()):.3f}（{NAME[v['hr_max_split']]}），差 {v['hr_spread']:.3f}、"
      f"{v['hr_ratio']:.2f} 倍；归一化折损累计增益差 {v['nd_ratio']:.2f} 倍")

v["random_is_most_optimistic_hr"] = bool(v["hr_max_split"] == "random")
v["random_is_most_optimistic_ndcg"] = bool(max(nds, key=nds.get) == "random")
if v["random_is_most_optimistic_hr"]:
    v["random_over_time_pct"] = (v["mf_hr_random"] / v["mf_hr_time"] - 1) * 100
    print(f"**随机划分最乐观**：比按时间划分高 {v['random_over_time_pct']:.0f}%"
          f"（命中率 {v['mf_hr_random']:.3f} 对 {v['mf_hr_time']:.3f}）——"
          f"它让模型见过“同一段时间里发生的别的事”，而上线以后没有这个便利")
else:
    print(f"**照实报：随机划分不是最乐观的那一个**，最乐观的是{NAME[v['hr_max_split']]}"
          f"（{max(hrs.values()):.3f}）；原因见下面按用户划分那一段")

# ---------- 按用户划分为什么那么怪：命中率高、增益低
v["user_hr_over_time"] = v["mf_hr_user"] / v["mf_hr_time"]
v["user_nd_over_time"] = v["mf_nd_user"] / v["mf_nd_time"]
v["user_test_items_per_user"] = v["n_test_i_user"] / max(v["n_test_u_user"], 1)
v["time_test_items_per_user"] = v["n_test_i_time"] / max(v["n_test_u_time"], 1)
v["pop_user_hr_over_time"] = v["pop_hr_user"] / v["pop_hr_time"]
print(f"\n**按用户划分这一列最要小心，它把两个方法拉向相反的方向**："
      f"测试用户在训练集里一条记录都没有，矩阵分解连个用户向量都没有，"
      f"归一化折损累计增益塌到 {v['mf_nd_user']:.3f}（只有按时间划分的 "
      f"{v['user_nd_over_time']:.2f} 倍）；而流行度基线反倒冲到命中率 {v['pop_hr_user']:.3f}、"
      f"增益 {v['pop_nd_user']:.3f}，是它在按时间划分下的 {v['pop_user_hr_over_time']:.2f} 倍。")
print(f"为什么基线会变好：这一列的测试用户每人有 {v['user_test_items_per_user']:.1f} 个正样本，"
      f"按时间划分只有 {v['time_test_items_per_user']:.1f} 个——"
      f"**正样本一多，一张不分人的热门榜几乎必中，这不是基线变聪明了，是测试集换了**。"
      f"两个指标打架的时候，先去看两边的测试集是不是一回事。")
assert v["mf_nd_user"] == min(nds.values()), "冷启动用户上，矩阵分解的增益应当是三种口径里最低的"
assert v["pop_hr_user"] > v["pop_hr_time"], "同一个基线在按用户划分下反而更高——测试集变了"

# ---------- 换一种切法，谁输谁赢都会换
print("\n谁赢：")
flip = 0
for s in SPLITS:
    win = "矩阵分解" if v[f"mf_nd_{s}"] > v[f"pop_nd_{s}"] else "**流行度基线**"
    v[f"mf_wins_{s}"] = bool(v[f"mf_nd_{s}"] > v[f"pop_nd_{s}"])
    v[f"mf_over_pop_{s}"] = v[f"mf_nd_{s}"] / v[f"pop_nd_{s}"]
    flip += 0 if v[f"mf_wins_{s}"] else 1
    print(f"  {NAME[s]:<10}{win}赢，增益之比 {v[f'mf_over_pop_{s}']:.2f}")
v["n_splits_pop_wins"] = flip
if flip:
    print(f"**{flip} 种口径下基线赢**——同一份日志、同一个模型，换个切法结论就反过来了")
else:
    print("三种口径下矩阵分解都赢；但它赢的**幅度**在三种口径下差 "
          f"{max(v[f'mf_over_pop_{s}'] for s in SPLITS) / min(v[f'mf_over_pop_{s}'] for s in SPLITS):.2f} 倍")

print("\n这个算例回答不了什么：三种口径里没有一种等于“上线以后会怎样”——"
      "上线面对的是新用户、新课程、而且推荐本身会改变用户下一步点什么，"
      "这三件事任何离线划分都模拟不了。离线划分只决定你**少骗自己多少**。")

out(**v)
