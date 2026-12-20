"""算例 28.5.1：嵌入表——参数量与效果的取舍，以及拐点在哪儿（28.5 节）。

一件事：**嵌入表确实能砍掉三分之一还多而效果几乎不掉，但“哪种砍法有这个拐点”
与直觉相反——均匀哈希分桶根本没有拐点，它从第一档就掉。**

工业推荐系统真正占内存的不是网络，是**嵌入表**：每个物品一行向量。本算例把三种压法
各扫一遍，三件事一起报：**冲突率、参数量、效果**。

  * **均匀哈希分桶**：课程号哈希到 B 个桶，同桶共用一行；
  * **频次截断**：训练集里交互少于 τ 次的课，全部并到一行“生僻”向量；
  * **频次感知哈希**（工业界实际在用的那一种）：**最热的 H 门课各占一行**，
    剩下的长尾哈希进 H/4 个共享桶。

为了让嵌入表在参数量里占大头，本算例把目录放大到 1000 门课、用户降到 400。
"""
import numpy as np

from _ch28 import (als_fit, als_scores, build_log, collision_rate, hash_bucket,
                   hit_rate, make_platform, ndcg, popularity_scores, split_time, topk)
from bookout import out

K = 10
ROUNDS = 8
SEEDS = (0, 1)
N_USERS, N_ITEMS = 400, 1000
D, ITERS, REG, ALPHA = 8, 8, 0.3, 18.0
B_LIST = (1000, 600, 400, 200, 100)
TAUS = (0, 1, 2, 5, 10, 20, 40)
HEADS = (1000, 600, 400, 300, 200, 100, 50)
TOL = 0.95                      # 容差：效果守住满表的 95% 才算“基本不掉”

v = {"k": K, "rounds": ROUNDS, "d": D, "n_seeds": len(SEEDS), "knee_tol": TOL,
     "n_users": N_USERS, "n_items": N_ITEMS,
     "params_full": (N_USERS + N_ITEMS) * D}

data = []
for sd in SEEDS:
    P = make_platform(sd, n_users=N_USERS, n_items=N_ITEMS)
    log = build_log(P, rounds=ROUNDS, k=K, seed=sd)
    tr, te = split_time(log["per_round"], 2)
    data.append((tr, te))


def run(group_fn):
    """按给定的“课程 → 嵌入行号”映射训一遍，返回增益、命中率、行数、冲突率。"""
    nd, hr, rows, coll = [], [], [], []
    for tr, te in data:
        grp = np.asarray(group_fn(tr))
        U, V = als_fit(tr, d=D, reg=REG, alpha=ALPHA, iters=ITERS, seed=0, item_group=grp)
        L = topk(als_scores(U, V, item_group=grp), K, mask=tr > 0)
        nd.append(ndcg(L, te))
        hr.append(hit_rate(L, te))
        rows.append(int(grp.max()) + 1)
        coll.append(collision_rate(grp))
    return dict(nd=float(np.mean(nd)), hr=float(np.mean(hr)),
                rows=float(np.mean(rows)), coll=float(np.mean(coll)))


full = run(lambda tr: np.arange(tr.shape[1]))
v["ndcg_full"], v["hr_full"] = full["nd"], full["hr"]
v["pop_ndcg"] = float(np.mean([ndcg(topk(popularity_scores(tr), K, mask=tr > 0), te)
                               for tr, te in data]))
print(f"合成课程平台：{N_USERS} 个用户、{N_ITEMS} 门课，嵌入维度 {D}；"
      f"一行不省的参数量 ({N_USERS}+{N_ITEMS})×{D} = {v['params_full']}，"
      f"增益@10 = {v['ndcg_full']:.3f}（流行度基线 {v['pop_ndcg']:.3f}）；"
      f"{len(SEEDS)} 个实例取平均，容差 {TOL:.0%}")


