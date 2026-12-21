"""算例 32.2.1：训练一次要多少电（32.2 节）。

【先写下打算证明什么（跑之前写的）】
  P1  同一次训练，“芯片本身的电 → 算上数据中心 → 再算上失败的那些次”三个数并排，
      **后两步合起来会把数放大到 1.5 倍以上**，所以“报的是哪一个”比“算得准不准”更要紧。
  P2  扫完利用率、能效比、失败倍数三个假设之后，**影响最大的是那两个没有公开统计的假设**
      （功耗利用率、失败倍数），**不是**有官方/运营商统计可查的数据中心能效比。
  P3  与论文自己报的训练能耗对照：在**口径完全相同**的算术下（芯片功耗×芯片数×时间×PUE），
      本算例的函数能把论文的数算回来；口径不同的（本书用 A100 重算 GPT-3 的算力）则对不上，
      差在“芯片小时数”那一项，而不是 PUE。
  跑出来不一样，就改结论、不改数；并在“原本打算写的 / 实测 / 改成”一段里照实写。

【这个算例不做什么】不预测任何未来模型要多少电；不引用任何厂商路线图；
  **不拿论文报的数去反过来校准假设**——假设的取值范围先定（来源写在每一档旁边），再去对照。

【口径提醒】
  * 加速卡功耗用的是**厂商标称的最大功耗（芯片/模块本身）**，不是整机；
  * “功耗利用率”（实际平均功耗÷标称）**没有公开统计，是假设**；
  * 算力用的是**标称峰值 × MFU（模型算力利用率）**，MFU 取论文实测过的范围，不是芯片规格；
  * 数据中心能效比 PUE = 总用电 ÷ IT 设备用电；
  * 失败倍数：论文通常只报最后成功的那一次；**没有公开统计，是假设**。
"""
import numpy as np

from bookout import out
from future_facts import (ACCELERATORS, GPT3_COMPUTE, LLAMA3_REPORT, PALM_MFU,
                          PUE_AND_DATACENTER, TRAINING_ENERGY)
from _ch32 import sweep, train_energy_kwh

v = {}

# ---------------------------------------------------------------- 一、同一份活，三张公开规格书里的卡
FLOP = GPT3_COMPUTE["flops_175b"]            # 3.14e23：GPT-3 论文表 D.1 的总训练算力（论文估算）
v["job_flop"] = float(FLOP)
MFU0 = 0.40                                  # 假设：论文实测过的 MFU 落在 21%—46%（PaLM 论文表 3），取其中偏上的一档
v["mfu0"] = MFU0
v["mfu_pub_min"] = float(PALM_MFU["mfu_gpt3_pct"])
v["mfu_pub_max"] = float(PALM_MFU["mfu_palm_pct"])

# 三档假设（来源写在旁边；没有来源的写明是假设）
UTIL = (0.45, 0.70, 1.00)          # 功耗利用率：没有公开统计。1.00 = “TDP×小时”（BLOOM、Llama 2 论文的算法）
PUE = (1.10, 1.30, 1.60)           # 官方/运营商口径：Google 车队 1.09、LBNL 模拟 2023 年 1.4、2014 年 1.6
OVER = (1.0, 1.3, 2.0)             # 失败倍数：没有公开统计，1.0 = 只算最后成功的那一次
MFU_GRID = (0.20, 0.40, 0.50)      # 取自论文实测 21%—46% 的范围，向两端各取整
v["pue_google_2025"] = float(PUE_AND_DATACENTER["google_fleet"]["pue_2025"])
v["pue_lbnl_2023"] = float(PUE_AND_DATACENTER["lbnl_2024"]["pue_simulated_2023"])
v["pue_lbnl_2014"] = float(PUE_AND_DATACENTER["lbnl_2024"]["pue_simulated_2014"])

