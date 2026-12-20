"""算例 26.5.1：模型吐出来的“概率”不是概率（26.5 节）。

本算例要分清两件常被混为一谈的事：

* **区分度**：高风险的人排在低风险的人前面吗？曲线下面积量的是这个。
* **校准**：说“0.7”的那一批人里，真有七成出事吗？期望校准误差量的是这个。

一个模型可以排得很好而说的话全不作数。**而且把概率重新标定一遍，区分度一点都不会变**——
因为标定是单调变换，它一个人的名次都没动。这就是本节要钉死的那一点。

**一条被自己的输出推翻的结论**：我们原本写的是“做温度缩放，校准明显变好”。
在本算例的主场景里**它反而变差了**：温度缩放只有一个参数，治得了“过度自信”，
治不了“训练集被富集过”带来的整体偏移。多加一个截距（Platt 缩放）才治得了。
照实报在下面，没有改数去迁就原来的结论。

**显式假设**：部署人群患病率 6%，信噪比 sep=2.0；模型是在一个阳性被富集到 35% 的
训练集上得到的，而且过度自信（对数几率被放大 1.6 倍）。都不是任何真实数据的数字。
"""
import numpy as np

from _ch26 import (apply_platt, apply_temperature, auc, bayes_params, cohort, ece,
                   fit_platt, fit_temperature, metrics, nll, reliability, score,
                   sigmoid, at_threshold)
from bookout import out

PREV, SEP, N = 0.06, 2.0, 60_000
OVER = 1.6                 # 过度自信的倍数——**显式假设**
TRAIN_PREV = 0.35          # 训练集被富集到的患病率——**显式假设**

y, x = cohort(N, PREV, SEP, seed=41)
w_true, b_true = bayes_params(PREV, SEP)              # 这群人的真后验
w_tr, b_tr = bayes_params(TRAIN_PREV, SEP)            # 模型以为的后验（富集过的训练集）
p_raw = score(x, OVER * w_tr, OVER * b_tr)            # 再放大 1.6 倍：过度自信
p_true = score(x, w_true, b_true)

half = N // 2                                         # 前一半当校准集，后一半当测试集
v = {"prev": PREV, "sep": SEP, "n": N, "over": OVER, "train_prev": TRAIN_PREV,
     "n_calib": half, "n_test": N - half,
     "prev_test": float(np.mean(y[half:]))}

print(f"{N:,} 人，部署人群患病率 {PREV:.0%}；模型来自富集到 {TRAIN_PREV:.0%} 的训练集，"
      f"而且对数几率被放大 {OVER} 倍")
print(f"前 {half:,} 人当校准集，后 {N - half:,} 人当测试集（测试集实际患病率 "
      f"{v['prev_test']:.2%}）\n")

v["mean_p_raw"] = float(np.mean(p_raw[half:]))
v["mean_p_true"] = float(np.mean(p_true[half:]))
v["overshoot"] = v["mean_p_raw"] / v["prev_test"]
print(f"**第一眼就不对**：模型给出的平均概率 {v['mean_p_raw']:.3f}，"
      f"而这群人里实际阳性 {v['prev_test']:.3f}——高估 {v['overshoot']:.1f} 倍"
      f"（真后验的平均值是 {v['mean_p_true']:.3f}，和实际对得上）")

# ================================================================ 一、校准前
v["ece_raw"] = ece(y[half:], p_raw[half:])
v["auc_raw"] = auc(y[half:], p_raw[half:])
v["nll_raw"] = nll(y[half:], p_raw[half:])
print(f"\n校准前（测试集）：期望校准误差 {v['ece_raw']:.4f}，曲线下面积 "
      f"{v['auc_raw']:.4f}，负对数似然 {v['nll_raw']:.4f}")