def report(curve, label, key):
    for c in curve:
        c["params"] = (N_USERS + c["rows"]) * D
        c["frac"] = c["params"] / v["params_full"]
        c["rel"] = c["nd"] / v["ndcg_full"]
        v[f"{key}_coll_{c['tag']}"] = c["coll"]
        v[f"{key}_params_{c['tag']}"] = c["params"]
        v[f"{key}_ndcg_{c['tag']}"] = c["nd"]
        v[f"{key}_rel_{c['tag']}"] = c["rel"]
        print(f"{c['label']:>12}{c['coll']:10.3f}{c['rows']:10.0f}{c['params']:10.0f}"
              f"{c['frac']:13.3f}{c['nd']:11.3f}{c['rel']:11.3f}")
    return curve


HEAD = f"{'设置':>10}{'冲突率':>10}{'嵌入行数':>9}{'参数量':>9}{'占满表':>12}{'增益@10':>10}{'相对满表':>10}"

# ---------- 一、均匀哈希分桶
print("\n【一】均匀哈希分桶\n" + HEAD)
c1 = report([dict(tag=f"b{b}", label=f"B={b}", **run(lambda tr, _b=b: hash_bucket(tr.shape[1], _b, seed=0)))
             for b in B_LIST], "hash", "hash")
v["hash_b_list"] = list(B_LIST)
v["hash_best_rel"] = max(c["rel"] for c in c1)
v["hash_has_knee"] = bool(v["hash_best_rel"] >= TOL)
# **一条被自己的输出推翻的猜想，照实报**
assert not v["hash_has_knee"], \
    "均匀哈希分桶在本平台上连第一档都守不住容差——与“先平后崖”的直觉相反，照实报"
v["hash_full_size_rel"] = next(c["rel"] for c in c1 if c["tag"] == f"b{N_ITEMS}")
v["hash_full_size_coll"] = next(c["coll"] for c in c1 if c["tag"] == f"b{N_ITEMS}")
print(f"**照实报：这一档根本没有拐点。** 桶数和课程数一样多（B={N_ITEMS}、一分钱参数都没省）时，"
      f"冲突率就已经是 {v['hash_full_size_coll']:.2f}（生日问题：N 个球扔进 N 个桶，"
      f"约 1−1/e 的球会和别人同桶），效果只剩满表的 {v['hash_full_size_rel']:.2f}。"
      f"**均匀哈希把最热的课和最冷的课一视同仁地撞在一起，撞掉的正是模型全部的本钱。**")

# ---------- 二、频次截断
def cutoff_group(tr, tau):
    """交互次数少于 τ 的课全部并到最后一行“生僻”向量。"""
    keep = tr.sum(axis=0) >= tau
    grp = np.empty(tr.shape[1], dtype=int)
    grp[keep] = np.arange(int(keep.sum()))
    grp[~keep] = int(keep.sum())
    return grp


print("\n【二】频次截断\n" + HEAD)
c2 = report([dict(tag=f"t{t}", label=f"τ={t}", **run(lambda tr, _t=t: cutoff_group(tr, _t)))
             for t in TAUS], "cut", "cut")
v["cut_taus"] = list(TAUS)
ok2 = [c for c in c2 if c["rel"] >= TOL]
knee2 = min(ok2, key=lambda c: c["frac"])
v["cut_knee_tau"] = int(knee2["tag"][1:])
v["cut_knee_frac"] = knee2["frac"]
v["cut_knee_rel"] = knee2["rel"]
v["cut_knee_saving_pct"] = (1 - knee2["frac"]) * 100
_next2 = max((c for c in c2 if c["frac"] < knee2["frac"]), key=lambda c: c["frac"])
v["cut_after_knee_tau"] = int(_next2["tag"][1:])
v["cut_after_knee_rel"] = float(_next2["rel"])
print(f"**频次截断的拐点在 τ = {v['cut_knee_tau']}**：参数量占满表 {v['cut_knee_frac']:.2f}"
      f"（省 {v['cut_knee_saving_pct']:.0f}%），效果还有 {v['cut_knee_rel']:.3f}；"
      f"再紧一档（τ = {v['cut_after_knee_tau']}）就掉到 {v['cut_after_knee_rel']:.3f}")

