"""算例 28.6.1：重排的代价——多样性约束让点击降多少、覆盖升多少（28.6 节）。

一件事：**多样性约束买到的覆盖率是用点击率换的，这个兑换率一路在变；
而“学完率在中间某一档最高”这件事，要算出来才知道成不成立。**

做法：先用矩阵分解排一张长候选（40 条），再按“**同一主题最多 c 条**”从上往下挑满 10 条，
c 从 10（等于不约束）一路扫到 1（最严）。每一档都真的推出去、真的采样点击与学完，报三件事：
点击率、覆盖率、学完率。

重排是推荐系统里最后那一道闸，也是唯一一处“业务规矩”能直接写进排序的地方——
所以它的代价必须算清楚，不能靠“多样性总是好的”这种话过去。
"""
import numpy as np

from _ch28 import (als_fit, als_scores, build_log, coverage, entropy_bits, expose,
                   gini, make_platform, rerank_diversity, topk)
from bookout import out

K = 10
L_CAND = 40                 # 长候选 40 条，重排从里面挑
ROUNDS = 8
SEEDS = (0, 1, 2, 3)
D, ITERS, REG, ALPHA = 8, 8, 0.3, 18.0
CAPS = (10, 8, 6, 5, 4, 3, 2, 1)
v = {"k": K, "n_cand": L_CAND, "rounds": ROUNDS, "n_seeds": len(SEEDS),
     "caps": list(CAPS), "d": D}

runs = {c: {"ctr": [], "done": [], "cov": [], "gini": [], "ent": [], "topics": [],
            "n_done": []} for c in CAPS}
for sd in SEEDS:
    P = make_platform(sd)
    log = build_log(P, rounds=ROUNDS, k=K, seed=sd)
    U, V = als_fit(log["clicks"], d=D, reg=REG, alpha=ALPHA, iters=ITERS, seed=sd)
    S = als_scores(U, V)
    cand = topk(S, L_CAND)
    if sd == SEEDS[0]:
        v["n_users"], v["n_items"], v["n_topics"] = P["n_users"], P["n_items"], P["n_topics"]
    for c in CAPS:
        lists = rerank_diversity(cand, P["item_main"], K, c)
        r = expose(P, lists, np.random.default_rng(sd + 2806))
        runs[c]["ctr"].append(r["ctr"])
        runs[c]["done"].append(r["done_rate"])
        runs[c]["n_done"].append(r["n_dones"])
        runs[c]["cov"].append(coverage(lists, P["n_items"]))
        e = r["exposure"].sum(axis=0)
        runs[c]["gini"].append(gini(e))
        runs[c]["ent"].append(entropy_bits(e))
        # 一张榜里平均出现几个不同主题
        runs[c]["topics"].append(float(np.mean([len(set(P["item_main"][row]))
                                                for row in lists])))

print(f"合成课程平台：{v['n_users']} 个用户、{v['n_items']} 门课、{v['n_topics']} 个主题；"
      f"长候选 {L_CAND} 条，推荐位 {K} 条，{len(SEEDS)} 个实例取平均")
print("\n同主题上限 c   榜上主题数   点击率    相对不约束   覆盖率    相对不约束   学完率    总学完")
base = {m: float(np.mean(runs[CAPS[0]][m])) for m in ("ctr", "cov", "done", "n_done")}
for c in CAPS:
    for m in runs[c]:
        v[f"{m}_c{c}"] = float(np.mean(runs[c][m]))
    print(f"{c:>11}{v[f'topics_c{c}']:12.2f}{v[f'ctr_c{c}']:10.4f}"
          f"{v[f'ctr_c{c}'] / base['ctr']:13.3f}{v[f'cov_c{c}']:11.3f}"
          f"{v[f'cov_c{c}'] / base['cov']:13.3f}{v[f'done_c{c}']:10.4f}"
          f"{v[f'n_done_c{c}']:10.0f}")

