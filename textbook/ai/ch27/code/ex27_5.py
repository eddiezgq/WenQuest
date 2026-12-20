"""算例 27.5.1：图特征的两面——真提升，和偷来的提升（27.5 节）。

一件事：**共享设备／地址的图特征确实有用；但同一组特征，只要让它多看一眼未来，
“提升”就会翻倍——而那多出来的一半，上线那天就没有了。**

三套特征，别的全一样，只差图那两列：

* **不用图**：金额、时段、几个干扰特征；
* **合法图特征**：同一台设备／同一个地址在**过去** 72 小时里出现过多少次
  （上线时算得出来：历史就在库里）；
* **泄漏版**：把窗口改成**前后各 72 小时**——定义只多了一句“也数后面的”，
  上线时却根本算不出来（后半个窗口还没发生）。

两者之差，就是**未来的边偷来的那部分**。本算例把它量出来。
划分口径：按时间切，前 70% 训练、后 30% 测试。
"""
import numpy as np

from _ch27 import (LogReg, base_features, degree_future, degree_past, graph_features,
                   pr_auc, recall_at_budget, roc_auc, txn_stream)
from bookout import out

N, FRAUD_RATE, SEED, TRAIN_FRAC, WINDOW_H = 200_000, 0.004, 1, 0.70, 72.0
v = {"n_txn": N, "fraud_rate_assumed": FRAUD_RATE, "window_h": WINDOW_H}

d = txn_stream(N, FRAUD_RATE, seed=SEED)
y = d["y"]
X = base_features(d)
G_ok = graph_features(d, leak=False, window_h=WINDOW_H)
G_bad = graph_features(d, leak=True, window_h=WINDOW_H)
cut = int(N * TRAIN_FRAC)
tr, te = slice(0, cut), slice(cut, None)
yt = y[te]
days = float((d["t"][-1] - d["t"][cut]) / 24.0)
BUDGET = int(round(20 * days))                       # 运营预算：每天 20 单
v["n_fraud_test"], v["days_test"], v["budget"] = int(yt.sum()), days, BUDGET
print(f"测试期 {days:.1f} 天、欺诈 {v['n_fraud_test']} 笔；"
      f"考核口径固定成**每天复核 20 单**（共 {BUDGET} 单）")

# ---------- 先看看两种图特征本身差在哪
dev_ok = degree_past(d["device"], d["t"], WINDOW_H)
dev_bad = degree_future(d["device"], d["t"], WINDOW_H)
v["dev_deg_fraud_past"] = float(dev_ok[y].mean())
v["dev_deg_fraud_future"] = float(dev_bad[y].mean())
v["dev_deg_normal_past"] = float(dev_ok[~y].mean())
v["dev_deg_normal_future"] = float(dev_bad[~y].mean())
first_of_ring = np.zeros(N, bool)
for r in np.unique(d["ring"][d["ring"] >= 0]):
    first_of_ring[np.flatnonzero(d["ring"] == r)[0]] = True
v["first_past_zero_pct"] = 100.0 * float((dev_ok[first_of_ring] == 0).mean())
v["first_future_mean"] = float(dev_bad[first_of_ring].mean())
print(f"\n设备度：欺诈 {v['dev_deg_fraud_past']:.2f}（只看过去）对 "
      f"{v['dev_deg_fraud_future']:.2f}（看前后）；正常 {v['dev_deg_normal_past']:.2f} 对 "
      f"{v['dev_deg_normal_future']:.2f}")
print("  两列的均值正好差一倍，而且两类都差一倍——这是个**恒等式**（每条边被两头各数一次），"
      "不是信息。泄漏不在均值上，在它落到谁头上：")
print(f"  **团伙的第一笔**：只看过去时 {v['first_past_zero_pct']:.0f}% 的度是 0（看不出任何异常），"
      f"看前后就有 {v['first_future_mean']:.1f} 个邻居——泄漏偷的就是这一口")

# ---------- 三套特征
SETS = {"none": ("不用图", X),
        "legit": ("合法图特征（只用过去的边）", np.column_stack([X, G_ok])),
        "leak": ("泄漏版（用了未来的边）", np.column_stack([X, G_bad]))}
print(f"\n特征                              ROC    PR     每天 20 单的召回率   命中率")
for k, (name, Z) in SETS.items():
    s = LogReg(n_iter=500).fit(Z[tr], y[tr]).logit(Z[te])
    r = recall_at_budget(yt, s, BUDGET)
    v[f"roc_{k}"], v[f"pr_{k}"] = roc_auc(yt, s), pr_auc(yt, s)
    v[f"rec_{k}"], v[f"hit_{k}"] = r["recall"], r["hit_rate"]
    print(f"{name:<34}{v[f'roc_{k}']:.3f}  {v[f'pr_{k}']:.3f}"
          f"{v[f'rec_{k}'] * 100:16.1f}%{v[f'hit_{k}'] * 100:10.1f}%")