# ================================================================ 二、温度缩放——**这一条没成**
T = fit_temperature(y[:half], p_raw[:half])
p_temp = apply_temperature(p_raw[half:], T)
v["temp_T"] = T
v["ece_temp"] = ece(y[half:], p_temp)
v["auc_temp"] = auc(y[half:], p_temp)
v["nll_temp"] = nll(y[half:], p_temp)
v["ece_temp_change_pct"] = (v["ece_temp"] / v["ece_raw"] - 1) * 100
print(f"温度缩放：拟出 T = {T:.3f}；期望校准误差 {v['ece_raw']:.4f} → "
      f"{v['ece_temp']:.4f}（{v['ece_temp_change_pct']:+.0f}%），"
      f"负对数似然 {v['nll_raw']:.4f} → {v['nll_temp']:.4f}")
v["temp_failed"] = bool(v["ece_temp"] >= v["ece_raw"])
assert v["temp_failed"], \
    ("本算例的主场景里温度缩放并没有改善期望校准误差——如果哪天它改善了，"
     "正文那一段要跟着改，不要反过来改数")
print("**这一条被输出推翻了。** 温度缩放只有一个参数，它只能把对数几率整体拉伸/压缩；"
      "本场景的毛病里有一半是**整体平移**（训练集被富集过），拉伸治不了平移。"
      "它把负对数似然降下来了，却把期望校准误差弄得更差——"
      "**两把尺子在这里给出相反的结论，这本身就是要讲的东西。**")

# ================================================================ 三、Platt 缩放——多一个截距就治住了
A, C = fit_platt(y[:half], p_raw[:half])
p_cal = apply_platt(p_raw[half:], A, C)
v["platt_a"], v["platt_c"] = A, C
v["ece_cal"] = ece(y[half:], p_cal)
v["auc_cal"] = auc(y[half:], p_cal)
v["nll_cal"] = nll(y[half:], p_cal)
v["ece_gain"] = v["ece_raw"] / v["ece_cal"]
v["mean_p_cal"] = float(np.mean(p_cal))
print(f"\nPlatt 缩放（多一个截距）：拟出 a = {A:.3f}、c = {C:.3f}；"
      f"期望校准误差 {v['ece_raw']:.4f} → {v['ece_cal']:.4f}（好 {v['ece_gain']:.0f} 倍），"
      f"负对数似然 {v['nll_raw']:.4f} → {v['nll_cal']:.4f}")
print(f"校准后的平均概率 {v['mean_p_cal']:.4f}，实际阳性比例 {v['prev_test']:.4f}——对上了")
assert v["ece_gain"] > 5.0, "校准要明显变好（这一条成立的是 Platt 缩放，不是温度缩放）"

# ================================================================ 四、区分度一个点都没动
v["auc_change_temp"] = abs(v["auc_temp"] - v["auc_raw"])
v["auc_change_cal"] = abs(v["auc_cal"] - v["auc_raw"])
assert v["auc_change_temp"] < 1e-9 and v["auc_change_cal"] < 1e-9, \
    "标定是单调变换，排序一个都不动，曲线下面积必须分毫不变"
print(f"\n**区分度一个点都没动**：曲线下面积校准前 {v['auc_raw']:.6f}，"
      f"温度缩放后 {v['auc_temp']:.6f}，Platt 缩放后 {v['auc_cal']:.6f}"
      f"（差 {v['auc_change_cal']:.1e}）——标定是单调变换，它一个人的名次都没改。")
print("**所以“曲线下面积 0.92”这句话，对“模型说 0.7 的那批人里有没有七成出事”"
      "完全不置一词。校准和区分是两件事，报告里要分别报。**")

# ================================================================ 五、可靠性曲线上的数
print("\n可靠性曲线（测试集，10 箱）：")
print("箱       样本数   校准前 平均预测/实际   Platt 后 平均预测/实际")
r0 = reliability(y[half:], p_raw[half:], 10)
r1 = reliability(y[half:], p_cal, 10)
for bix in range(10):
    if r0["count"][bix] < 30 and r1["count"][bix] < 30:
        continue
    v[f"bin{bix}_conf_raw"] = float(r0["conf"][bix]) if r0["count"][bix] else float("nan")
    v[f"bin{bix}_frac_raw"] = float(r0["frac"][bix]) if r0["count"][bix] else float("nan")
    print(f"{bix / 10:.1f}–{(bix + 1) / 10:.1f}{r0['count'][bix]:9.0f}"
          f"{r0['conf'][bix]:14.3f} /{r0['frac'][bix]:7.3f}"
          f"{r1['conf'][bix]:17.3f} /{r1['frac'][bix]:7.3f}")

