"""算例 32.2.2：推理累计什么时候超过训练一次（32.2 节）。

【先写下打算证明什么（跑之前写的）】
  P1  “训练很贵”是个流行印象。在**调用量足够大**的假设下，推理累计用电会在一年以内就超过训练一次——
      也就是这个印象在那一片假设里不成立。
  P2  但这只在**一片**假设里成立：调用量小、或每次推理耗电小的那一片，训练仍然占大头。
      所以正确的说法不是“训练不贵”，而是“哪个更大，取决于调用量×每次耗电这一个乘积”。
  P3  交叉点天数与训练电量成正比、与（每次耗电×每天调用量）成反比；
      三个假设里，**两个没有公开统计的假设合成一个数就够了**——扫三个与扫一个乘积，信息一样多。

【口径——每一条都是假设，没有公开统计】
  * 每次推理耗电（Wh）：**没有公开统计**。本算例不引用任何厂商或媒体的数；
    只用“前向算力约 2N FLOP/token”这条**算术**给一个量级锚点（见下），锚点本身仍是假设；
  * 每天调用量：**没有公开统计**；
  * 训练一次的电：取论文自己报过的（BLOOM 论文、Patterson 表 4），**口径各不相同**，三个都列。
  * 交叉点的含义：“同一个模型”推理累计 = 训练一次。它**假设这个模型一直在服务**；
    现实中模型会被替换，所以交叉点早于模型下线才有意义。
"""
import numpy as np

from bookout import out
from future_facts import ACCELERATORS, GPT3_COMPUTE, TRAINING_ENERGY
from _ch32 import inference_crossover, sweep

v = {}

# ---------------------------------------------------------------- 一、训练电量三个公开口径
b = TRAINING_ENERGY["bloom"]
pat = TRAINING_ENERGY["patterson_2021"]["models"]["gpt3"]
TRAIN = {
    "BLOOM·GPU 标称功耗×小时": float(b["energy_kwh_gpu_tdp"]),
    "BLOOM·再加闲置与基础设施实测": float(b["energy_kwh_gpu_tdp"] + b["energy_kwh_idle_and_infra_extra"]),
    "GPT-3·Patterson 表 4（含 PUE）": float(pat["energy_mwh"] * 1000.0),
}
print("【训练一次的电：三个公开口径，不一样】")
for i, (k, x) in enumerate(TRAIN.items()):
    v[f"train_{i}_kwh"] = x
    print(f"  {k:<32}{x:12,.0f} kWh")
v["train_ratio"] = max(TRAIN.values()) / min(TRAIN.values())
print(f"  三个相差 {v['train_ratio']:.1f} 倍——**训练的“分子”本身就有口径问题**；"
      "而且 GPT-3 那个数是 Patterson 据 OpenAI 提供的数推出的，论文本身没报能耗。")

# ---------------------------------------------------------------- 二、每次推理耗电的量级锚点（算术，不是统计）
N = 1.75e11                                  # 参数个数：GPT-3 与 BLOOM 同一量级（GPT3_COMPUTE 的 175B 行）
assert GPT3_COMPUTE["pf_days_175b"] > 0
a100 = ACCELERATORS["a100_sxm"]
PEAK = a100["flops"]["bf16_dense"]["tflops"] * 1e12
print("\n【每次推理耗电的量级锚点（算术，不是统计）】")
print(f"  前向算力近似 2N FLOP/token（训练 6N 里的前向那三分之一；本书取的近似）。N = {N:.2e}，单卡 A100（标称功耗 {a100['tdp_w']} W，"
      "BF16 稠密峰值 312 TFLOPS）。")
print(f"{'token/次':>10}{'推理 MFU':>10}{'芯片 Wh/次':>12}{'×PUE 1.3':>10}")
anch = []
for tok in (100, 500, 2000):
    for mfu in (0.05, 0.40):
        sec = 2 * N * tok / (PEAK * mfu)
        wh = sec * a100["tdp_w"] * 0.70 / 3600.0
        anch.append(wh * 1.3)
        print(f"{tok:10d}{mfu:10.0%}{wh:12.3f}{wh * 1.3:10.3f}")