v["gain_legit_pp"] = (v["rec_legit"] - v["rec_none"]) * 100
v["gain_leak_pp"] = (v["rec_leak"] - v["rec_none"]) * 100
v["stolen_pp"] = v["gain_leak_pp"] - v["gain_legit_pp"]
v["leak_over_legit"] = v["gain_leak_pp"] / v["gain_legit_pp"]
v["stolen_share_pct"] = 100.0 * v["stolen_pp"] / v["gain_leak_pp"]
assert v["gain_legit_pp"] > 2.0, "合法图特征必须有实打实的提升，否则这一条被推翻了"
assert v["gain_leak_pp"] > v["gain_legit_pp"] + 2.0, \
    "泄漏版的提升必须明显更大，否则这一条被推翻了"
print(f"\n合法图特征：召回率 ＋{v['gain_legit_pp']:.1f} 个百分点——**这是真提升，上线还在**")
print(f"泄漏版：    召回率 ＋{v['gain_leak_pp']:.1f} 个百分点"
      f"（是合法版的 {v['leak_over_legit']:.2f} 倍）")
print(f"**两者之差 {v['stolen_pp']:.1f} 个百分点，就是未来的边偷来的那部分**——"
      f"占泄漏版全部提升的 {v['stolen_share_pct']:.0f}%，上线当天它会原样蒸发。")

# ---------- 窗口一拉长，偷得更多
print(f"\n窗口（小时）  合法版提升（百分点）  泄漏版提升（百分点）  偷来的")
for w in (24.0, 48.0, 72.0, 120.0):
    rec = {}
    for leak in (False, True):
        Z = np.column_stack([X, graph_features(d, leak=leak, window_h=w)])
        s = LogReg(n_iter=500).fit(Z[tr], y[tr]).logit(Z[te])
        rec[leak] = recall_at_budget(yt, s, BUDGET)["recall"]
    tag = f"w{int(w)}"
    v[f"gain_legit_{tag}"] = (rec[False] - v["rec_none"]) * 100
    v[f"gain_leak_{tag}"] = (rec[True] - v["rec_none"]) * 100
    v[f"stolen_{tag}"] = v[f"gain_leak_{tag}"] - v[f"gain_legit_{tag}"]
    print(f"{w:>10.0f}{v[f'gain_legit_{tag}']:20.1f}{v[f'gain_leak_{tag}']:21.1f}"
          f"{v[f'stolen_{tag}']:12.1f}")
stolen_seq = [v[f"stolen_w{int(w)}"] for w in (24, 48, 72, 120)]
v["stolen_max_w"] = max((s, int(w)) for s, w in zip(stolen_seq, (24, 48, 72, 120)))[1]
v["stolen_monotone"] = bool(all(b >= a for a, b in zip(stolen_seq, stolen_seq[1:])))
print(f"偷来的那部分在 {v['stolen_max_w']} 小时上最大"
      f"（{max(stolen_seq):.1f} 个百分点）；"
      + ("随窗口单调变大。" if v["stolen_monotone"] else
         "**但它不是单调的**——窗口再拉宽，合法版和泄漏版一起回落，"
         "因为窗口一宽，公用终端的度也被拉高，把团伙的信号淹了。"))
print("要紧的不是哪个窗口偷得最多，而是：**每一档窗口上，泄漏版都比合法版高出一大截，"
      "而这一截在离线表上和真提升长得一模一样。**")

# ---------- 怎么查出来：同一组特征，按时间切 vs 随机切
Z = np.column_stack([X, G_bad])
rng = np.random.default_rng(2705)
perm = rng.permutation(N)
tr_r, te_r = perm[:cut], perm[cut:]
s_rand = LogReg(n_iter=500).fit(Z[tr_r], y[tr_r]).logit(Z[te_r])
v["rec_leak_randomsplit"] = recall_at_budget(y[te_r], s_rand, BUDGET)["recall"]
v["randsplit_minus_timesplit_pp"] = (v["rec_leak_randomsplit"] - v["rec_leak"]) * 100
v["split_check_works"] = bool(v["randsplit_minus_timesplit_pp"] > 5.0)
print(f"\n**一条被输出推翻的猜想**：我们原以为“换成按时间切，泄漏就会露馅”。"
      f"不会。同一套泄漏特征，随机切只比按时间切高 "
      f"{v['randsplit_minus_timesplit_pp']:+.1f} 个百分点，"
      f"按时间切照样给出 {v['rec_leak'] * 100:.1f}% 的漂亮召回。")
assert not v["split_check_works"], \
    "若换划分口径就能抓出这种泄漏，这一条要改写——本算例的输出说抓不出"
print("  道理是：泄漏在**特征的定义**里（这一列本身就看了后面 72 小时），不在划分口径里。"
      "按时间切只拦得住“用测试期的数据去训练”，拦不住“用未来的数据去造特征”。"
      "**要查这一种，只能逐列问一句：上线那一刻，这个数算得出来吗。**")

print("\n这个算例回答不了什么：真实系统里的泄漏比这刺眼得多也隐蔽得多——"
      "标签确认时滞（今天这笔要等三周才确认是欺诈）、被下游补写回去的字段、"
      "按全量数据算的归一化参数，都会从另一条路漏进来；"
      "本算例只演示了“未来的边”这一种，也没回答窗口该定多宽。")

out(**v)
