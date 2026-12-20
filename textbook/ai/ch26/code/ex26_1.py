"""算例 26.1.1：患病率吃掉阳性预测值（26.1 节）。

一件事：**灵敏度与特异度一个数都没变，换一个人群，阳性预测值能从 0.89 掉到 0.08。**

灵敏度和特异度是“检测自己的性质”，报告上印的就是它们；可被叫去做进一步检查的人
关心的是另一个数——“我这个阳性，有多大可能是真的”。这个数叫阳性预测值，它**不是检测的性质**，
它取决于这群人里本来有多少人有病。本算例把同一套灵敏度/特异度放进三种患病率的人群，
把结果折成“每千人里：几个真阳性、几个假阳性、每一个真阳性背后几个人白跑一趟”。

**本算例的患病率是显式假设**（0.5%、5%、30%），不是任何真实病种的发病率；
它们分别对应“普查”“有症状来门诊”“已经被初筛挑出来的高危组”这三种常见处境。
"""
import numpy as np

from _ch26 import expected_table, metrics, screen_sample, table_from_labels
from bookout import out

# ---------- 显式假设
SENS = 0.90                 # 灵敏度：有病的人里查出来九成
SPEC = 0.95                 # 特异度：没病的人里放过去九成五
PREVS = (0.005, 0.05, 0.30)  # 三档患病率——**显式假设，不是任何真实病种的发病率**
PER = 1000                  # 折成“每千人”
NAMES = {0.005: "普查人群", 0.05: "门诊人群", 0.30: "初筛挑出来的高危组"}

v = {"sens": SENS, "spec": SPEC, "per": PER,
     "prev_lo": PREVS[0], "prev_mid": PREVS[1], "prev_hi": PREVS[2]}
print(f"同一套检测：灵敏度 {SENS:.2f}、特异度 {SPEC:.2f}（全程一个数都不改）")
print(f"三档患病率 {PREVS[0]:.1%} / {PREVS[1]:.1%} / {PREVS[2]:.1%} —— **都是显式假设**\n")

# ---------- 一、每千人的四格结局
print("患病率   人群            真阳性  假阳性  假阴性   真阴性   阳性预测值  阴性预测值  "
      "每个真阳性背后白跑几人")
tags = ("lo", "mid", "hi")
for tag, prev in zip(tags, PREVS):
    tab = expected_table(prev, SENS, SPEC, PER)
    mt = metrics(tab)
    waste = tab["fp"] / tab["tp"]                     # 每一个真阳性，陪着多少个假阳性
    v[f"tp_{tag}"], v[f"fp_{tag}"] = tab["tp"], tab["fp"]
    v[f"fn_{tag}"], v[f"tn_{tag}"] = tab["fn"], tab["tn"]
    v[f"ppv_{tag}"], v[f"npv_{tag}"] = mt["ppv"], mt["npv"]
    v[f"waste_{tag}"] = waste
    v[f"pos_{tag}"] = tab["tp"] + tab["fp"]           # 一共叫回来多少人
    print(f"{prev:7.1%}   {NAMES[prev]:<14}{tab['tp']:7.1f}{tab['fp']:8.1f}"
          f"{tab['fn']:8.1f}{tab['tn']:9.1f}{mt['ppv']:11.3f}{mt['npv']:12.4f}"
          f"{waste:17.1f}")

# ---------- 二、钉住结论
assert v["ppv_hi"] > v["ppv_mid"] > v["ppv_lo"], \
    "灵敏度特异度不变，患病率从高到低，阳性预测值必须单调下降"
v["ppv_ratio_hi_lo"] = v["ppv_hi"] / v["ppv_lo"]
v["waste_ratio_lo_hi"] = v["waste_lo"] / v["waste_hi"]
assert v["waste_ratio_lo_hi"] > 10.0, \
    "最低那一档的“假阳性/真阳性”要比最高那一档大一个数量级以上"