# 单卡口径表：(名字, 标称功耗 W, 标称稠密峰值 TFLOPS, 口径说明)
a100 = ACCELERATORS["a100_sxm"]
mi = ACCELERATORS["mi300x"]
tpu = ACCELERATORS["tpu_v4"]
CARDS = [
    ("A100 SXM", a100["tdp_w"], a100["flops"]["bf16_dense"]["tflops"],
     "最大 TDP；BF16 张量核心、无稀疏", 1.0),
    ("MI300X", mi["max_tbp_w"], mi["flops"]["bf16_dense"]["tflops"],
     "最大总板功率；BF16/FP16 矩阵、无稀疏", 1.0),
    ("TPU v4", tpu["mean_w"], tpu["flops"]["peak"]["tflops"],
     "论文实测的生产负载平均功率（已含利用率）；峰值算力论文未说明稀疏与精度（bf16 或 int8）", 0.0),
]
print("**H100 没有进这张表**：官方页只给含稀疏的 BF16 算力（1979 TFLOPS），稠密值页面没印，本书不推算。")
print("  这是口径的限制：为了让对比公平，只用“无稀疏、BF16 稠密”的那一栏，所以缺的卡不凑数。\n")


def job_energy(tdp_w, tflops, util, pue, over, mfu, flop=FLOP, use_util=True):
    """同一份活（flop）在某张卡上的电：芯片小时 = flop ÷ (标称峰值×MFU)。"""
    chip_seconds = flop / (tflops * 1e12 * mfu)
    hours = chip_seconds / 3600.0
    r = train_energy_kwh(1, tdp_w, hours, utilization=(util if use_util else 1.0),
                         pue=pue, overhead=over)
    r["chip_hours"] = hours
    return r


print(f"【同一份活：{FLOP:.2e} FLOP（GPT-3 论文估算的总训练算力），按 MFU={MFU0:.0%} 折成芯片小时】")
print("中档假设（不是推荐值，只是每个假设三档里取中间那档）：功耗利用率 70%，PUE 1.30，失败倍数 1.3")
print(f"{'卡':<10}{'芯片小时(万)':>12}{'①芯片本身 MWh':>16}{'②算上机房 MWh':>16}{'③再算失败 MWh':>16}  口径")
for i, (name, w, tf, note, use_util) in enumerate(CARDS):
    r = job_energy(w, tf, 0.70, 1.30, 1.3, MFU0, use_util=bool(use_util))
    key = ("a100", "mi300x", "tpuv4")[i]
    v[f"{key}_chip_hours"] = float(r["chip_hours"])
    v[f"{key}_chip_mwh"] = float(r["chip_kwh"] / 1e3)
    v[f"{key}_dc_mwh"] = float(r["dc_kwh"] / 1e3)
    v[f"{key}_total_mwh"] = float(r["total_kwh"] / 1e3)
    print(f"{name:<10}{r['chip_hours'] / 1e4:12.1f}{r['chip_kwh'] / 1e3:16.0f}{r['dc_kwh'] / 1e3:16.0f}"
          f"{r['total_kwh'] / 1e3:16.0f}  {note}")
v["step_dc_ratio"] = v["a100_dc_mwh"] / v["a100_chip_mwh"]
v["step_total_ratio"] = v["a100_total_mwh"] / v["a100_chip_mwh"]
print(f"\n以 A100 为例：①→②放大 {v['step_dc_ratio']:.2f} 倍，①→③放大 {v['step_total_ratio']:.2f} 倍。")
print("**报哪一个要讲清楚**：① 是“芯片的账”，② 是“机房的账”，③ 是“这件事实际花掉的账”。"
      "下面对照的几篇论文报的是 ① 或 ②（Patterson 含 PUE，BLOOM 只有 TDP×小时），都没报 ③；把别人的 ① 和自己的 ③ 比，差出来的倍数就是口径，不是效率。")
print("  另两张卡不是同一档的比较：TPU v4 用的是**实测平均功率**（已含利用率），A100/MI300X 用的是**标称最大功耗×假设的利用率**，"
      "三行不能当作“哪张卡更省电”的排名。")
assert v["step_total_ratio"] > 1.5

# ---------------------------------------------------------------- 二、扫假设：三个假设各三档，全部组合
print("\n【扫假设：功耗利用率 × 数据中心能效比 × 失败倍数，各三档，共 27 种组合（A100，MFU 取 40%）】")
print(f"  功耗利用率 {UTIL}（没有公开统计）；PUE {PUE}（Google 车队自报 1.09；LBNL 模拟 2023 年 1.4、2014 年 1.6）；"
      f"失败倍数 {OVER}（没有公开统计）")
