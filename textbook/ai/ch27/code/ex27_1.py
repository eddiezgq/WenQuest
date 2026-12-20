"""算例 27.1.1：欺诈占千分之几时，准确率这把尺子已经坏了（27.1 节）。

一件事：**在极不平衡的数据上，“准确率 99.6%”可以是“什么都没做”，而同一个模型的
ROC 曲线下面积与 PR 曲线下面积给出完全相反的印象。**

“全判正常”这个模型一行代码都不用写，它的准确率等于 1 − 欺诈占比。本算例把它算出来，
再训一个真模型，把它的 ROC 与 PR 两个面积并排报——一个看着很体面，一个贴着地板。
差别不在模型，在**这两条曲线分母里装的是什么**：ROC 的横轴分母是正常交易（几十万笔），
PR 的横轴分母是欺诈（几百笔）。

数据是**合成的**（见 ``_ch27.txn_stream``），公开数据集的数在 ``tab27_1.py`` 里，不在这儿。
划分口径：**按时间切**，前 70% 训练、后 30% 测试——欺诈是成团出现的，随机切会把同一个
团伙的交易分到两边。
"""
import numpy as np

from _ch27 import (LogReg, base_features, confusion, pr_auc, precision_recall,
                   roc_auc, txn_stream)
from bookout import out

N, FRAUD_RATE, SEED, TRAIN_FRAC = 200_000, 0.004, 1, 0.70
v = {"n_txn": N, "fraud_rate_assumed": FRAUD_RATE, "train_frac": TRAIN_FRAC}

d = txn_stream(N, FRAUD_RATE, seed=SEED)
y = d["y"]
v["n_fraud"] = int(d["n_fraud"])
v["fraud_pct"] = 100.0 * d["fraud_rate"]
v["one_in"] = 1.0 / d["fraud_rate"]
print(f"**显式假设**：{v['n_txn']:,} 笔合成交易，欺诈 {v['n_fraud']} 笔，"
      f"占 {v['fraud_pct']:.3f}%（约每 {v['one_in']:.0f} 笔 1 笔）")

# ---------- 一、“全判正常”这个模型
tp, fp, tn, fn = confusion(y, np.zeros(N, bool))
v["acc_all_normal_pct"] = 100.0 * (tp + tn) / N
v["recall_all_normal_pct"] = 0.0
v["missed_all_normal"] = fn
print(f"\n模型一号“全判正常”（一行代码都不用写）：")
print(f"  准确率 {v['acc_all_normal_pct']:.3f}%，召回率 {v['recall_all_normal_pct']:.1f}%，"
      f"漏掉全部 {v['missed_all_normal']} 笔欺诈")
assert v["acc_all_normal_pct"] > 99.0, "不平衡数据上“全判正常”的准确率必须高得离谱——这是本算例的前提"
print("  **准确率 99% 以上，可它什么都没做**——所以本章口径第一条：不平衡数据上不报准确率")

# ---------- 二、一个真模型：同一份数据，两条曲线两种印象
cut = int(N * TRAIN_FRAC)
tr, te = slice(0, cut), slice(cut, None)
X = base_features(d)
v["n_train"], v["n_test"] = cut, N - cut
v["n_fraud_train"], v["n_fraud_test"] = int(y[tr].sum()), int(y[te].sum())
v["t_cut_day"] = float(d["t"][cut] / 24.0)
print(f"\n按时间切：前 {v['n_train']:,} 笔训练（含欺诈 {v['n_fraud_train']} 笔），"
      f"后 {v['n_test']:,} 笔测试（含欺诈 {v['n_fraud_test']} 笔），切点在第 {v['t_cut_day']:.1f} 天")

model = LogReg(n_iter=500).fit(X[tr], y[tr])
score = model.logit(X[te])
yt = y[te]