# ---------- 断言一：点击率与**榜内多样性**此消彼长
ctrs = np.array([v[f"ctr_c{c}"] for c in CAPS])
covs = np.array([v[f"cov_c{c}"] for c in CAPS])
dones = np.array([v[f"done_c{c}"] for c in CAPS])
tops = np.array([v[f"topics_c{c}"] for c in CAPS])
ginis = np.array([v[f"gini_c{c}"] for c in CAPS])
v["corr_ctr_topics"] = float(np.corrcoef(ctrs, tops)[0, 1])
v["corr_ctr_cov"] = float(np.corrcoef(ctrs, covs)[0, 1])
v["ctr_drop_pct"] = (1 - ctrs[-1] / ctrs[0]) * 100
v["topics_gain_pct"] = (tops[-1] / tops[0] - 1) * 100
assert v["corr_ctr_topics"] < -0.85, "榜内主题数一多，点击率必然降——这是重排真正的代价"
print(f"\n**代价是真的**：榜内主题数与点击率的相关系数 {v['corr_ctr_topics']:+.3f}；"
      f"从不约束收到最严（c=1），榜上主题数从 {tops[0]:.2f} 升到 {tops[-1]:.2f}"
      f"（＋{v['topics_gain_pct']:.0f}%），点击率降 {v['ctr_drop_pct']:.0f}%")

# ---------- **一条被自己的输出推翻的结论，照实写**：覆盖率不但没升，还降了
v["cov_change_pct"] = (covs[-1] / covs[0] - 1) * 100
v["gini_change"] = ginis[-1] - ginis[0]
v["cov_went_up"] = bool(covs[-1] > covs[0])
assert not v["cov_went_up"], \
    "照实报：榜内多样性约束收紧时，全平台覆盖率**反而下降**——与“此消彼长”的预期相反"
assert v["corr_ctr_cov"] > 0.5, "点击率与覆盖率在本平台上是同向走的，不是此消彼长"
v["cov_min"] = float(covs.min())
v["cov_min_cap"] = int(CAPS[int(np.argmin(covs))])
print(f"**照实报：预期里的“点击率降、覆盖率升”没有出现。** 覆盖率从 {covs[0]:.3f} "
      f"降到 {covs[-1]:.3f}（{v['cov_change_pct']:+.0f}%，最低 {v['cov_min']:.3f} 在 "
      f"c={v['cov_min_cap']}），曝光基尼系数从 {ginis[0]:.3f} 升到 {ginis[-1]:.3f}"
      f"（{v['gini_change']:+.3f}）——两把尺子都说**目录被推得更窄了**，"
      f"而点击率与覆盖率的相关系数是 {v['corr_ctr_cov']:+.3f}，同向。")
print("为什么：**“一张榜里主题多”和“全平台露出的课多”是两件事**。"
      "不加约束时，每个用户的前十条都落在他自己偏好的那两三个主题里，"
      "一千个人加起来反而铺得开；一加约束，人人都被迫去凑那八个主题，"
      "而每个主题里排在最前面的就那么几门课，于是**全平台一起挤向同一批课**。"
      "榜内多样性（individual diversity）要的是用户这一张榜，"
      "**目录多样性（aggregate diversity）要的是全平台这一本账，约束错地方就买不到。**")

# ---------- 买得到目录多样性的那一种约束：按全局曝光降权
LAMS = (0.0, 0.1, 0.25, 0.5, 0.75, 1.0, 2.0)
v["lams"] = list(LAMS)
pen = {l: {"ctr": [], "cov": [], "done": [], "gini": []} for l in LAMS}
for sd in SEEDS:
    P = make_platform(sd)
    log = build_log(P, rounds=ROUNDS, k=K, seed=sd)
    U, V = als_fit(log["clicks"], d=D, reg=REG, alpha=ALPHA, iters=ITERS, seed=sd)
    S = als_scores(U, V)
    S = (S - S.mean()) / S.std()
    hot = np.log1p(log["exposure"].sum(axis=0))
    hot = (hot - hot.mean()) / hot.std()
    for l in LAMS:
        lists = topk(S - l * hot[None, :], K)
        r = expose(P, lists, np.random.default_rng(sd + 2816))
        pen[l]["ctr"].append(r["ctr"])
        pen[l]["cov"].append(coverage(lists, P["n_items"]))
        pen[l]["done"].append(r["done_rate"])
        pen[l]["gini"].append(gini(r["exposure"].sum(axis=0)))

print("\n换一种约束：不限主题，改**按全局曝光降权**（分数 − λ×log(1+历史曝光)，两者都已标准化）")
print("     λ      点击率    覆盖率    曝光基尼    学完率")
for l in LAMS:
    for m in pen[l]:
        v[f"pen_{m}_l{l}"] = float(np.mean(pen[l][m]))
    print(f"{l:>6.2f}{v[f'pen_ctr_l{l}']:11.4f}{v[f'pen_cov_l{l}']:10.3f}"
          f"{v[f'pen_gini_l{l}']:11.3f}{v[f'pen_done_l{l}']:10.4f}")
