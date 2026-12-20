"""28.5 节的图：嵌入表的参数量—效果曲线，拐点标出来。

图 28.5.1：（a）三种压法的“参数量占满表 → 效果（相对满表）”曲线，95% 容差线与拐点标出来；
（b）同一批设置的冲突率与效果——冲突不是均匀分摊的，撞在热门课上才致命。
"""
import numpy as np

from _ch28 import (als_fit, als_scores, build_log, collision_rate, hash_bucket,
                   make_platform, ndcg, split_time, topk)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

K, ROUNDS, SEED = 10, 8, 0
N_USERS, N_ITEMS = 400, 1000
D, ITERS, REG, ALPHA = 8, 8, 0.3, 18.0
TOL = 0.95
PARAMS_FULL = (N_USERS + N_ITEMS) * D

P = make_platform(SEED, n_users=N_USERS, n_items=N_ITEMS)
log = build_log(P, rounds=ROUNDS, k=K, seed=SEED)
tr, te = split_time(log["per_round"], 2)


def run(grp):
    grp = np.asarray(grp)
    U, V = als_fit(tr, d=D, reg=REG, alpha=ALPHA, iters=ITERS, seed=0, item_group=grp)
    L = topk(als_scores(U, V, item_group=grp), K, mask=tr > 0)
    rows = int(grp.max()) + 1
    return (ndcg(L, te), (N_USERS + rows) * D / PARAMS_FULL, collision_rate(grp))


base = run(np.arange(N_ITEMS))[0]


def cutoff_group(tau):
    keep = tr.sum(axis=0) >= tau
    g = np.empty(N_ITEMS, int)
    g[keep] = np.arange(int(keep.sum()))
    g[~keep] = int(keep.sum())
    return g


def head_hash_group(head):
    order = np.argsort(-tr.sum(axis=0))
    nb = max(1, head // 4)
    rg = np.random.default_rng(28507)
    g = np.empty(N_ITEMS, int)
    g[order[:head]] = np.arange(min(head, N_ITEMS))
    if head < N_ITEMS:
        g[order[head:]] = head + rg.integers(0, nb, N_ITEMS - head)
    return g


curves = {
    "hash": (T("均匀哈希分桶", "uniform hashing"), C["x"],
             [run(hash_bucket(N_ITEMS, b, seed=0)) for b in (1000, 600, 400, 200, 100)]),
    "cut": (T("频次截断", "frequency cutoff"), C["y"],
            [run(cutoff_group(t)) for t in (0, 1, 2, 5, 10, 20, 40)]),
    "hh": (T("频次感知哈希（热门各占一行）", "frequency-aware hashing"), C["z"],
           [run(head_hash_group(h)) for h in (1000, 600, 400, 300, 200, 100, 50)]),
}

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.3))

# ---------------- (a) 参数量 → 效果
for key, (lab, col, rows) in curves.items():
    fr = np.array([r[1] for r in rows])
    rel = np.array([r[0] for r in rows]) / base
    o = np.argsort(fr)
    a.plot(fr[o], rel[o], "o-", color=col, lw=1.7, ms=4.5, label=lab)
a.axhline(TOL, color=C["ink"], lw=1.0, ls="--", alpha=0.7)
a.annotate(T(f"容差：守住满表的 {TOL:.0%}", f"tolerance: keep {TOL:.0%} of full table"),
           xy=(0.30, TOL), xytext=(0, 5), textcoords="offset points", fontsize=8.2,
           color=C["ink"])

fr3 = np.array([r[1] for r in curves["hh"][2]])
rel3 = np.array([r[0] for r in curves["hh"][2]]) / base
ok = rel3 >= TOL
i_knee = int(np.argmin(np.where(ok, fr3, np.inf)))
a.plot([fr3[i_knee]], [rel3[i_knee]], "o", ms=13, mfc="none", mec=C["accent"], mew=2.0)
a.annotate(T(f"拐点：参数量只占 {fr3[i_knee]:.2f}\n（省 {(1 - fr3[i_knee]) * 100:.0f}%），"
             f"效果还有 {rel3[i_knee]:.2f}",
             f"knee: {fr3[i_knee]:.2f} of full table\n($-${(1 - fr3[i_knee]) * 100:.0f}%), "
             f"{rel3[i_knee]:.2f} of the quality"),
           xy=(fr3[i_knee], rel3[i_knee]), xytext=(-12, -34), textcoords="offset points",
           ha="right", fontsize=8.4, color=C["accent"],
           arrowprops=dict(arrowstyle="->", color=C["accent"], lw=0.9))
a.set_xlabel(T("参数量（占不压缩时的比例）", "parameters (fraction of the full table)"))
a.set_ylabel(T("效果（增益@10，相对满表）", "quality (NDCG@10, relative to full table)"))
a.set_xlim(0.25, 1.05)
a.set_ylim(0, 1.15)
a.set_title(T("(a) 一段平台 + 一个悬崖，只有一条曲线有",
              "(a) only one curve has a plateau before the cliff"), fontsize=10)
a.legend(fontsize=8.2, loc="lower right", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)

# ---------------- (b) 冲突率 → 效果
for key, (lab, col, rows) in curves.items():
    co = np.array([r[2] for r in rows])
    rel = np.array([r[0] for r in rows]) / base
    o = np.argsort(co)
    b.plot(co[o], rel[o], "o-", color=col, lw=1.7, ms=4.5, label=lab)
b.axhline(TOL, color=C["ink"], lw=1.0, ls="--", alpha=0.7)
b.set_xlabel(T("冲突率（有多少比例的课与别的课共用一行）",
                "collision rate (share of items sharing a row)"))
b.set_ylabel(T("效果（增益@10，相对满表）", "quality (NDCG@10, relative to full table)"))
b.set_xlim(-0.03, 1.03)
b.set_ylim(0, 1.15)
b.set_title(T("(b) 同样的冲突率，代价差很远", "(b) the same collision rate costs very differently"),
            fontsize=10)
b.legend(fontsize=8.2, loc="lower left", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5)
i_a = int(np.argmin(np.abs(np.array([r[2] for r in curves["hash"][2]]) - 0.63)))
i_b = int(np.argmin(np.abs(np.array([r[2] for r in curves["hh"][2]]) - 0.60)))
ra = curves["hash"][2][i_a][0] / base
rb = curves["hh"][2][i_b][0] / base
b.annotate(T(f"冲突率都是六成上下：\n均匀哈希只剩 {ra:.2f}，频次感知哈希还有 {rb:.2f}",
             f"both near 60% collisions:\nuniform keeps {ra:.2f}, frequency-aware keeps {rb:.2f}"),
           xy=(0.62, (ra + rb) / 2), xytext=(-10, 34), textcoords="offset points",
           ha="right", fontsize=8.4, color=C["accent"],
           bbox=dict(fc="white", ec="none", alpha=0.85, pad=1.5))

fig.tight_layout()
figure(fig, "fig28_5_1")