v["anchor_min_wh"] = float(min(anch))
v["anchor_max_wh"] = float(max(anch))
print(f"  六种组合给出 {min(anch):.2f}—{max(anch):.2f} Wh/次（功耗利用率 70%、PUE 1.3 是中档假设）。")
print("  token 数与推理 MFU 都**没有公开统计**（推理常受访存限制，MFU 往往低于训练），所以这是一个**量级锚点**，不是“每次推理耗电”。"
      "它没算：批处理摊薄、长上下文的注意力开销、不同模型规模、更小的专用模型、投机解码等。")

# ---------------------------------------------------------------- 三、扫假设
WH = (0.03, 0.1, 0.3, 1.0, 3.0, 10.0)                           # 每次推理耗电 Wh：覆盖上面锚点（0.03—4.5）并在上端多放一档
QPD = (1e5, 1e6, 1e7, 1e8, 1e9)                           # 每天调用量：没有公开统计，是假设
TR = tuple(TRAIN.values())
v["wh_lo"], v["wh_hi"] = WH[0], WH[-1]
print(f"\n【扫假设】每次推理耗电 {WH} Wh；每天调用量 {QPD}；训练一次 {len(TR)} 个口径。三个都是假设（训练一次的数有论文出处，但口径不同）。")
res = sweep(lambda wh, q, tr: inference_crossover(tr, wh, q)["days"], wh=WH, q=QPD, tr=TR)
days = np.array([r["result"] for r in res])
v["n_combo"] = len(res)
v["share_within_year"] = float((days <= 365).mean())
v["share_within_month"] = float((days <= 30).mean())
v["share_beyond_10y"] = float((days > 3652).mean())
v["days_min"] = float(days.min())
v["days_max"] = float(days.max())
v["days_ratio"] = float(days.max() / days.min())
print(f"{len(res)} 种组合里，交叉点：最短 {days.min():.2f} 天，最长 {days.max():,.0f} 天（{days.max() / 365.25:,.0f} 年），差 {v['days_ratio']:,.0f} 倍。")
print(f"  **一年以内：{v['share_within_year']:.0%} 的组合；一个月以内：{v['share_within_month']:.0%}；十年以上：{v['share_beyond_10y']:.0%}。**")
d5 = np.array([r["result"] for r in res if r["wh"] <= 3.0])
v["share_within_year_wh_le3"] = float((d5 <= 365).mean())
print(f"  验证“网格一变比例就变”：去掉每次 10 Wh 那一档，一年以内的比例从 {v['share_within_year']:.0%} 变成 {v['share_within_year_wh_le3']:.0%}。")
print("  （这个“比例”只是在我选的网格里数出来的，**不是说现实有这么大概率**；网格每一格取多宽，比例就跟着变。）")

print("\n交叉点（天），训练取 BLOOM·GPU 标称（最小的那个训练电量）：")
print(f"{'每次 Wh \\ 每天调用量':>20}" + "".join(f"{q:>12.0e}" for q in QPD))
tmin = min(TR)
for wh in WH:
    row = [inference_crossover(tmin, wh, q)["days"] for q in QPD]
    print(f"{wh:20.2f}" + "".join(f"{d:12,.1f}" for d in row))
print("交叉点（天），训练取 GPT-3·Patterson（最大的那个训练电量）：")
tmax = max(TR)
for wh in WH:
    row = [inference_crossover(tmax, wh, q)["days"] for q in QPD]
    print(f"{wh:20.2f}" + "".join(f"{d:12,.1f}" for d in row))

# ---------------------------------------------------------------- 四、真正起作用的是一个乘积
print("\n【起作用的只有一个量：每天推理总用电 = 每次耗电 × 每天调用量】")
need = [t / 365.0 for t in TR]
for i, nd in enumerate(need):
    v[f"need_{i}_kwh_per_day"] = float(nd)
