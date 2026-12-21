"""算例 29.2.2：参数估不准——预测差不多，“他会了没有”的答案却不一样（29.2 节）。

贝叶斯知识追踪有四个参数（初始掌握率、学会率、蒙对率、失误率）。教学系统用的参数是**估出来的**，
而且这四个数有一条著名的毛病：**不可辨识**——几组差别明显的参数，给出几乎一样的似然，
也给出几乎一样的“下一题对不对”的预测；但它们对“这个学生此刻会了没有”的回答可以很不一样。
而教学系统做决定（放不放他过去）用的恰恰是后一个。

做法（全部在 bkt 世界里，即**模型设定是对的**——所以下面的毛病不是模型错了，是数据撑不住四个参数）：
  * 同一个知识点，用 `bkt_fit` 在 **不同子样本**（各 SUB 个学生）、**不同起点**（网格粗细、种子）上各估一次；
  * 报估出来的四个参数与真值差多少、各组参数之间差多少；
  * 把所有估出来的参数都放到**同一份留出数据**上，量对数似然与 AUC；
  * 再量“他会了没有”：同一批留出学生，各组参数给出的后验与“判掌握”的结论差多少。

【先写下打算证明什么（跑之前）】
  1. 估出的参数与真值有明显偏差（有的参数偏 0.1 以上），而且换子样本会跳；
  2. 差别最大的两组参数，留出数据上的对数似然几乎一样（每道题差不到 0.001 nat）；
  3. 预测的 AUC 差不到 0.005；
  4. 但判掌握的结论，有一成以上的学生在不同参数下不一致。
（第一版只用了 400 人估参数，打算 1、2、4 全部落空；所以加了“估参数用多少学生”这一维——
一个班通常只有几十人，不是几百人。）
"""
import itertools
import math

import numpy as np

from _ch29 import (SKILL_NAMES, auc, bkt_fit, bkt_forward, make_class, mastery_threshold,
                   skill_params)
from bookout import out

N_STU, SEQ = 2500, 60          # 与 _ch29 的默认一致：每个知识点约 7.5 题
K = 8                          # 每个知识点估几次
SKILLS = (2, 4, 6)             # 多步计算、判断正误（蒙对率最高）、综合应用（最难）
KEYS = ("init", "learn", "guess", "slip")
THR = 0.95
v = {"n_students": N_STU, "seq_len": SEQ, "k_fits": K, "thr": THR}

cls = make_class(seed=3, n_students=N_STU, seq_len=SEQ, world="bkt")
S, C = cls["skills"], cls["correct"]
rng = np.random.default_rng(293)
perm = rng.permutation(N_STU)
held = perm[:900]              # 留出学生：所有参数都在他们身上比
pool_ids = perm[900:]          # 估参数只从这些学生里抽


def seqs_of(ids, s):
    return [C[i][S[i] == s] for i in ids if (S[i] == s).any()]


def loglik_pred(seqs, p):
    """给定参数，一组序列的总对数似然、逐题预测概率与真实对错（用于 AUC）。"""
    ll, ps, ys = 0.0, [], []
    for c in seqs:
        pk = bkt_forward(c, p)[:-1]                      # 每题之前的“已掌握”概率
        pr = pk * (1 - p["slip"]) + (1 - pk) * p["guess"]
        y = c.astype(int)
        ll += float(np.log(np.where(y == 1, pr, 1 - pr)).sum())
        ps.append(pr)
        ys.append(y)
    return ll, np.concatenate(ps), np.concatenate(ys)


print(f"合成班级（bkt 世界，模型设定正确）：{N_STU} 个学生 × {SEQ} 题，每个知识点约 {SEQ // 8} 题；"
      f"留出 {held.size} 个学生做比较，其余里随机抽若干人估参数（40、100、250、600 人四档），"
      f"每档每个知识点估 {K} 次（子样本、网格粗细、种子都换）。")