print(f"\n**阳性预测值从 {v['ppv_hi']:.3f} 掉到 {v['ppv_lo']:.3f}（差 "
      f"{v['ppv_ratio_hi_lo']:.1f} 倍），而检测本身一个参数都没动。**")
print(f"每一个真阳性背后白跑一趟的人数：高危组 {v['waste_hi']:.2f} 人，"
      f"普查人群 {v['waste_lo']:.1f} 人——**差 {v['waste_ratio_lo_hi']:.0f} 倍**")
print(f"普查每千人叫回 {v['pos_lo']:.1f} 人，其中真有病的只有 {v['tp_lo']:.1f} 人；"
      f"高危组每千人叫回 {v['pos_hi']:.1f} 人，真有病的有 {v['tp_hi']:.1f} 人")

# ---------- 三、阴性预测值走的是反方向（顺带一个容易被忽略的点）
assert v["npv_lo"] > v["npv_hi"], "患病率越低，阴性预测值越高——与阳性预测值反向"
v["npv_gap"] = v["npv_lo"] - v["npv_hi"]
print(f"**反方向的那一半**：阴性预测值从 {v['npv_lo']:.4f}（普查）到 {v['npv_hi']:.4f}（高危组），"
      f"差 {v['npv_gap']:.4f}——患病率越低，一张阴性报告越可信，一张阳性报告越不可信。")

# ---------- 四、抽样核对：期望值不是纸上谈兵
N_SIM = 400_000
print(f"\n抽样核对（每档各抽 {N_SIM:,} 人，看数出来的和算出来的对不对得上）：")
for tag, prev in zip(tags, PREVS):
    y, t = screen_sample(N_SIM, prev, SENS, SPEC, seed=11)
    mt = metrics(table_from_labels(y, t))
    v[f"ppv_sim_{tag}"] = mt["ppv"]
    v[f"ppv_err_{tag}"] = abs(mt["ppv"] - v[f"ppv_{tag}"])
    print(f"  患病率 {prev:5.1%}：算出来 {v[f'ppv_{tag}']:.4f}，抽样数出来 "
          f"{mt['ppv']:.4f}（差 {v[f'ppv_err_{tag}']:.4f}）")
    assert v[f"ppv_err_{tag}"] < 0.01, "抽样值要能核住期望值"

# ---------- 五、把话说反过来：要在普查里拿到和高危组一样的阳性预测值，特异度得多高
# 由 PPV = prev·sens / (prev·sens + (1−prev)(1−spec)) 反解 spec：
#   1 − spec = prev·sens·(1 − PPV) / ((1 − prev)·PPV)
target = v["ppv_hi"]
p = PREVS[0]
v["spec_needed"] = 1.0 - p * SENS * (1 - target) / ((1 - p) * target)
v["fp_rate_now"] = 1 - SPEC
v["fp_rate_needed"] = 1 - v["spec_needed"]
v["fp_rate_shrink"] = v["fp_rate_now"] / v["fp_rate_needed"]
print(f"\n要让普查人群的阳性预测值也达到 {target:.3f}，特异度得从 {SPEC:.2f} 提到 "
      f"{v['spec_needed']:.5f}——**假阳性率要缩小 {v['fp_rate_shrink']:.0f} 倍**。")
assert v["spec_needed"] > SPEC and v["fp_rate_shrink"] > 50, \
    "低患病率下要拿到同样的阳性预测值，特异度的要求会苛刻得多"
print("所以“这个模型在医院数据上灵敏度 0.90、特异度 0.95”这句话，"
      "**不足以支持把它拿去做普查**——人群一换，同一个模型的阳性报告基本不可信。")

print("\n这个算例回答不了什么：真实筛查里还有“查出来有没有用”（有些阳性是一辈子不发作的）、"
      "假阳性带来的后续检查本身也有风险和花费、人群的患病率随年龄与随访时间漂移；"
      "本算例只算一次横断面的四格表，既没算成本也没算收益，"
      "更没有比较任何检测与任何人的高下。")

out(**v)
