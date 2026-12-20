"""27.5 节的图：图特征的两面——真提升与偷来的提升。

图 27.5.1：（a）三条召回率曲线（不用图／合法图特征／泄漏版）放在同一条预算轴上，
合法版与泄漏版之间那块阴影，就是“未来的边”偷来的那部分；
（b）窗口一拉宽，真提升与偷来的那部分各自怎么变。
"""
import numpy as np

from _ch27 import (LogReg, base_features, graph_features, recall_at_budget,
                   txn_stream)
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS
N, FRAUD_RATE, SEED, TRAIN_FRAC, WINDOW_H = 200_000, 0.004, 1, 0.70, 72.0

d = txn_stream(N, FRAUD_RATE, seed=SEED)
y = d["y"]
X = base_features(d)
cut = int(N * TRAIN_FRAC)
tr, te = slice(0, cut), slice(cut, None)
yt = y[te]
days = float((d["t"][-1] - d["t"][cut]) / 24.0)


def score_of(Z):
    return LogReg(n_iter=500).fit(Z[tr], y[tr]).logit(Z[te])


S = {"none": score_of(X),
     "legit": score_of(np.column_stack([X, graph_features(d, False, WINDOW_H)])),
     "leak": score_of(np.column_stack([X, graph_features(d, True, WINDOW_H)]))}
DAILY = np.array([1, 2, 3, 5, 8, 12, 20, 32, 50, 80, 125, 200])
rec = {k: np.array([recall_at_budget(yt, s, int(round(b * days)))["recall"] * 100
                    for b in DAILY]) for k, s in S.items()}

fig, (a, b) = plt.subplots(1, 2, figsize=(11.4, 4.4))

# ---------------- (a) 三条召回率曲线
a.fill_between(DAILY, rec["legit"], rec["leak"], color=C["x"], alpha=0.16)
a.fill_between(DAILY, rec["none"], rec["legit"], color=C["y"], alpha=0.16)
a.plot(DAILY, rec["none"], "o-", color=C["muted"], lw=2.2, ms=5.5,
       label=T("不用图", "no graph features"))
a.plot(DAILY, rec["legit"], "s-", color=C["y"], lw=2.4, ms=5.5,
       label=T("合法图特征（只用过去的边）", "legitimate (past edges only)"))
a.plot(DAILY, rec["leak"], "^-", color=C["x"], lw=2.4, ms=5.5,
       label=T("泄漏版（用了未来的边）", "leaky (future edges too)"))
a.set_xscale("log")
a.set_xlabel(T("每天能人工复核多少单（对数）", "daily manual-review budget (log)"))
a.set_ylabel(T("召回率（%）", "recall (%)"))
a.set_title(T("(a) 上面那块阴影，上线当天就没有了",
              "(a) the upper band disappears on day one in production"), fontsize=10)
a.legend(fontsize=8.5, loc="upper left", framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)
a.set_ylim(0, 100)
i = int(np.argmin(np.abs(DAILY - 20)))
a.annotate(T(f"偷来的 {rec['leak'][i] - rec['legit'][i]:.1f} 个百分点",
             f"stolen: {rec['leak'][i] - rec['legit'][i]:.1f} pp"),
           xy=(DAILY[i], (rec["leak"][i] + rec["legit"][i]) / 2), xytext=(16, 10),
           textcoords="offset points", fontsize=8.5, color=C["x"],
           arrowprops=dict(arrowstyle="->", color=C["x"], lw=1.1))
a.annotate(T(f"真提升 {rec['legit'][i] - rec['none'][i]:.1f} 个百分点",
             f"real gain: {rec['legit'][i] - rec['none'][i]:.1f} pp"),
           xy=(DAILY[i], (rec["legit"][i] + rec["none"][i]) / 2), xytext=(16, -22),
           textcoords="offset points", fontsize=8.5, color=C["y"],
           arrowprops=dict(arrowstyle="->", color=C["y"], lw=1.1))

# ---------------- (b) 窗口一拉宽
WS = [12.0, 24.0, 48.0, 72.0, 120.0, 168.0]
budget = int(round(20 * days))
base = recall_at_budget(yt, S["none"], budget)["recall"] * 100
g_ok, g_bad = [], []
for w in WS:
    g_ok.append(recall_at_budget(
        yt, score_of(np.column_stack([X, graph_features(d, False, w)])), budget)["recall"] * 100 - base)
    g_bad.append(recall_at_budget(
        yt, score_of(np.column_stack([X, graph_features(d, True, w)])), budget)["recall"] * 100 - base)
g_ok, g_bad = np.array(g_ok), np.array(g_bad)

b.bar(np.arange(len(WS)) - 0.19, g_ok, width=0.36, color=C["y"], alpha=0.85,
      label=T("合法图特征带来的提升", "gain from legitimate graph features"))
b.bar(np.arange(len(WS)) + 0.19, g_bad - g_ok, width=0.36, bottom=g_ok,
      color=C["x"], alpha=0.85, label=T("泄漏多偷的那部分", "the part leakage steals"))
b.bar(np.arange(len(WS)) + 0.19, g_ok, width=0.36, color=C["y"], alpha=0.45)
b.set_xticks(np.arange(len(WS)))
b.set_xticklabels([f"{int(w)}" for w in WS])
b.set_xlabel(T("图特征的时间窗（小时）", "time window of the graph feature (hours)"))
b.set_ylabel(T("召回率的提升（百分点，每天 20 单）",
                "recall gain (percentage points, 20 cases/day)"))
b.set_title(T("(b) 每一档窗口上，偷来的那部分都和真提升一般大",
              "(b) at every window, the stolen part rivals the real gain"), fontsize=10)
b.legend(fontsize=8.5, loc="upper left", framealpha=0.92)
b.grid(alpha=0.25, lw=0.5, axis="y")
b.set_ylim(0, max(g_bad) * 1.32)
for i_, w in enumerate(WS):
    b.annotate(f"{g_bad[i_] - g_ok[i_]:.1f}", xy=(i_ + 0.19, g_bad[i_]), xytext=(0, 3),
               textcoords="offset points", ha="center", fontsize=8, color=C["x"])

fig.tight_layout()
figure(fig, "fig27_5_1")