res = sweep(lambda util, pue, over: job_energy(a100["tdp_w"], 312, util, pue, over, MFU0)["total_kwh"] / 1e3,
            util=UTIL, pue=PUE, over=OVER)
vals = np.array([r["result"] for r in res])
v["n_combo"] = len(res)
v["sweep_min_mwh"] = float(vals.min())
v["sweep_max_mwh"] = float(vals.max())
v["sweep_ratio"] = float(vals.max() / vals.min())
v["sweep_median_mwh"] = float(np.median(vals))
print(f"区间：**{v['sweep_min_mwh']:.0f}—{v['sweep_max_mwh']:.0f} MWh**（中位 {v['sweep_median_mwh']:.0f}），"
      f"上下差 **{v['sweep_ratio']:.1f} 倍**。**这是一个区间，不是一个点。**")

# 灵敏度：别的取中档，只动一个，看最终数变几倍
mid = dict(util=0.70, pue=1.30, over=1.3)
grids = {"util": UTIL, "pue": PUE, "over": OVER}
names = {"util": "功耗利用率", "pue": "数据中心能效比", "over": "失败倍数"}
print("\n【灵敏度：其余取中档，只动一个假设，最终数在多大范围内变】")
print(f"{'假设':<14}{'取值范围':<22}{'最低 MWh':>10}{'最高 MWh':>10}{'最高÷最低':>10}")
sens = {}
for k, g in grids.items():
    lo = job_energy(a100["tdp_w"], 312, **{**mid, k: min(g)}, mfu=MFU0)["total_kwh"] / 1e3
    hi = job_energy(a100["tdp_w"], 312, **{**mid, k: max(g)}, mfu=MFU0)["total_kwh"] / 1e3
    sens[k] = hi / lo
    v[f"sens_{k}"] = float(sens[k])
    print(f"{names[k]:<14}{str((min(g), max(g))):<22}{lo:10.0f}{hi:10.0f}{hi / lo:10.2f}")
lo = job_energy(a100["tdp_w"], 312, **mid, mfu=max(MFU_GRID))["total_kwh"] / 1e3
hi = job_energy(a100["tdp_w"], 312, **mid, mfu=min(MFU_GRID))["total_kwh"] / 1e3
v["sens_mfu"] = float(hi / lo)
print(f"{'MFU（第四个）':<14}{str((min(MFU_GRID), max(MFU_GRID))):<22}{lo:10.0f}{hi:10.0f}{hi / lo:10.2f}"
      "   （不在上面的 27 种里，单列：它决定“同一份活要用多少芯片小时”）")
order = sorted(sens, key=lambda k: -sens[k])
v["biggest"] = names[order[0]]
v["smallest"] = names[order[-1]]
print(f"\n三个里影响最大的是 **{names[order[0]]}**（{sens[order[0]]:.2f} 倍），最小的是 {names[order[-1]]}（{sens[order[-1]]:.2f} 倍）。")
# 这一排序依赖我自己定的取值范围——把这一点量出来，不藏
pue_ratio = sens["pue"]
need = pue_ratio
print(f"  **这个排序取决于我定的范围**：失败倍数我取了 1.0—2.0，利用率 0.45—1.0，这两个范围**没有公开统计支撑**。"
      f"数据中心能效比的范围（1.1—1.6）有官方/运营商数据撑着，反而是三个里最窄的。"
      f"若把失败倍数的上限从 2.0 收到 {need:.2f}，它就和能效比一样大——也就是说，**只要失败倍数的上限高于 {need:.2f}，"
      "它就比能效比更要紧**。")
v["over_hi_break_even"] = float(need)
v["pue_rank_last"] = bool(order[-1] == "pue")
assert v["sweep_ratio"] > 4.0