def do(s, sub, verbose):
    true_p = skill_params(s)
    held_seqs = seqs_of(held, s)
    n_items = int(sum(c.size for c in held_seqs))
    fits = []
    for j in range(K):
        r = np.random.default_rng(1000 * s + j + 7 * sub)
        ids = r.choice(pool_ids, sub, replace=False)
        grid = (7, 9, 11, 13)[j % 4]
        q = bkt_fit(seqs_of(ids, s), grid=grid, seed=j)
        fits.append({k: q[k] for k in KEYS})
    ll_true, p_true, y_true = loglik_pred(held_seqs, true_p)
    rows = []
    for q in fits:
        ll, pp, yy = loglik_pred(held_seqs, q)
        rows.append({"ll": ll, "auc": auc(yy, pp)})
    err = {k: np.array([q[k] - true_p[k] for q in fits]) for k in KEYS}
    spread = {k: float(np.ptp([q[k] for q in fits])) for k in KEYS}

    def dist(a, b):
        return math.sqrt(sum((a[k] - b[k]) ** 2 for k in KEYS))
    i0, j0 = max(itertools.combinations(range(K), 2), key=lambda ij: dist(fits[ij[0]], fits[ij[1]]))
    verdict = np.array([[mastery_threshold(c, q, THR) is not None for c in held_seqs] for q in fits])
    verdict_true = np.array([mastery_threshold(c, true_p, THR) is not None for c in held_seqs])
    final_post = np.array([[bkt_forward(c, q)[-1] for c in held_seqs] for q in fits])
    final_true = np.array([bkt_forward(c, true_p)[-1] for c in held_seqs])
    r = {
        "n_items": n_items,
        "mae": {k: float(np.abs(err[k]).mean()) for k in KEYS},
        "maxerr": {k: float(np.abs(err[k]).max()) for k in KEYS},
        "spread": spread, "pair_dist": dist(fits[i0], fits[j0]),
        "dll_pair": rows[i0]["ll"] - rows[j0]["ll"],
        "dll_per_item_pair": abs(rows[i0]["ll"] - rows[j0]["ll"]) / n_items,
        "ll_gap_to_true_per_item_max": max(abs(rw["ll"] - ll_true) for rw in rows) / n_items,
        "auc_true": auc(y_true, p_true),
        "auc_min": min(rw["auc"] for rw in rows), "auc_max": max(rw["auc"] for rw in rows),
        "dis_pair": float((verdict[i0] != verdict[j0]).mean()),
        "dis_any": float((verdict.min(axis=0) != verdict.max(axis=0)).mean()),
        "dis_true_mean": float(np.mean([(verdict[j] != verdict_true).mean() for j in range(K)])),
        "post_gap_pair": float(np.abs(final_post[i0] - final_post[j0]).mean()),
        "rate_true": float(verdict_true.mean()),
        "rate_min": float(verdict.mean(axis=1).min()), "rate_max": float(verdict.mean(axis=1).max()),
    }
    r["auc_range"] = r["auc_max"] - r["auc_min"]
    r["rate_swing"] = r["rate_max"] - r["rate_min"]
    t = f"sub{sub}_s{s}"
    for k in KEYS:
        v[f"{t}_mae_{k}"] = r["mae"][k]
        v[f"{t}_maxerr_{k}"] = r["maxerr"][k]
        v[f"{t}_spread_{k}"] = spread[k]
    for k in ("pair_dist", "dll_pair", "dll_per_item_pair", "ll_gap_to_true_per_item_max", "auc_true",
              "auc_min", "auc_max", "auc_range", "dis_pair", "dis_any", "dis_true_mean", "post_gap_pair",
              "rate_true", "rate_min", "rate_max", "rate_swing", "n_items"):
        v[f"{t}_{k}"] = r[k]
    if verbose:
        for k in KEYS:
            v[f"s{s}_true_{k}"] = true_p[k]
        print(f"\n==== {s} 号 {SKILL_NAMES[s]}：每次用 {sub} 个学生估参数（留出 {len(held_seqs)} 个学生、{n_items} 道题）====")
        print(f"   {'':8}" + "".join(f"{k:>9}" for k in KEYS) + f"{'留出LL':>10}{'AUC':>8}")
        print(f"   {'真值':<6}" + "".join(f"{true_p[k]:9.3f}" for k in KEYS) + f"{ll_true:10.1f}{r['auc_true']:8.3f}")
        for j, q in enumerate(fits):
            mark = " ←" if j in (i0, j0) else ""
            print(f"   估计{j + 1:<4}" + "".join(f"{q[k]:9.3f}" for k in KEYS)
                  + f"{rows[j]['ll']:10.1f}{rows[j]['auc']:8.3f}{mark}")
        print("   平均绝对误差  " + "，".join(f"{k} {r['mae'][k]:.3f}" for k in KEYS)
              + "；最大误差  " + "，".join(f"{k} {r['maxerr'][k]:.3f}" for k in KEYS))
        print(f"   差别最大的一对（估计{i0 + 1}、估计{j0 + 1}，参数欧氏距离 {r['pair_dist']:.3f}）："
              f"留出对数似然差 {r['dll_pair']:+.1f}（每题 {r['dll_per_item_pair']:.4f}），"
              f"判掌握结论不一致的学生占 {r['dis_pair']:.1%}，掌握后验平均差 {r['post_gap_pair']:.3f}")
        print(f"   八组参数的 AUC 从 {r['auc_min']:.3f} 到 {r['auc_max']:.3f}（真参数 {r['auc_true']:.3f}）；"
              f"判掌握的人数比例从 {r['rate_min']:.1%} 到 {r['rate_max']:.1%}（真参数 {r['rate_true']:.1%}）；"
              f"任意两组之间有分歧的学生占 {r['dis_any']:.1%}；与真参数分歧平均 {r['dis_true_mean']:.1%}")
    return r