# 最高那一箱：模型说得最有把握的地方错得最离谱
m0 = r0["count"] > 30
top = int(np.max(np.flatnonzero(m0)))
v["top_bin_conf_raw"] = float(r0["conf"][top])
v["top_bin_frac_raw"] = float(r0["frac"][top])
v["top_bin_gap"] = v["top_bin_conf_raw"] - v["top_bin_frac_raw"]
print(f"校准前最高的那一箱：模型平均说 {v['top_bin_conf_raw']:.3f}，"
      f"实际只有 {v['top_bin_frac_raw']:.3f}——差 {v['top_bin_gap']:.3f}")

# ================================================================ 六、这件事为什么要紧：阈值跟着错
# 算例 26.2 的闭式解：代价比 20:1 时最优阈值应当是 1/21
C_FN, C_FP = 20, 1
thr_closed = C_FP / (C_FN + C_FP)
v["thr_closed"] = thr_closed
for tag, pp in (("raw", p_raw[half:]), ("cal", p_cal)):
    tab = at_threshold(y[half:], pp, thr_closed)
    mt = metrics(tab)
    v[f"sens_at_closed_{tag}"] = mt["sens"]
    v[f"fn_at_closed_{tag}"] = tab["fn"]
    v[f"cost_at_closed_{tag}"] = C_FN * tab["fn"] + C_FP * tab["fp"]
v["cost_penalty_pct"] = (v["cost_at_closed_raw"] / v["cost_at_closed_cal"] - 1) * 100
print(f"\n接着算例 26.2：代价比 {C_FN}:{C_FP} 时闭式最优阈值是 {thr_closed:.4f}。"
      f"直接把这个阈值用在**没校准**的概率上，灵敏度 {v['sens_at_closed_raw']:.3f}、"
      f"漏诊 {v['fn_at_closed_raw']:.0f} 人、总代价 {v['cost_at_closed_raw']:.0f}；"
      f"用在校准过的概率上，灵敏度 {v['sens_at_closed_cal']:.3f}、"
      f"漏诊 {v['fn_at_closed_cal']:.0f} 人、总代价 {v['cost_at_closed_cal']:.0f}")
print(f"**差 {abs(v['cost_penalty_pct']):.0f}%。** 概率不准，按代价比定阈值这套办法就失灵了——"
      "这才是“校准”在医疗里要紧的地方：它不是报告上好看一点，它直接决定叫谁回来。")

# ================================================================ 七、换一种毛病：只有过度自信时，温度缩放是管用的
p_over = sigmoid(2.2 * (w_true * x + b_true))      # 只放大，不平移
T2 = fit_temperature(y[:half], p_over[:half])
v["ece_over_raw"] = ece(y[half:], p_over[half:])
v["ece_over_temp"] = ece(y[half:], apply_temperature(p_over[half:], T2))
v["temp_T_pure"] = T2
v["ece_over_gain"] = v["ece_over_raw"] / v["ece_over_temp"]
print(f"\n对照组（毛病只有过度自信、没有富集偏移）：温度缩放拟出 T = {T2:.3f}，"
      f"期望校准误差 {v['ece_over_raw']:.4f} → {v['ece_over_temp']:.4f}"
      f"（好 {v['ece_over_gain']:.1f} 倍）")
assert v["ece_over_gain"] > 3.0, "只有过度自信这一种毛病时，温度缩放确实管用"
print("**所以结论要改写成**：温度缩放不是“校准”的同义词，它只治得了它那一种毛病；"
      "标定方法要配毛病来挑，而挑之前得先把可靠性曲线画出来看。")

print("\n这个算例回答不了什么：真实的校准漂移是随时间、随设备、随科室一起走的，"
      "在一个固定的校准集上标定好，换一家医院又会偏；而且期望校准误差本身依赖分箱方式，"
      "箱子数一改数就变，它只适合在同一套分箱下做前后对比，不适合跨研究比大小。"
      "本算例也没有比较任何模型与任何人的高下。")

out(**v)
