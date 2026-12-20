"""算例 27.2.1：每天只复核得过来 N 单——运营要的是这个数（27.2 节）。

一件事：**“哪个模型好”这句话，在给定复核预算之前没有答案。**

反欺诈的人工复核队伍是有限的：一天能看 10 单就是 10 单。所以业务要的不是曲线下面积，
是“在我这个预算里，抓到了全部欺诈的百分之几”（召回率）和“看的这些单里有多少是真的”
（命中率）。本算例把三个模型放到同一条预算轴上扫一遍，看排名怎么换。

三个模型刻意做成**各有各的毛病**，这才是真实的样子：

* **甲 · 名单规则**：历史案件确认过的设备名单（只覆盖一部分团伙，还混进了几台正常设备），
  名单内按金额从大到小看。极准，但**有天花板**——名单之外它什么也不知道。
* **乙 · 金额＋时段的逻辑回归**：覆盖面宽，但没有任何关系信息。
* **丙 · 全特征逻辑回归**：金额、时段，再加上共享设备／地址的图特征（只用过去的边）。

划分口径与算例 27.1 同：按时间切，前 70% 训练、后 30% 测试。
"""
import numpy as np

from _ch27 import (LogReg, base_features, graph_features, pr_auc,
                   recall_at_budget, roc_auc, txn_stream)
from bookout import T, out

N, FRAUD_RATE, SEED, TRAIN_FRAC, WINDOW_H = 200_000, 0.004, 1, 0.70, 72.0
v = {"n_txn": N, "fraud_rate_assumed": FRAUD_RATE, "window_h": WINDOW_H}

d = txn_stream(N, FRAUD_RATE, seed=SEED)
y = d["y"]
X = base_features(d)
G = graph_features(d, window_h=WINDOW_H)
cut = int(N * TRAIN_FRAC)
tr, te = slice(0, cut), slice(cut, None)
yt = y[te]
days = float((d["t"][-1] - d["t"][cut]) / 24.0)
v["n_test"], v["n_fraud_test"], v["days_test"] = N - cut, int(yt.sum()), days
print(f"测试期 {days:.1f} 天，{v['n_test']:,} 笔交易，其中欺诈 {v['n_fraud_test']} 笔")

# ---------- 三个模型
rank_amt = np.argsort(np.argsort(d["amount"][te])) / len(yt)       # 名单内的排序用
s_a = d["blacklisted"][te].astype(float) + 0.4 * rank_amt
Zb = X[:, :4]
s_b = LogReg(n_iter=500).fit(Zb[tr], y[tr]).logit(Zb[te])
Zc = np.column_stack([X, G])
s_c = LogReg(n_iter=500).fit(Zc[tr], y[tr]).logit(Zc[te])
MODELS = {"a": (T("甲 · 名单规则", "A · blacklist rule"), s_a),
          "b": (T("乙 · 金额+时段", "B · amount + hour"), s_b),
          "c": (T("丙 · 全特征+图", "C · all features + graph"), s_c)}
v["n_blacklist_hits_test"] = int(d["blacklisted"][te].sum())
v["blacklist_precision"] = float(yt[d["blacklisted"][te]].mean())
print(f"名单在测试期命中 {v['n_blacklist_hits_test']} 单，其中 "
      f"{v['blacklist_precision'] * 100:.0f}% 真是欺诈——**很准，但它只认得这些**")

for k, (name, s) in MODELS.items():
    v[f"roc_{k}"], v[f"pr_{k}"] = roc_auc(yt, s), pr_auc(yt, s)
best_auc = max("abc", key=lambda k: v[f"roc_{k}"])
best_pr = max("abc", key=lambda k: v[f"pr_{k}"])
v["best_by_roc"], v["best_by_pr"] = MODELS[best_auc][0], MODELS[best_pr][0]
print(f"\n先按曲线下面积选一次（**这正是报告上最常见的做法**）：")
for k, (name, _s) in MODELS.items():
    print(f"  {name:<16}ROC {v[f'roc_{k}']:.3f}   PR {v[f'pr_{k}']:.3f}")
print(f"  按 ROC 选中：{v['best_by_roc']}；按 PR 选中：{v['best_by_pr']}")