v["roc_auc"] = roc_auc(yt, score)
v["pr_auc"] = pr_auc(yt, score)
v["pr_baseline"] = float(yt.mean())             # 瞎猜的 PR 曲线下面积 = 测试集欺诈占比
v["roc_baseline"] = 0.5                          # 瞎猜的 ROC 曲线下面积
v["roc_lift"] = (v["roc_auc"] - v["roc_baseline"]) / v["roc_baseline"]
v["pr_lift"] = v["pr_auc"] / v["pr_baseline"]
print(f"\n同一个模型、同一批测试数据，两条曲线：")
print(f"  ROC 曲线下面积 {v['roc_auc']:.3f}（瞎猜 0.500）——看着很体面")
print(f"  PR  曲线下面积 {v['pr_auc']:.3f}（瞎猜 {v['pr_baseline']:.5f}）——贴着地板")
assert v["roc_auc"] > 0.80, "ROC 面积要高到“看着能上线”，否则这个对比不成立"
assert v["pr_auc"] < 0.40, "PR 面积要低到“一看就知道还差得远”"
assert v["roc_auc"] > 3 * v["pr_auc"], "两个数要给出完全不同的印象"
print(f"  **两个数差 {v['roc_auc'] / v['pr_auc']:.1f} 倍**：ROC 比瞎猜好 "
      f"{v['roc_lift'] * 100:.0f}%，PR 比瞎猜好 {v['pr_lift']:.0f} 倍——"
      f"后者才是“这个模型到底顶不顶用”")
print("  原因不在模型，在分母：ROC 的横轴分母是正常交易（几十万笔），"
      "PR 的横轴分母是欺诈（几百笔）。正常交易一多，假阳率就被稀释得看不见了。")

# ---------- 三、把阈值摆出来：同一个模型的三个工作点
print(f"\n阈值（概率）   判为欺诈   精确率    召回率   每抓到 1 笔要误扰多少正常客户")
for thr in (0.5, 0.8, 0.9, 0.95, 0.99):
    pred = model.prob(X[te]) >= thr
    prec, rec = precision_recall(yt, pred)
    tp_, fp_, _tn_, _fn_ = confusion(yt, pred)
    tag = str(thr).replace(".", "_")
    v[f"flag_{tag}"], v[f"prec_{tag}"], v[f"rec_{tag}"] = int(pred.sum()), prec, rec
    v[f"fp_per_tp_{tag}"] = fp_ / tp_ if tp_ else float("nan")
    print(f"{thr:10.2f}{pred.sum():11,}{prec * 100:9.2f}%{rec * 100:9.1f}%"
          f"{v[f'fp_per_tp_{tag}']:20.1f}")
v["fp_per_tp_at_half"] = v["fp_per_tp_0_5"]
print(f"**阈值不是模型的一部分，是决策**：同一个模型，阈值从 0.5 挪到 0.99，"
      f"误扰比从 {v['fp_per_tp_0_5']:.0f}:1 降到 {v['fp_per_tp_0_99']:.0f}:1，"
      f"召回率也从 {v['rec_0_5'] * 100:.0f}% 掉到 {v['rec_0_99'] * 100:.0f}%。"
      f"报指标不报阈值，等于什么都没报。")

# ---------- 四、把“准确率”再摆一次：真模型在 0.5 阈值上的准确率
pred_half = model.prob(X[te]) >= 0.5
tp_, fp_, tn_, fn_ = confusion(yt, pred_half)
v["acc_model_pct"] = 100.0 * (tp_ + tn_) / len(yt)
v["acc_gap_pp"] = 100.0 * (1 - yt.mean()) - v["acc_model_pct"]
print(f"\n真模型在 0.5 阈值上的准确率 {v['acc_model_pct']:.3f}%，"
      f"**比“全判正常”还低 {v['acc_gap_pp']:.2f} 个百分点**——因为它敢报警，就要付假阳的账。")
assert v["acc_model_pct"] < 100.0 * (1 - yt.mean()), \
    "一个有用的模型在不平衡数据上准确率反而更低——这正是准确率不能用的证据"
print("按准确率选模型，会选中那个什么都不做的。")

print("\n这个算例回答不了什么：合成数据里欺诈的三个弱信号是我们自己放进去的，"
      "真实欺诈的信号强度、分布漂移、标签确认时滞都不是这个样子；"
      "本算例也没回答“该用哪个阈值”——那要先知道一笔漏判和一次误扰各值多少，"
      "下一个算例把这件事换成运营能回答的形式：每天看得过来多少单。")

out(**v)
