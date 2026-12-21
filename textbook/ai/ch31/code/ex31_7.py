"""算例 31.7.1：系统该在什么时候说"不知道"（31.7 节）。**全书落在这张图上。**

前面三十章反复出现同一种处境：模型给了一个答案，而我们不知道它靠不靠得住。
第 26 章用可靠性图问"说 0.7 的那些，真有七成吗"；第 27 章问"每天只看得过来 N 单，
该看哪 N 单"；第 30 章问"预警发不发"。这一节把它们收到一个动作上：

  **让模型在没把握的时候弃权。**

三件事：
  1. **覆盖率—精度曲线**：按置信度从高到低排队，只回答前 c 比例，精度升到多少；
  2. **弃权不是免费的**：被放弃的那一部分里，本来答对的有多少；
  3. **置信度本身准不准**：温度缩放之前与之后，这条曲线动不动——
     一个连自己都估不准的置信度，拿来排队就是瞎排。
"""
import numpy as np

from _ch31 import (MLP, abstain_curve, coverage_for_accuracy, ece, fit_temperature,
                   make_images, temperature_scale)
from bookout import out

SEED = 0
N = 9000
N_TR, N_VA = 5000, 1500
NOISE = 0.62                 # 任务要够难，弃权才有意义
TARGETS = (0.95, 0.98, 0.99)

im = make_images(SEED, n=N, noise=NOISE)
Xtr, ytr = im["X"][:N_TR], im["y"][:N_TR]
Xva, yva = im["X"][N_TR:N_TR + N_VA], im["y"][N_TR:N_TR + N_VA]
Xte, yte = im["X"][N_TR + N_VA:], im["y"][N_TR + N_VA:]

model = MLP(seed=SEED)
model.fit(Xtr, ytr, epochs=30, seed=SEED)

logit_te = model.logits(Xte)
P_te = temperature_scale(logit_te, 1.0)
pred = P_te.argmax(axis=1)
conf = P_te.max(axis=1)

v = {"noise": NOISE, "n_train": N_TR, "n_val": N_VA, "n_test": int(yte.size),
     "full_acc": float((pred == yte).mean())}
print(f"任务调难（噪声 {NOISE:.2f}），全答的精度只有 {v['full_acc']:.3f}——"
      f"这才是需要弃权的场合。")

# ================================================================ 一、覆盖率—精度
curve = abstain_curve(conf, yte, pred)
print("\n【一、只回答最有把握的那一部分】")
print("覆盖率   这部分的精度   被放弃的里面本来能答对的占全体")
for c in (1.0, 0.9, 0.75, 0.5, 0.25, 0.1):
    i = int(np.argmin(np.abs(curve["coverage"] - c)))
    cov = float(curve["coverage"][i])
    acc = float(curve["accuracy"][i])
    lost = float(curve["lost_correct_frac"][i])
    tag = f"{int(round(c * 100)):03d}"
    v[f"acc_at_cov{tag}"] = acc
    v[f"lost_at_cov{tag}"] = lost
    print(f"{cov:7.2f}{acc:15.3f}{lost:28.3f}")

for t in TARGETS:
    c = coverage_for_accuracy(curve, t)
    key = f"cov_for_acc{int(round(t * 100)):02d}"
    v[key] = c if c is not None else float("nan")
    s = "达不到" if c is None else f"{c:.2f}"
    print(f"  要把精度做到 {t:.0%}，最多还能回答 {s}")

v["acc_gain_half"] = v["acc_at_cov050"] - v["full_acc"]
print(f"\n只回答一半，精度从 {v['full_acc']:.3f} 升到 {v['acc_at_cov050']:.3f}"
      f"（+{v['acc_gain_half']:.3f}）；代价是另一半里**本来能答对的那 "
      f"{v['lost_at_cov050']:.1%} 也一起丢了**。")
assert v["acc_at_cov050"] > v["full_acc"], "弃权应当提高被回答那部分的精度"
assert v["lost_at_cov050"] > 0.1, "弃权一定会把对的一起丢掉——这个代价要印出来"

# ================================================================ 二、置信度准不准
T = fit_temperature(model.logits(Xva), yva)
P_cal = temperature_scale(logit_te, T)
conf_cal = P_cal.max(axis=1)
v["temperature"] = float(T)
v["ece_before"] = ece(conf, (pred == yte).astype(int))
v["ece_after"] = ece(conf_cal, (P_cal.argmax(axis=1) == yte).astype(int))
v["ece_change_pct"] = (v["ece_after"] / max(v["ece_before"], 1e-12) - 1) * 100