# ---------- 预算一扫到底
DAILY = [2, 5, 10, 20, 50, 100, 200]
print(f"\n每天复核单数   " + "".join(f"{MODELS[k][0]:>22}" for k in "abc"))
print(f"{'':14}" + "".join(f"{'召回率   命中率':>20}" for _ in "abc"))
ranks = []
for b in DAILY:
    tot = int(round(b * days))
    row = []
    for k in "abc":
        r = recall_at_budget(yt, MODELS[k][1], tot)
        v[f"rec_{k}_d{b}"], v[f"hit_{k}_d{b}"] = r["recall"], r["hit_rate"]
        row.append(f"{r['recall'] * 100:12.1f}%{r['hit_rate'] * 100:8.1f}%")
    order = tuple(sorted("abc", key=lambda k: -v[f"rec_{k}_d{b}"]))
    ranks.append(order)
    v[f"budget_total_d{b}"] = tot
    v[f"rank_d{b}"] = "".join(order)
    print(f"{b:>6}（共 {tot:5d} 单）" + "".join(row) + f"   排名 {''.join(order)}")

v["n_distinct_ranks"] = len(set(ranks))
v["rank_small"], v["rank_large"] = "".join(ranks[0]), "".join(ranks[-1])
assert v["n_distinct_ranks"] > 1, \
    "排名在不同预算下必须会变——若不变，这个算例的结论就被推翻了，要照实报"
print(f"\n**排名在预算轴上换了 {v['n_distinct_ranks']} 种**："
      f"小预算（每天 {DAILY[0]} 单）是 {v['rank_small']}，"
      f"大预算（每天 {DAILY[-1]} 单）是 {v['rank_large']}。"
      f"“哪个模型好”这句话，在给定预算之前没有答案。")

# ---------- 按面积选出来的那个，在各预算下是不是最好的
hits = 0
print(f"\n按 ROC 选出来的是{v['best_by_roc']}，它在各预算下是不是最好的：")
for b in DAILY:
    top = max("abc", key=lambda k: v[f"rec_{k}_d{b}"])
    ok = top == best_auc
    hits += ok
    v[f"auc_pick_best_d{b}"] = bool(ok)
    gap = (v[f"rec_{top}_d{b}"] - v[f"rec_{best_auc}_d{b}"]) * 100
    print(f"  每天 {b:>3} 单：{'是' if ok else '不是，' + MODELS[top][0] + f' 高 {gap:.1f} 个百分点'}")
v["auc_pick_best_frac_pct"] = 100.0 * hits / len(DAILY)
v["auc_pick_wrong_n"] = len(DAILY) - hits
print(f"  **{len(DAILY)} 档预算里有 {v['auc_pick_wrong_n']} 档，按面积选出来的不是最好的那个。**")

# ---------- 预算翻倍换来多少召回
print(f"\n预算翻倍（每天 10 单 → 20 单）换来多少：")
for k in "abc":
    v[f"dbl_gain_pp_{k}"] = (v[f"rec_{k}_d20"] - v[f"rec_{k}_d10"]) * 100
    v[f"dbl_ratio_{k}"] = v[f"rec_{k}_d20"] / max(v[f"rec_{k}_d10"], 1e-9)
    print(f"  {MODELS[k][0]:<16}召回率 {v[f'rec_{k}_d10'] * 100:5.1f}% → "
          f"{v[f'rec_{k}_d20'] * 100:5.1f}%（＋{v[f'dbl_gain_pp_{k}']:.1f} 个百分点，"
          f"{v[f'dbl_ratio_{k}']:.2f} 倍）")
v["dbl_gain_pp_best"] = max(v[f"dbl_gain_pp_{k}"] for k in "abc")
# 换个模型值多少预算：丙在每天 10 单上的召回，乙要多少预算才追得上
target = v["rec_c_d10"]
need = next((b for b in DAILY if v[f"rec_b_d{b}"] >= target), None)
v["b_budget_to_match_c"] = need if need else -1
if need:
    v["b_budget_multiple"] = need / 10.0
    print(f"  **换模型比加人便宜**：乙要做到丙在每天 10 单上的召回（{target * 100:.1f}%），"
          f"预算得开到每天 {need} 单——{v['b_budget_multiple']:.0f} 倍的人力。")
else:
    v["b_budget_multiple"] = float("nan")
    print(f"  乙在本算例扫过的最大预算（每天 {DAILY[-1]} 单）之内，都追不上丙的每天 10 单。")

print("\n这个算例回答不了什么：复核一单的成本、误扰一个客户的代价、欺诈一笔的损失，"
      "这三个数本算例一个都没有，所以它只能告诉你“在给定预算下谁更强”，"
      "不能告诉你“预算该定多少”；名单规则的天花板在真实系统里还会随名单维护节奏变，"
      "这里按静态名单算。")

out(**v)