SIZES = (40, 100, 250, 600)        # 估参数用多少个学生：一个班 40 人，一门大课几百人
DETAIL = 40
v["sizes"] = list(SIZES)
v["detail_sub"] = DETAIL
res = {sub: {s: do(s, sub, verbose=(sub == DETAIL)) for s in SKILLS} for sub in SIZES}

print("\n==== 估参数用的学生数 × 三个知识点平均（八次估计里最坏的那一对）====")
print(f"   {'学生数':>6}{'参数最大误差':>13}{'每题似然差':>12}{'AUC极差':>9}{'判掌握分歧(最坏对)':>20}{'任意两组分歧':>14}{'判掌握率摆动':>14}")
for sub in SIZES:
    R = [res[sub][s] for s in SKILLS]
    agg = {
        "maxerr": max(max(r["maxerr"].values()) for r in R),
        "dll": float(np.mean([r["dll_per_item_pair"] for r in R])),
        "auc_range": float(np.mean([r["auc_range"] for r in R])),
        "dis_pair": float(np.mean([r["dis_pair"] for r in R])),
        "dis_any": float(np.mean([r["dis_any"] for r in R])),
        "swing": float(np.mean([r["rate_swing"] for r in R])),
    }
    for k, x in agg.items():
        v[f"agg{sub}_{k}"] = x
    print(f"   {sub:>6}{agg['maxerr']:13.3f}{agg['dll']:12.4f}{agg['auc_range']:9.4f}"
          f"{agg['dis_pair']:20.1%}{agg['dis_any']:14.1%}{agg['swing']:14.1%}")

# ================================================================ 结论、推翻、断言
print("\n==== 原本打算写什么、实测是什么、所以改成怎么写 ====")
A = {sub: {k: v[f"agg{sub}_{k}"] for k in ("maxerr", "dll", "auc_range", "dis_pair", "dis_any", "swing")}
     for sub in SIZES}
v["ratio_dis_over_auc_40"] = A[40]["dis_any"] / A[40]["auc_range"]
v["ratio_dll_40_over_250"] = A[40]["dll"] / A[250]["dll"]
v["pair_dist_40_min"] = min(v[f"sub40_s{s}_pair_dist"] for s in SKILLS)
v["pair_dist_40_max"] = max(v[f"sub40_s{s}_pair_dist"] for s in SKILLS)
v["dll_40_min"] = min(v[f"sub40_s{s}_dll_per_item_pair"] for s in SKILLS)
v["dll_40_max"] = max(v[f"sub40_s{s}_dll_per_item_pair"] for s in SKILLS)
print(f"[推翻（大半）] 打算 1、2、4 是照“每次几百人估参数”写的，实测最大一档（600 人）：参数最大误差只有 "
      f"{A[600]['maxerr']:.3f}，判掌握结论不一致的学生只占 {A[600]['dis_any']:.1%}——**一个有几百人的大课，"
      f"这笔账小得几乎可以不写**。所以加了“估参数用多少学生”这一维，改成按班级规模写：")