# ---------- 三、频次感知哈希：热门各占一行，长尾共享
def head_hash_group(tr, head):
    """最热的 head 门课各占一行，其余哈希进 head/4 个共享桶（工业界的常用做法）。"""
    n_i = tr.shape[1]
    order = np.argsort(-tr.sum(axis=0))
    nb = max(1, head // 4)
    g = np.random.default_rng(28507)
    grp = np.empty(n_i, dtype=int)
    grp[order[:head]] = np.arange(min(head, n_i))
    if head < n_i:
        grp[order[head:]] = head + g.integers(0, nb, n_i - head)
    return grp


print("\n【三】频次感知哈希（热门各占一行 + 长尾共享桶）\n" + HEAD)
c3 = report([dict(tag=f"h{h}", label=f"H={h}", **run(lambda tr, _h=h: head_hash_group(tr, _h)))
             for h in HEADS], "hh", "hh")
v["hh_heads"] = list(HEADS)
ok3 = [c for c in c3 if c["rel"] >= TOL]
knee3 = min(ok3, key=lambda c: c["frac"])
v["knee_head"] = int(knee3["tag"][1:])
v["knee_params"] = int(knee3["params"])
v["knee_frac"] = float(knee3["frac"])
v["knee_coll"] = float(knee3["coll"])
v["knee_rel"] = float(knee3["rel"])
v["knee_ndcg"] = float(knee3["nd"])
v["knee_saving_pct"] = (1 - knee3["frac"]) * 100
below = [c for c in c3 if c["frac"] < knee3["frac"]]
after = max(below, key=lambda c: c["frac"])
v["after_knee_head"] = int(after["tag"][1:])
v["after_knee_rel"] = float(after["rel"])
v["after_knee_frac"] = float(after["frac"])
v["cliff_ratio"] = v["knee_rel"] / v["after_knee_rel"]

assert all(c["rel"] >= TOL for c in c3 if c["frac"] >= knee3["frac"]), \
    "拐点以上效果不许掉破容差——否则不叫拐点"
assert v["after_knee_rel"] < TOL, "拐点以下必须明显掉下来"
assert v["knee_frac"] < 0.80, "必须真省下了东西，不然这一节不值得讲"
print(f"\n**拐点在 H = {v['knee_head']}**：参数量 {v['knee_params']}，占满表 "
      f"{v['knee_frac']:.2f}（**省 {v['knee_saving_pct']:.0f}%**），冲突率已经 "
      f"{v['knee_coll']:.2f}，效果还有 {v['knee_rel']:.3f}")
print(f"**再往下一档（H = {v['after_knee_head']}，参数量占满表 {v['after_knee_frac']:.2f}）"
      f"就掉到 {v['after_knee_rel']:.3f}**，一档之间差 {v['cliff_ratio']:.1f} 倍——"
      f"这条曲线才是“**一段平台 + 一个悬崖**”")

# ---------- 三种压法放在一起
v["best_scheme"] = "频次感知哈希" if v["knee_frac"] < v["cut_knee_frac"] else "频次截断"
v["scheme_gap"] = abs(v["knee_frac"] - v["cut_knee_frac"])
print(f"\n同样守住 {TOL:.0%} 的效果：均匀哈希**一档都守不住**；频次截断能压到 "
      f"{v['cut_knee_frac']:.2f}；频次感知哈希能压到 {v['knee_frac']:.2f}。"
      f"**{v['best_scheme']}更划算**，两者差 {v['scheme_gap']:.2f} 个满表。")
print("一句话：**省参数要顺着频次分布省**。长尾本来就没几条交互，合并它们几乎不损失什么；"
      "把热门课撞在一起，损失的是模型的全部本钱。")

print("\n这个算例回答不了什么：本平台只有 1000 门课、一个类别特征，真实嵌入表是上亿行、"
      "几十个类别特征，那时冲突率、长尾分布与显存的关系都要重算（云端实验 28.1 做这件事）；"
      "本算例只数了嵌入表的参数个数，没算优化器状态、激活与通信。")

out(**v)