# ---------------------------------------------------------------- 三、与论文自己报的训练能耗对照
print("\n【与论文自己报的训练能耗对照：口径一样才能比】")
print("先对**口径完全相同**的算术（芯片功耗 × 芯片数 × 时间 × PUE，不含失败）：")
print(f"{'模型':<14}{'论文报 MWh':>12}{'本函数算 MWh':>14}{'差':>8}   口径")
pat = TRAINING_ENERGY["patterson_2021"]["models"]
reproduced = []
for k, name in (("t5", "T5"), ("meena", "Meena"), ("switch", "Switch"), ("gpt3", "GPT-3")):
    m = pat[k]
    r = train_energy_kwh(m["chips"], m["watts_per_accelerator"], m["days"] * 24.0,
                         utilization=1.0, pue=m["pue"], overhead=1.0)
    mine = r["dc_kwh"] / 1e3
    rel = mine / m["energy_mwh"] - 1.0
    reproduced.append(abs(rel))
    v[f"pat_{k}_paper"] = float(m["energy_mwh"])
    v[f"pat_{k}_calc"] = float(mine)
    print(f"{name:<14}{m['energy_mwh']:12.1f}{mine:14.1f}{rel:8.1%}   Patterson 表 4：实测每卡平均功率×卡数×天数×PUE（{m['pue']}）")
v["pat_max_abs_err"] = float(max(reproduced))
print(f"  四行算回来的偏差最大 {v['pat_max_abs_err']:.1%}——**算术没问题，差的只是论文里取整**。"
      "注意：这里的“功耗”是论文实测的每卡平均功率，所以利用率取 1（已经含在里面了）。")
assert v["pat_max_abs_err"] < 0.03

b = TRAINING_ENERGY["bloom"]
bl_tdp = train_energy_kwh(1, b["gpu_tdp_w"], b["gpu_hours"], utilization=1.0, pue=1.0, overhead=1.0)["chip_kwh"]
v["bloom_calc_kwh"] = float(bl_tdp)
v["bloom_paper_kwh"] = float(b["energy_kwh_gpu_tdp"])
v["bloom_extra_kwh"] = float(b["energy_kwh_idle_and_infra_extra"])
v["bloom_all_kwh"] = float(b["energy_kwh_gpu_tdp"] + b["energy_kwh_idle_and_infra_extra"])
print(f"\nBLOOM：{b['gpu_hours']:,} GPU 小时 × {b['gpu_tdp_w']} W = {bl_tdp:,.0f} kWh，论文报 {b['energy_kwh_gpu_tdp']:,} kWh，**一致**"
      "（口径：GPU TDP×小时，利用率取 1，PUE 取 1，不含 CPU）。")
print(f"  论文另给一项**实测**增量（闲置与基础设施）{b['energy_kwh_idle_and_infra_extra']:,} kWh，两项合计 {v['bloom_all_kwh']:,.0f} kWh，"
      f"是前一个数的 {v['bloom_all_kwh'] / v['bloom_paper_kwh']:.2f} 倍。")
print("  **所以同一次训练，论文自己就给了两个数，差 1.6 倍，口径不同。**")
# 在本算例的假设网格里，BLOOM 这次训练能不能落在区间里（不是校准，只是看一眼）
bl = sweep(lambda util, pue, over: train_energy_kwh(1, 400, b["gpu_hours"], util, pue, over)["total_kwh"],
           util=UTIL, pue=PUE, over=OVER)
blv = np.array([r["result"] for r in bl])
v["bloom_grid_min_kwh"] = float(blv.min())
v["bloom_grid_max_kwh"] = float(blv.max())
inside = bool(blv.min() <= v["bloom_all_kwh"] <= blv.max())
v["bloom_all_inside_grid"] = inside
print(f"  同一份 GPU 小时放进本算例的 27 种假设：{blv.min():,.0f}—{blv.max():,.0f} kWh；"
      f"论文两项合计 {'落在' if inside else '不在'}区间里。（这是看一眼，**不是拿它来调假设**。）")