pc = np.array([v[f"pen_cov_l{l}"] for l in LAMS])
pt = np.array([v[f"pen_ctr_l{l}"] for l in LAMS])
pdn = np.array([v[f"pen_done_l{l}"] for l in LAMS])
pg = np.array([v[f"pen_gini_l{l}"] for l in LAMS])

# **第二条被输出推翻的预期**：温和的降权是免费的——覆盖率、点击率、学完率一起涨
i_best = int(np.argmax(pdn))
v["pen_best_lam"] = float(LAMS[i_best])
v["pen_best_cov_gain_pct"] = (pc[i_best] / pc[0] - 1) * 100
v["pen_best_ctr_gain_pct"] = (pt[i_best] / pt[0] - 1) * 100
v["pen_best_done_gain_pct"] = (pdn[i_best] / pdn[0] - 1) * 100
v["pen_best_gini_drop"] = float(pg[0] - pg[i_best])
v["pen_free_lunch"] = bool(pc[i_best] > pc[0] and pt[i_best] >= pt[0])
assert v["pen_free_lunch"], \
    "温和的曝光降权在本平台上不要钱：覆盖率与点击率一起涨——照实报"
print(f"**照实报：温和的那几档不要钱。** λ = {v['pen_best_lam']:g} 时覆盖率升 "
      f"{v['pen_best_cov_gain_pct']:.0f}%、曝光基尼系数降 {v['pen_best_gini_drop']:.3f}，"
      f"而点击率还**涨** {v['pen_best_ctr_gain_pct']:.0f}%、学完率涨 "
      f"{v['pen_best_done_gain_pct']:.0f}%。原因不神秘：**排序模型是在一份被流行度压偏的"
      f"日志上训出来的**（算例 28.3 的回路），把这份偏差扣掉一点，它反而排得更准。"
      f"所以“多样性必然要用点击去换”这句话，在模型本身有偏的时候是不对的。")

# 过了那个点，三样一起塌
i_worst = len(LAMS) - 1
v["pen_max_lam"] = float(LAMS[i_worst])
v["pen_max_cov_change_pct"] = (pc[i_worst] / pc[0] - 1) * 100
v["pen_max_ctr_drop_pct"] = (1 - pt[i_worst] / pt[0]) * 100
assert pc[i_worst] < pc[0] and pt[i_worst] < pt[0], "压过头时覆盖率与点击率要一起塌"
print(f"**但只有这几档不要钱。** λ 加到 {v['pen_max_lam']:g}，点击率降 "
      f"{v['pen_max_ctr_drop_pct']:.0f}%，覆盖率也跟着塌到 {pc[i_worst]:.3f}"
      f"（{v['pen_max_cov_change_pct']:+.0f}%）、基尼系数升到 {pg[i_worst]:.3f}——"
      f"因为降权一大，所有用户都被推去同一批没人看过的冷门课，**榜单又变成了同一张**。")

# 过了甜点之后的兑换率
after = [i for i in range(i_best + 1, len(LAMS)) if pc[i] < pc[i_best]]
i_aft = after[0] if after else i_worst
v["pen_after_lam"] = float(LAMS[i_aft])
v["pen_after_ctr_drop_pct"] = (1 - pt[i_aft] / pt[i_best]) * 100
v["pen_after_cov_drop_pct"] = (1 - pc[i_aft] / pc[i_best]) * 100
print(f"甜点之后每一档都在赔：从 λ = {v['pen_best_lam']:g} 到 λ = {v['pen_after_lam']:g}，"
      f"点击率降 {v['pen_after_ctr_drop_pct']:.0f}%、覆盖率也不再涨"
      f"（{-v['pen_after_cov_drop_pct']:+.1f}%）——**两头都不讨好**。"
      f"所以重排参数要扫，不能拍脑袋定。")

print("\n这个算例回答不了什么：这里的“多样性”只按一个主题标签算，"
      "真实平台还要管作者、难度、语言、时长的多样性，几把尺子常常互相打架；"
      "本算例也只看一次曝光，看不到“今天多样一点，下个月回访率高不高”——"
      "而那才是多样性真正要兑现的地方。")

out(**v)