print(f"\n【二、置信度本身准不准】在验证集上挑出来的温度 T = {v['temperature']:.2f}，"
      f"校准误差从 {v['ece_before']:.4f} 变成 {v['ece_after']:.4f}"
      f"（{v['ece_change_pct']:+.0f}%）。")

curve_cal = abstain_curve(conf_cal, yte, P_cal.argmax(axis=1))
print("\n覆盖率   校准前的精度   校准后的精度")
for c in (0.9, 0.75, 0.5, 0.25):
    i = int(np.argmin(np.abs(curve["coverage"] - c)))
    j = int(np.argmin(np.abs(curve_cal["coverage"] - c)))
    tag = f"{int(round(c * 100)):03d}"
    v[f"acc_cal_at_cov{tag}"] = float(curve_cal["accuracy"][j])
    print(f"{c:7.2f}{curve['accuracy'][i]:15.3f}{curve_cal['accuracy'][j]:15.3f}")

v["cal_curve_shift_half"] = v["acc_cal_at_cov050"] - v["acc_at_cov050"]
print(f"\n**这一条和预想不一样，照实写**：原以为“校准之后弃权会挑得更准”。"
      f"实测覆盖 50% 时两条曲线差 {v['cal_curve_shift_half']:+.4f}，"
      f"几乎重合。")
print("  原因：温度缩放是**单调变换**——它改每个分数的数值，不改它们的**先后次序**。"
      "而弃权只用到次序。**所以校准修的是“这个数该怎么读”，不是“该先信谁”**；"
      "两件事要分开说，第 26 章温度缩放那一节的结论在这里才算讲完整。")
assert abs(v["cal_curve_shift_half"]) < 0.02, \
    "单调的校准不改排序，弃权曲线应当几乎不动——这是本节要钉死的一点"

# ================================================================ 三、谁来接住被弃掉的那部分
print("\n【三、弃权只是把问题交出去，不是把问题解决掉】")
HUMAN_ACC = 0.92            # 显式假设：人工复核的正确率
v["human_acc"] = HUMAN_ACC
print(f"假设被弃掉的交给人工复核，人工的正确率是 {HUMAN_ACC:.0%}（**这是假设，不是实测**）。")
print("覆盖率   机器答的精度   整条流水线的精度   人工要看多少比例")
best = (None, -1.0)
for i in range(curve["coverage"].size):
    cov = float(curve["coverage"][i])
    acc = float(curve["accuracy"][i])
    total = cov * acc + (1 - cov) * HUMAN_ACC
    if total > best[1]:
        best = (cov, total)
    if abs(cov - round(cov, 1)) < 0.03 and round(cov * 10) % 2 == 0:
        print(f"{cov:7.2f}{acc:15.3f}{total:19.3f}{1 - cov:18.2f}")
v["best_coverage"] = float(best[0])
v["best_total_acc"] = float(best[1])
v["human_load"] = 1.0 - float(best[0])
print(f"\n整条流水线最准的那一档：机器回答 {v['best_coverage']:.0%}、"
      f"人工接手 {v['human_load']:.0%}，总精度 {v['best_total_acc']:.3f}。")
print("  **这一档的位置由人工的正确率决定，不由模型决定**："
      "人工越准，就该让机器少答一点；人工也不准的时候，弃权根本没有去处。"
      "第 27 章“每天只复核得过来 N 单”是同一笔账的另一面——"
      "那里是人力有上限，这里是人力有误差。")

print("\n**全书落在这里**：前面三十章量过各式各样的“不可靠”——"
      "数据是上一轮决策的产物、指标换个口径就变、分组一拆总体成绩就塌、"
      "解释对不对得上模型要另外验、公平的三条判据互相打架。"
      "它们指向同一个工程动作：**让系统知道自己什么时候不知道，并且有地方把它交出去。**")

print("\n**这个算例回答不了什么**：弃权的门槛该定在哪，取决于两类错误的代价与"
      "接手方的能力，本算例的人工正确率是假设的；"
      "它也没有回答“被弃权的人怎么办”——在公共服务里，"
      "“系统说不知道”对当事人意味着多等一轮，这笔账在第 29、30 章。")

out(**v)