print("  要在一年内追平训练，每天推理总用电至少要达到：" + "；".join(f"{n:,.0f} kWh/天" for n in need) + "。")
mid = inference_crossover(tmin, 0.3, 1e7)
v["example_kwh_per_day"] = float(mid["per_day_kwh"])
v["example_days"] = float(mid["days"])
print(f"  例：每次 0.3 Wh × 每天 1e7 次 = {mid['per_day_kwh']:,.0f} kWh/天，追平最小的那个训练电量要 {mid['days']:,.0f} 天。")
# 同一个乘积，不同的拆法，交叉点相同
x1 = inference_crossover(tmin, 0.3, 1e7)["days"]
x2 = inference_crossover(tmin, 3.0, 1e6)["days"]
v["same_product_days_a"] = float(x1)
v["same_product_days_b"] = float(x2)
print(f"  同一个乘积换一种拆法（3 Wh × 1e6 次）：{x2:,.0f} 天，与上面的 {x1:,.0f} 天一样。**所以三个假设其实只有两个自由度：训练电量，和每天推理总用电。**")
assert abs(x1 - x2) < 1e-6 * x1

# ---------------------------------------------------------------- 五、模型服务多久，推理占总电量多少
print("\n【把“服务多久”也放进来：一个模型若服务 L 天，推理占（训练+推理）总电量的比例】")
print(f"（训练取 {tmin:,.0f} kWh；每天推理总用电取 1,000 / 10,000 / 100,000 kWh）")
print(f"{'每天 kWh \\ 服务天数':>20}{'30':>10}{'180':>10}{'365':>10}{'730':>10}")
shares = {}
for pd in (1e3, 1e4, 1e5):
    row = []
    for L in (30, 180, 365, 730):
        s = pd * L / (pd * L + tmin)
        row.append(s)
        shares[(pd, L)] = s
    print(f"{pd:20,.0f}" + "".join(f"{s:10.0%}" for s in row))
v["share_1e3_365"] = float(shares[(1e3, 365)])
v["share_1e4_365"] = float(shares[(1e4, 365)])
v["share_1e5_365"] = float(shares[(1e5, 365)])
print("  同一个模型，推理占比可以从 6%（每天 1,000 kWh、服务 30 天）到 99%（每天 100,000 kWh）——**“训练贵不贵”没有一个与调用量无关的答案。**")
assert v["share_1e5_365"] > 0.9 and v["share_1e3_365"] < 0.5

# ---------------------------------------------------------------- 六、原本打算 / 实测
print("\n【原本打算写的 / 实测 / 所以改成怎么写】")
print(f"P1  原本打算：大调用量下一年内追平训练。实测：{v['share_within_year']:.0%} 的组合在一年以内、"
      f"{v['share_within_month']:.0%} 在一个月以内。**站住了**——只要每天推理总用电高于 {min(need):,.0f}–{max(need):,.0f} kWh。")
print(f"P2  原本打算：只在一片假设里成立。实测：{v['share_beyond_10y']:.0%} 的组合要十年以上。**站住了**：小调用量下训练仍占大头。")
print("P3  原本打算：三个假设能合成两个自由度。实测：两种拆法的交叉点完全相同（算术恒等）。**站住了**——"
      "这一条本来就是代数，算它是为了让读者看到：**扫三个假设报三个区间，其实只是同一件事报了三遍**。")
print("  三条都没有被推翻。**没被推翻的，就是“站住了”**；但“站住”的意思只是：在这套显式假设里算出来如此。"
      "现实里调用量是多少、每次耗电是多少，本书没有数。")

print("\n**这个算例回答不了什么**：它回答不了任何一个真实模型的推理累计什么时候超过了训练——"
      "每天调用量与每次耗电都没有公开统计，这里的网格是假设。它不比较不同模型规模（越小的模型每次越省、训练也越省，"
      "两边不是同比例变化）；不含模型被反复微调、重训、蒸馏的那些次训练；不含数据中心之外的电（终端、网络）；"
      "也不含碳——同样的度数在不同电网上碳排差很远。“训练很贵”这句话里的“贵”是不是只指电，它也没有回答。")

out(**v)