# GPT-3：口径不同，对不上，差在哪
p3 = pat["gpt3"]
pat_chip_hours = p3["chips"] * p3["days"] * 24.0
v["pat_gpt3_chip_hours"] = float(pat_chip_hours)
v["ours_a100_chip_hours"] = float(v["a100_chip_hours"])
v["pat_gpt3_implied_tflops"] = float(GPT3_COMPUTE["flops_175b"] / (pat_chip_hours * 3600.0) / 1e12)
ratio_hours = pat_chip_hours / v["a100_chip_hours"]
ratio_mwh = p3["energy_mwh"] / v["sweep_max_mwh"]
v["gpt3_paper_over_ours_hours"] = float(ratio_hours)
v["gpt3_paper_over_ours_sweepmax"] = float(ratio_mwh)
v["gpt3_inside"] = bool(v["sweep_min_mwh"] <= p3["energy_mwh"] <= v["sweep_max_mwh"])
print(f"\nGPT-3（Patterson 据 OpenAI 提供的数推出；论文本身没报能耗）：{p3['energy_mwh']} MWh。")
print(f"  本算例用 A100 重算同一份算力：{v['sweep_min_mwh']:.0f}—{v['sweep_max_mwh']:.0f} MWh，"
      f"**{'落在' if v['gpt3_inside'] else '不在'}区间里**——Patterson 的数是我们区间上限的 {ratio_mwh:.1f} 倍。")
print(f"  差在哪一项：Patterson 的芯片小时 {pat_chip_hours / 1e4:.0f} 万（V100，10000 块 × {p3['days']} 天），"
      f"本算例 A100 要 {v['a100_chip_hours'] / 1e4:.0f} 万，**前者是后者的 {ratio_hours:.1f} 倍**；"
      f"而 PUE 在 Patterson 那边是 {p3['pue']}，本算例扫的是 {min(PUE)}—{max(PUE)}，最多差 {max(PUE)/p3['pue']:.2f} 倍。")
print(f"  从论文自己的数反推：{GPT3_COMPUTE['flops_175b']:.2e} FLOP ÷ {pat_chip_hours:.2e} 芯片小时，"
      f"每块 V100 平均只有约 {v['pat_gpt3_implied_tflops']:.0f} TFLOPS；本算例对 A100 假设的是 {312 * MFU0:.0f} TFLOPS（峰值×MFU）。"
      "**这是“芯片这一代 × MFU”的差，不是 PUE、也不是失败倍数的差。**本书没有 V100 的官方峰值数，不再往下拆。")
print("Llama 2：论文只报碳排、不报度数，本书不反推，不对照。")
assert not v["gpt3_inside"]
assert ratio_hours > 3.0

# ---------------------------------------------------------------- 四、原本打算 / 实测 / 改成
print("\n【原本打算写的 / 实测 / 所以改成怎么写】")
print(f"P1  原本打算：①→③ 放大 1.5 倍以上。实测 {v['step_total_ratio']:.2f} 倍（中档假设）。**站住了。**")
print(f"P2  原本打算：影响最大的是两个没公开统计的假设，PUE 最小。实测排序 {[names[k] for k in order]}。"
      f"{'**站住了**' if order[-1] == 'pue' else '**被推翻了**'}，但要加一句：这是因为我给那两个假设取的范围宽；"
      f"失败倍数上限低于 {need:.2f} 它就不比 PUE 重要。**排序取决于范围，范围本身没有统计支撑。**")
print(f"P3  原本打算：口径相同算得回来、口径不同对不上、差在芯片小时。实测 Patterson 四行最大偏差 {v['pat_max_abs_err']:.1%}，"
      f"BLOOM 的 TDP 数完全一致；GPT-3 重算对不上，差 {ratio_hours:.1f} 倍的芯片小时。**站住了。**")
print("  这三条都没有被推翻。**没有被推翻的就老实说：这一条站住了**——"
      "但“站住了”只对这几个具体口径成立，不是说能耗算术本身没有不确定。")

print("\n**这个算例回答不了什么**：它回答不了任何一次真实训练到底用了多少电——"
      "那要看机房里的电表，公开材料里只有少数几篇给了实测，而且口径各不相同。"
      "它也回答不了“明年的模型要多少电”：本书不预测。"
      "利用率与失败倍数没有公开统计，区间的两端是我定的；MFU 取的是论文实测过的范围，但不是每一次训练的实测。"
      "它没有算芯片与服务器的制造（隐含）能耗，没有算训练前的实验与调参，没有算数据中心之外的网络，也没有区分电从哪里来。")

out(**v)