print(f"  * 40 人（一个班）：参数最大误差 {A[40]['maxerr']:.3f}（有一个参数偏了 0.1 以上）；"
      f"差别最大的一对每题似然差 {A[40]['dll']:.4f}——**不是“几乎一样”**，是 {v['ratio_dll_40_over_250']:.0f} 倍于 250 人时的差；"
      f"AUC 极差 {A[40]['auc_range']:.4f}；判掌握结论有分歧的学生 {A[40]['dis_any']:.1%}（任意两组）、{A[40]['dis_pair']:.1%}（最坏一对）；")
print(f"  * 100 人：最大误差 {A[100]['maxerr']:.3f}，每题似然差 {A[100]['dll']:.4f}，AUC 极差 {A[100]['auc_range']:.4f}，"
      f"分歧 {A[100]['dis_any']:.1%}；")
print(f"  * 600 人：最大误差 {A[600]['maxerr']:.3f}，AUC 极差 {A[600]['auc_range']:.4f}，分歧 {A[600]['dis_any']:.1%}。")
print(f"[保住的方向] 打算 3：预测几乎不动——100 人以上 AUC 极差都不超过 {max(A[s]['auc_range'] for s in (100, 250, 600)):.4f}；"
      f"40 人时 {A[40]['auc_range']:.4f}。而“他会了没有”的结论动得多："
      f"40 人时分歧学生占比是 AUC 极差的 {v['ratio_dis_over_auc_40']:.0f} 倍（一个是几个百分点，一个是千分位）。")
print(f"[没有量到的] 严格意义上的“不可辨识”是似然面上有一条平的山脊：远处的参数似然一样高。"
      f"本算例**没有量到山脊**：似然差随参数距离增大而增大（40 人时参数距离 {v['pair_dist_40_min']:.2f}—{v['pair_dist_40_max']:.2f}、"
      f"每题似然差 {v['dll_40_min']:.4f}—{v['dll_40_max']:.4f}）。"
      f"量到的是**估计方差**：数据少，参数就飘，飘出来的参数预测差不多、判断差很多。"
      f"正文写“参数估不准”，不写“不可辨识”。")

assert A[40]["maxerr"] > 0.1 and A[600]["maxerr"] < 0.06, "参数误差随学生数收缩"
assert A[40]["dll"] > 5 * A[250]["dll"], "小样本的似然差不是“几乎一样”"
assert max(A[s]["auc_range"] for s in (100, 250, 600)) < 0.005, "100 人以上 AUC 几乎不动"
assert A[40]["auc_range"] < 0.02, "40 人时 AUC 也只差一两个百分点"
assert A[40]["dis_any"] > 0.10 and A[600]["dis_any"] < 0.05, "判掌握的分歧随学生数收缩"
assert A[40]["dis_any"] > A[100]["dis_any"] > A[250]["dis_any"] > A[600]["dis_any"]
assert v["ratio_dis_over_auc_40"] > 10, "判断的分歧远比 AUC 的差别大"


print(f"\n这个算例回答不了什么：它没有告诉你**该用哪一组参数**——估计方差之下，100 人以上时似然几乎分不出，数据本身就分不出；"
      "也没有试加先验、约束（如要求 guess+slip<1、限定上下界）、用更多题或更多学生能把参数钉到多准——"
      "这些是真实系统缓解不可辨识的办法，这里只量毛病本身；学生是 bkt 世界的合成学生，"
      f"真实数据里参数还要和遗忘、题目难易搅在一起；判掌握的阈值 {THR} 是常见取值，不是推荐值。")

out(**v)
