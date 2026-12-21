"""第 32 章（人工智能的未来）正文里要印的公开数字与官方口径，一处定义、处处引用。

数据全部来自 `conventions/future_facts.py`（只收论文正文、官方统计、标准文本、官方规格书里**已经发生**的、可核到的原始值）。
本章不对未发生的年份给数；所谓“外推”只做一件事——站在过去某一年往后推，再拿后来真实发生的数去对（回测）。

【正文哪些话要用这里的数】
  32.1 规模定律
    * Kaplan 2020 的函数形式、指数、拟合范围、作者自己声明的限制（`kaplan_*`）；
    * Hoffmann 2022 的三种方法、指数、拟合范围、表 3、作者声明的限制（`hoff_*`）；两篇的最优配比**打架**（`conflict_*`）；
    * 回测：Kaplan 的指数用到 Llama 3 的算力上会得到什么（`kaplan_backcast_*`，**标明在拟合范围之外**）与 Hoffmann 方法 3 的损失对比（`hoff_a3_*`）。
  32.2 历史外推的回测（TOP500）
    * 逐期序列在 `future_facts.TOP500_*`（列表，算例程序直接 import）；这里只导出正文要印的标量：几个锚点年份的第 1 名与第 500 名（`top500_n1_*`、`top500_n500_*`）、
      官方自己写的 1994–2008 年 90%/年与 2008 年起 55%/年（`top500_official_*`）、本书据同一序列重算的年增长（`top500_*_growth_pct_*_calc`）、
      以 2008-06 为终点拟合再外推到后来各期的对比（`top500_backtest_*_calc`）。
  32.3 算力与能源的算术（每个数都带口径，见 `*_basis`）
    * 加速卡规格（`a100_*`、`h100_*`、`mi300x_*`、`tpu_*`）、整机（`dgx_*`）、论文报的训练能耗（`llama2_*`、`bloom_*`、`patterson_*`）；
    * PUE 与数据中心用电：LBNL、IEA、Google 的数口径各不相同，**互相不比**（`lbnl_*`、`iea_*`、`google_*`）。
  32.4 科学范式的元分析：第 18、19、20 章资料卡 34 条验证性陈述里给了分母的比例（`meta_*`）。
  32.5 通用人工智能的可操作定义：只收有出处的（`agi_*`）。
  32.6 就业暴露度：只收定义与作者自己声明的限制（`exposure_*`），不收任何占比与岗位数。

【浮点印几位（正文一律按这里取）】
  * 论文或官方原样给的数：原样导出，不改位数（如 0.076、1.69、1307.4）。
  * 本书折算（名字带 `_calc`）：百分数取整数位（年增长 94%/年）；倍数、比值取 3 位有效数字；MWh、TWh 取 1 位小数；
    指数运算得到的“数量级”取 2 位小数。**不得在正文里手改位数。**
  * 单位：TOP500 一律导出成 PFlop/s（`_pf`），第 1 名到 EFlop/s 量级的另给 `_ef`。

【算出来的都标 `_calc`，能自查的写了 assert】
  1. TOP500 各段年增长率（取第 1 名、第 500 名首尾两期的比值开年数次方）；与官方说的 90%、55% 对照；
  2. 回测：1993-06 至 2008-06 的对数线性最小二乘外推到后来各期，实际 ÷ 外推；
  3. Llama 2 的 TDP 能量与反算碳强度；BLOOM 的 GPU 小时 × TDP；Patterson 式子的复算；
  4. 加速卡峰值/TDP（只在同口径内算：标称稠密峰值 ÷ 标称最大功耗）；整机功率 ÷ GPU 总 TDP；
  5. Kaplan 指数的倍数 10^0.73、10^0.27；Chinchilla 每参数的 token 数；Llama 3 的 6ND 复核；
  6. 元分析清单的比例。

【核不到、所以正文不印的数】在 `future_facts.NOT_PRINTED` 里，运行时按名字逐条列出；模块里值为 None 的字段，运行时另行列出。
【两个来源打架的】`SOURCE_CONFLICTS` 里 `resolved: False` 的条目（C1 Kaplan 对 Hoffmann、C3、C6、C7、C9）；
  **冲突的值本程序一个都不导出**，只导出 `conflict_*` 布尔；已解决的只导出 `conflict_resolved_*` 与写法。
  （注意：两篇规模定律论文各自的指数本身不是“冲突值”——它们是各自论文的原始结论，照常导出；打架的是“谁是最优配比”这个说法。）
"""
import math

from future_facts import (ACCELERATORS, AGI_DEFINITIONS, BESIROGLU_2024, CHECKED_ON, EXPOSURE_DEFINITIONS, GPT3_COMPUTE,
                          HOFFMANN_2022, KAPLAN_2020, LLAMA3_REPORT, META_ANALYSIS_INDEPENDENT_REVIEWS, META_ANALYSIS_ITEMS,
                          META_ANALYSIS_NO_BASELINE, NOT_PRINTED, PALM_MFU, PEARCE_SONG_2024, PUE_AND_DATACENTER,
                          SOURCE_CONFLICTS, STANDARDS_AND_DOCS, SYSTEMS, TOP500_ANCHORS, TOP500_LABELS, TOP500_LISTS,
                          TOP500_METHOD, TOP500_MIXED_PRECISION_NOTE, TOP500_OFFICIAL_TREND, TOP500_RMAX1_GFLOPS,
                          TOP500_RMAX500_GFLOPS, TOP500_YEARS, TRAINING_ENERGY, _module_constants, _walk, check)
from bookout import out

check()          # 口径断言：错一处就不让构建过去

_none_fields = []          # 模块里值为 None（核不到）的字段：不导出，运行时列出
_not_exported = []         # 嵌套列表/表（算例程序直接 import）：不导出，运行时列出


def sig(x, n=3):
    """取 n 位有效数字（本书折算值统一用这个，正文不手改位数）。"""
    if x == 0:
        return 0.0
    return round(x, n - 1 - int(math.floor(math.log10(abs(x)))))


def take_all(prefix, src, skip=()):
    """把 src 里所有非 None 的标量导出为 `前缀_键`；None 记入 _none_fields；
    嵌套 dict 与 skip 里的键不碰；两个数的元组拆成 _lo/_hi；其余元组拼成字符串；元组的元组不导出（记入 _not_exported）。"""
    r = {}
    for k, x in src.items():
        if k in skip or isinstance(x, dict):
            continue
        if x is None:
            _none_fields.append(f"{prefix}_{k}")
            continue
        if isinstance(x, (tuple, list)):
            if x and isinstance(x[0], (tuple, list)):
                _not_exported.append(f"{prefix}_{k}")
            elif len(x) == 2 and all(isinstance(y, (int, float)) for y in x):
                r[f"{prefix}_{k}_lo"], r[f"{prefix}_{k}_hi"] = x
            else:
                r[f"{prefix}_{k}"] = "、".join(str(y) for y in x)
            continue
        r[f"{prefix}_{k}"] = x
    return r


v = {"checked_on": CHECKED_ON}

# ============ 一、TOP500（32.2）
v.update(take_all("top500_method", TOP500_METHOD))
v.update(take_all("top500_official", {k: x for k, x in TOP500_OFFICIAL_TREND.items() if k not in ("measurement_basis",)}))
v["top500_official_basis"] = TOP500_OFFICIAL_TREND["measurement_basis"]
v.update(take_all("top500_mixed", TOP500_MIXED_PRECISION_NOTE))
v["top500_first_label"], v["top500_last_label"] = TOP500_LABELS[0], TOP500_LABELS[-1]
v["top500_n_lists_calc"] = len(TOP500_LISTS)
assert v["top500_n_lists_calc"] == v["top500_method_n_lists"] == 68
v["top500_basis"] = TOP500_ANCHORS["measurement_basis"]
v["top500_power_basis"] = TOP500_ANCHORS["nov2026_power_basis"]
LOOK = dict(zip(TOP500_LABELS, TOP500_LISTS))
v["top500_n_lists_without_power_calc"] = sum(1 for r in TOP500_LISTS if r[6] is None)
assert v["top500_n_lists_without_power_calc"] == 19

ANCH_LABELS = ("1993-06", "1994-06", "2002-06", "2008-06", "2010-11", "2013-06", "2016-06", "2018-06", "2018-11", "2020-06", "2022-06",
               "2024-11", "2025-11", "2026-06", "2026-11")
for lab in ANCH_LABELS:
    key = lab.replace("-", "_")
    r = LOOK[lab]
    v[f"top500_n1_{key}_pf"] = sig(r[1] / 1e6, 6)           # GFlop/s → PFlop/s
    v[f"top500_n500_{key}_pf"] = sig(r[2] / 1e6, 6)
    v[f"top500_n1_{key}_system"] = r[3]
    v[f"top500_n1_{key}_cores"] = r[4]
    v[f"top500_n1_{key}_rpeak_pf"] = sig(r[5] / 1e6, 6)
    if r[6] is not None:
        v[f"top500_n1_{key}_power_kw"] = r[6]
    if r[1] >= 1e9:
        v[f"top500_n1_{key}_ef"] = sig(r[1] / 1e9, 6)
v["top500_n1_1993_06_gf"] = LOOK["1993-06"][1]               # 第一期只有 GFlop/s 量级，单独给
v["top500_n500_1993_06_gf"] = LOOK["1993-06"][2]
v["top500_n500_2026_11_tf"] = sig(LOOK["2026-11"][2] / 1e3, 6)
v["top500_n1_2026_11_rmax_over_rpeak_calc"] = sig(LOOK["2026-11"][1] / LOOK["2026-11"][5], 3)
assert 0.8 < v["top500_n1_2026_11_rmax_over_rpeak_calc"] < 0.81
v["top500_n1_2026_11_gflops_per_w_calc"] = sig(LOOK["2026-11"][1] / (LOOK["2026-11"][6] * 1e3), 3)       # Rmax ÷ 榜单列功耗
v["top500_n1_2022_06_gflops_per_w_calc"] = sig(LOOK["2022-06"][1] / (LOOK["2022-06"][6] * 1e3), 3)
v["top500_n1_2008_06_gflops_per_w_calc"] = sig(LOOK["2008-06"][1] / (LOOK["2008-06"][6] * 1e3), 3)
v["top500_gflops_per_w_basis"] = "Rmax（HPL 实测，64 位）÷ 榜单列的系统功耗；功耗口径官方未在榜单页说明，含不含散热不明，只作整机量级参考"

# 第 1 名更替：按顺序列出不重复的第 1 名（连续同名合并）
seq = []
for r in TOP500_LISTS:
    if not seq or seq[-1] != r[3]:
        seq.append(r[3])
v["top500_n1_changes_calc"] = len(seq)
v["top500_n1_systems_text"] = "、".join(seq)
v["top500_n1_distinct_systems_calc"] = len(set(seq))

# 年增长率：(末/首)^(1/年数) − 1，年数用期次的小数年（6 月 = x.417，11 月 = x.833）
YR = dict(zip(TOP500_LABELS, TOP500_YEARS))


def growth_pct(col, a, b):
    i = 1 if col == 1 else 2
    return 100 * ((LOOK[b][i] / LOOK[a][i]) ** (1 / (YR[b] - YR[a])) - 1)


for col, nm in ((500, "n500"), (1, "n1")):
    for a, b, tag in (("1993-06", "2008-06", "1993_2008"), ("1994-06", "2008-06", "1994_2008"), ("2008-06", "2015-06", "2008_2015"),
                      ("2008-06", "2026-11", "2008_2026"), ("2015-06", "2026-11", "2015_2026")):
        v[f"top500_{nm}_growth_pct_{tag}_calc"] = round(growth_pct(col, a, b))
v["top500_n500_growth_window_text_calc"] = "按期次小数年（6 月 x.417、11 月 x.833）算年数；首尾两期的比值开年数次方；不是逐期回归"
# 与官方说法对照（官方 90%、55% 是 2014/2015 年亮点页的说法）
assert abs(v["top500_n500_growth_pct_1994_2008_calc"] - TOP500_OFFICIAL_TREND["n500_growth_pct_per_year_1994_2008"]) <= 6
assert abs(v["top500_n500_growth_pct_2008_2015_calc"] - TOP500_OFFICIAL_TREND["n500_growth_pct_per_year_since_2008_as_stated_2014_2015"]) <= 6
assert v["top500_n500_growth_pct_2008_2026_calc"] < v["top500_n500_growth_pct_2008_2015_calc"] < v["top500_n500_growth_pct_1994_2008_calc"]


# 回测：只用 1993-06 至 2008-06 的数做对数线性最小二乘，再看后来各期实际与外推差多少
def loglin_fit(col, last_label):
    xs, ys = [], []
    for lab, y, r in zip(TOP500_LABELS, TOP500_YEARS, TOP500_LISTS):
        xs.append(y)
        ys.append(math.log(r[col]))
        if lab == last_label:
            break
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    b = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    return b, my - b * mx, n


v["top500_backtest_fit_first"], v["top500_backtest_fit_last"] = "1993-06", "2008-06"
for col, nm in ((2, "n500"), (1, "n1")):
    b, a0, n = loglin_fit(col, "2008-06")
    v[f"top500_backtest_{nm}_n_points_calc"] = n
    v[f"top500_backtest_{nm}_fit_growth_pct_calc"] = round(100 * (math.exp(b) - 1))
    for lab in ("2013-06", "2018-11", "2026-11"):
        fit = math.exp(a0 + b * YR[lab])
        act = LOOK[lab][col]
        key = lab.replace("-", "_")
        v[f"top500_backtest_{nm}_fit_{key}_pf_calc"] = sig(fit / 1e6, 3)
        v[f"top500_backtest_{nm}_actual_over_fit_{key}_calc"] = sig(act / fit, 3)
        assert act / fit < 1.0 or nm == "n1" and lab == "2013-06", f"{nm} {lab}：回测应显示实际低于外推（第 1 名 2013-06 因天河二号可能高于）"
assert v["top500_backtest_n500_n_points_calc"] == 31 and v["top500_backtest_n1_n_points_calc"] == 31
assert v["top500_backtest_n500_actual_over_fit_2026_11_calc"] < v["top500_backtest_n500_actual_over_fit_2018_11_calc"] < v["top500_backtest_n500_actual_over_fit_2013_06_calc"] < 1
v["top500_backtest_basis"] = "只用 1993-06 至 2008-06 共 31 期、对 ln(Rmax) 对期次年做最小二乘；外推到后来三期，对比实际；这是回测，不是对未发生年份的数"

# ============ 二、规模定律（32.1）
K, H = KAPLAN_2020, HOFFMANN_2022
v.update(take_all("kaplan", K, skip=("stated_span_d_orders",)))        # 原文“over two orders”与自己的范围打架（C4），不导出；数量级由 kaplan_fit_d_orders_calc 给
v.update(take_all("hoff", H, skip=("table3_approach1",)))
v["hoff_table3_n_rows_calc"] = len(H["table3_approach1"])
v["hoff_table3_flops_min"] = min(r[1] for r in H["table3_approach1"])
v["hoff_table3_flops_max"] = max(r[1] for r in H["table3_approach1"])
v["hoff_table3_params_min"] = min(r[0] for r in H["table3_approach1"])
v["hoff_table3_params_max"] = max(r[0] for r in H["table3_approach1"])
v["hoff_table3_tokens_per_param_min_calc"] = sig(min(r[2] / r[0] for r in H["table3_approach1"]), 3)
v["hoff_table3_tokens_per_param_max_calc"] = sig(max(r[2] / r[0] for r in H["table3_approach1"]), 3)
v["kaplan_basis"] = K["measurement_basis"]
v["hoff_basis"] = H["measurement_basis"]
v.update(take_all("pearce_song", PEARCE_SONG_2024))
v.update(take_all("besiroglu", BESIROGLU_2024))
v.update(take_all("llama3", LLAMA3_REPORT))
v["llama3_basis"] = LLAMA3_REPORT["measurement_basis"]
v["gpt3_pf_days_175b"], v["gpt3_flops_175b"], v["gpt3_basis"] = GPT3_COMPUTE["pf_days_175b"], GPT3_COMPUTE["flops_175b"], GPT3_COMPUTE["measurement_basis"]
v.update({f"palm_{k}": x for k, x in PALM_MFU.items() if k not in ("source",)})

# 指数换算成倍数：算力 ×10，最优参数量、数据量各 ×多少
v["kaplan_factor_n_per_10x_compute_calc"] = sig(10 ** K["n_opt_exponent"], 3)
v["kaplan_factor_d_per_10x_compute_calc"] = sig(10 ** K["d_opt_exponent"], 3)
assert (v["kaplan_factor_n_per_10x_compute_calc"], v["kaplan_factor_d_per_10x_compute_calc"]) == (5.37, 1.86)
assert v["kaplan_factor_n_per_10x_compute_calc"] != H["kaplan_ratio_as_stated_n_times"], "C2：Hoffmann 转述的 5.5 与指数算出的 5.37 不同"
v["hoff_a1_factor_n_per_10x_compute_calc"] = sig(10 ** H["a_approach1"], 3)
v["hoff_a1_factor_d_per_10x_compute_calc"] = sig(10 ** H["b_approach1"], 3)
assert v["hoff_a1_factor_n_per_10x_compute_calc"] == 3.16
# 拟合范围的数量级（C4）
v["kaplan_fit_d_orders_calc"] = sig(math.log10(K["fit_d_max_tokens"] / K["fit_d_min_tokens"]), 3)
v["kaplan_fit_n_orders_calc"] = sig(math.log10(K["fit_n_max"] / K["fit_n_min"]), 3)
assert 3.0 < v["kaplan_fit_d_orders_calc"] < 3.1, "Kaplan 的 D 范围约 3 个数量级，原文说‘over two’"
v["llama3_scaling_flops_orders_calc"] = sig(math.log10(LLAMA3_REPORT["extrapolated_to_flops"] / LLAMA3_REPORT["scaling_models_flops_max"]), 3)
assert 3.5 < v["llama3_scaling_flops_orders_calc"] < 3.6, "1e22 到 3.8e25 是 3.58 个数量级，论文说四个"
v["llama3_extrapolation_from_max_fit_flops_factor_calc"] = sig(LLAMA3_REPORT["extrapolated_to_flops"] / LLAMA3_REPORT["scaling_models_flops_max"], 3)
# Llama 3 旗舰的 6ND 复核、每参数 token 数
v["llama3_flagship_6nd_flops_calc"] = sig(6 * LLAMA3_REPORT["flagship_params"] * LLAMA3_REPORT["flagship_tokens"], 3)
assert abs(v["llama3_flagship_6nd_flops_calc"] / LLAMA3_REPORT["extrapolated_to_flops"] - 1) < 0.01, "6ND 与论文的 3.8e25 一致"
v["llama3_flagship_tokens_per_param_calc"] = sig(LLAMA3_REPORT["flagship_tokens"] / LLAMA3_REPORT["flagship_params"], 3)
v["chinchilla_tokens_per_param_calc"] = sig(H["chinchilla_tokens"] / H["chinchilla_params"], 3)
v["gopher_tokens_per_param_calc"] = sig(H["gopher_tokens_approx"] / H["gopher_params"], 3)
assert v["chinchilla_tokens_per_param_calc"] == 20.0
v["chinchilla_6nd_flops_calc"] = sig(6 * H["chinchilla_params"] * H["chinchilla_tokens"], 3)

# 回测（后验计算，不是对未发生的数）：Kaplan 的 N_opt = Ne × C_min^0.73 用到 Llama 3 已完成的算力上（超出其拟合范围 1.5e9 参数很远）
c_pf = LLAMA3_REPORT["extrapolated_to_flops"] / K["pf_day_flop"]
v["llama3_flops_in_pf_days_calc"] = sig(c_pf, 3)
v["kaplan_backcast_n_opt_at_llama3_flops_calc"] = sig(K["n_opt_coefficient_ne"] * c_pf ** K["n_opt_exponent"], 2)
v["kaplan_backcast_d_opt_at_llama3_flops_calc"] = sig(K["d_opt_coefficient_de"] * c_pf ** K["d_opt_exponent"], 2)
v["kaplan_backcast_n_opt_over_actual_405b_calc"] = sig(v["kaplan_backcast_n_opt_at_llama3_flops_calc"] / LLAMA3_REPORT["flagship_params"], 2)
v["kaplan_backcast_d_opt_over_actual_tokens_calc"] = sig(v["kaplan_backcast_d_opt_at_llama3_flops_calc"] / LLAMA3_REPORT["flagship_tokens"], 2)
v["kaplan_backcast_n_over_fit_max_n_calc"] = sig(v["kaplan_backcast_n_opt_at_llama3_flops_calc"] / K["fit_n_max"], 2)
v["kaplan_backcast_basis"] = ("按 Kaplan 表 6 的 N_opt = N_e × C_min^0.73、D_opt = D_e × C_min^0.27（C_min 以 PF-day 计）代入 Llama 3 已完成训练的算力 3.8e25 FLOP；"
                              "该算力远在 Kaplan 拟合范围（最大 1.5e9 非嵌入参数、2.3e10 token）之外；C_min 与 6ND 的算力口径不完全相同，只作数量级对照")
assert v["kaplan_backcast_n_opt_over_actual_405b_calc"] > 10, "Kaplan 外推的最优参数量比 Llama 3 实际大一个数量级以上"
assert v["kaplan_backcast_d_opt_over_actual_tokens_calc"] < 0.1

# Hoffmann 方法 3：L = E + A/N^α + B/D^β；闭式最优 N_opt = G (C/6)^a，a = β/(α+β)，G = (αA/βB)^(1/(α+β))
E_, A_, B_, al, be = (H["approach3_E"], H["approach3_A"], H["approach3_B"], H["approach3_alpha"], H["approach3_beta"])


def l_hat(n, d):
    return E_ + A_ / n ** al + B_ / d ** be


v["hoff_a3_loss_chinchilla_calc"] = round(l_hat(H["chinchilla_params"], H["chinchilla_tokens"]), 3)
v["hoff_a3_loss_gopher_calc"] = round(l_hat(H["gopher_params"], H["gopher_tokens_approx"]), 3)
assert v["hoff_a3_loss_chinchilla_calc"] < v["hoff_a3_loss_gopher_calc"]
G = (al * A_ / (be * B_)) ** (1 / (al + be))
c_g = 6 * H["gopher_params"] * H["gopher_tokens_approx"]
n_opt = G * (c_g / 6) ** (be / (al + be))
d_opt = (c_g / 6) / n_opt
v["hoff_a3_nopt_at_gopher_flops_calc"] = sig(n_opt, 2)
v["hoff_a3_dopt_at_gopher_flops_calc"] = sig(d_opt, 2)
v["hoff_a3_gopher_flops_basis"] = "Gopher 的 6ND 粗算（280B × 约 300B token × 6）；token 数是论文给的约数"
assert 3e10 < n_opt < 1.5e11, "方法 3 在 Gopher 算力下的最优参数量应在 3e10–1.5e11 之间（方法 3 的拟合本身受 Besiroglu 等质疑，只作数量级对照）"
v["hoff_a3_exponent_a_from_alpha_beta_calc"] = sig(be / (al + be), 2)
assert v["hoff_a3_exponent_a_from_alpha_beta_calc"] == 0.45 or abs(v["hoff_a3_exponent_a_from_alpha_beta_calc"] - H["a_approach3"]) < 0.02
v["hoff_a3_disputed"] = True                  # Besiroglu 等对方法 3 拟合的批评：数照论文报告导出，正文须同句说明
v["conflict_kaplan_vs_hoffmann"] = True
v["conflict_llama3_extrapolation_constants"] = True
v["conflict_hoffmann_token_range"] = True
v["conflict_llama2_caption_vs_text"] = True
v["conflict_lbnl_2023_twh"] = True

# ============ 三、算力与能源（32.3）
for nm, d in ACCELERATORS.items():
    v.update(take_all(nm, {k: x for k, x in d.items() if k not in ("source", "flops")}))
    v[f"{nm}_source"] = d["source"]
    for fk, rec in d.get("flops", {}).items():
        if rec["tflops"] is None:
            _none_fields.append(f"{nm}_flops_{fk}_tflops")
            continue
        v[f"{nm}_{fk}_tflops"] = rec["tflops"]
        v[f"{nm}_{fk}_precision"] = rec["precision"]
        v[f"{nm}_{fk}_sparsity"] = rec["sparsity"]
for nm0, d in SYSTEMS.items():
    nm = {"dgx_a100_640gb": "dgx_a100"}.get(nm0, nm0)
    v.update(take_all(nm, {k: x for k, x in d.items() if k not in ("source", "flops")}))
    v[f"{nm}_source"] = d["source"]
    for fk, rec in d.get("flops", {}).items():
        v[f"{nm}_{fk}_pflops"] = rec["pflops"]
        v[f"{nm}_{fk}_precision"] = rec["precision"]
        v[f"{nm}_{fk}_sparsity"] = rec["sparsity"]

# 同口径内的比值：标称稠密峰值 ÷ 标称最大功耗（芯片级；都是厂商标称，不是实测）
A1, M3, H1 = ACCELERATORS["a100_sxm"], ACCELERATORS["mi300x"], ACCELERATORS["h100_sxm"]
v["a100_bf16_dense_tflops_per_w_calc"] = sig(A1["flops"]["bf16_dense"]["tflops"] / A1["tdp_w"], 3)
v["mi300x_bf16_dense_tflops_per_w_calc"] = sig(M3["flops"]["bf16_dense"]["tflops"] / M3["max_tbp_w"], 3)
v["a100_bf16_sparse_tflops_per_w_calc"] = sig(A1["flops"]["bf16_sparse"]["tflops"] / A1["tdp_w"], 3)
v["h100_bf16_sparse_tflops_per_w_calc"] = sig(H1["flops"]["bf16_sparse"]["tflops"] / H1["max_power_w"], 3)
v["mi300x_bf16_sparse_tflops_per_w_calc"] = sig(M3["flops"]["bf16_sparse"]["tflops"] / M3["max_tbp_w"], 3)
v["chip_tflops_per_w_basis"] = "标称峰值 TFLOPS ÷ 标称最大功耗（TDP 或 TBP）；稠密对稠密、含稀疏对含稀疏，不跨口径；非实测，不含整机与机房"
assert v["a100_bf16_dense_tflops_per_w_calc"] == 0.78 and v["mi300x_bf16_dense_tflops_per_w_calc"] == 1.74
v["a100_to_mi300x_bf16_dense_peak_ratio_calc"] = sig(M3["flops"]["bf16_dense"]["tflops"] / A1["flops"]["bf16_dense"]["tflops"], 3)
# 整机：8 卡 TDP 合计与整机标称的差
DA, DB = SYSTEMS["dgx_a100_640gb"], SYSTEMS["dgx_b200"]
v["dgx_a100_gpu_tdp_total_kw_calc"] = DA["n_gpus"] * A1["tdp_w"] / 1000
v["dgx_a100_system_over_gpu_tdp_calc"] = sig(DA["system_max_power_kw"] / v["dgx_a100_gpu_tdp_total_kw_calc"], 3)
v["dgx_a100_non_gpu_kw_calc"] = round(DA["system_max_power_kw"] - v["dgx_a100_gpu_tdp_total_kw_calc"], 1)
assert v["dgx_a100_gpu_tdp_total_kw_calc"] == 3.2 and v["dgx_a100_non_gpu_kw_calc"] == 3.3
v["dgx_a100_basis_note"] = "左边是 8 块 A100 的标称 TDP 合计（芯片级），右边是整机标称最大功耗（含 CPU、内存、网络、风扇）；差值不是‘机房开销’"
v["dgx_b200_fp8_dense_pflops_by_page_rule_calc"] = DB["flops"]["fp8_sparse"]["pflops"] / 2
v["dgx_b200_fp8_dense_pflops_per_kw_calc"] = sig(v["dgx_b200_fp8_dense_pflops_by_page_rule_calc"] / DB["system_max_power_kw_approx"], 3)
v["dgx_b200_basis_note"] = "稠密值按页面脚注（稠密 = 所示稀疏规格的一半）折算；功耗为整机标称最大值（约值）；均为标称，不是实测"
# Llama 3：16K 块 H100 的标称 TDP 合计（芯片级，不含主机与机房）
v["llama3_gpu_tdp_total_mw_calc"] = sig(LLAMA3_REPORT["gpus"] * LLAMA3_REPORT["gpu_tdp_w"] / 1e6, 3)
assert v["llama3_gpu_tdp_total_mw_calc"] == 11.2
v["llama3_gpu_tdp_total_basis"] = "16,000 块 × 700 W 的标称 TDP 合计，只是芯片级的上界量级；不含主机 CPU、网络、机房散热，也不是实测用电"

# 论文报的训练能耗
L2, BL, PT = TRAINING_ENERGY["llama2"], TRAINING_ENERGY["bloom"], TRAINING_ENERGY["patterson_2021"]
v["llama2_basis"], v["llama2_source"] = L2["measurement_basis"], L2["source"]
v["llama2_total_gpu_hours"], v["llama2_total_tco2eq"] = L2["total_gpu_hours"], L2["total_tco2eq"]
e_tdp = 0.0
for sz, r in L2["rows"].items():
    for k, x in r.items():
        v[f"llama2_{sz}_{k}"] = x
    e_kwh = r["gpu_hours"] * r["gpu_power_w"] / 1000
    e_tdp += e_kwh
    v[f"llama2_{sz}_tdp_energy_mwh_calc"] = round(e_kwh / 1000, 1)
    v[f"llama2_{sz}_implied_tco2_per_mwh_calc"] = sig(r["tco2eq"] / (e_kwh / 1000), 3)
v["llama2_total_tdp_energy_mwh_calc"] = round(e_tdp / 1000, 1)
v["llama2_implied_tco2_per_mwh_calc"] = sig(L2["total_tco2eq"] / (e_tdp / 1000), 3)
v["llama2_calc_basis"] = "本书反算：GPU 小时 × 表中功率；论文没有给 MWh 与碳强度；各规模反算的碳强度应一致，不一致说明论文用了别的算法"
assert v["llama2_total_tdp_energy_mwh_calc"] == 1272.7
assert max(v[f"llama2_{s}_implied_tco2_per_mwh_calc"] for s in L2["rows"]) - min(v[f"llama2_{s}_implied_tco2_per_mwh_calc"] for s in L2["rows"]) < 0.01
v["bloom_basis"], v["bloom_source"] = BL["measurement_basis"], BL["source"]
for k, x in BL.items():
    if k not in ("source", "measurement_basis", "as_of"):
        v[f"bloom_{k}"] = x
v["bloom_energy_mwh_gpu_tdp_calc"] = round(BL["gpu_hours"] * BL["gpu_tdp_w"] / 1e6, 1)
v["bloom_energy_mwh_all_in_before_pue_calc"] = round((BL["energy_kwh_gpu_tdp"] + BL["energy_kwh_idle_and_infra_extra"]) / 1000, 1)
v["bloom_table4_mwh_with_table4_pue_calc"] = round(BL["table4_bloom_mwh"] * BL["table4_pue_for_bloom"], 1)
v["bloom_extra_over_gpu_tdp_calc"] = sig(BL["energy_kwh_idle_and_infra_extra"] / BL["energy_kwh_gpu_tdp"], 3)
v["bloom_implied_dynamic_gco2_per_kwh_calc"] = round(BL["tco2eq_dynamic"] * 1e6 / BL["energy_kwh_gpu_tdp"])
assert v["bloom_implied_dynamic_gco2_per_kwh_calc"] == BL["grid_gco2eq_per_kwh"] == 57
v["bloom_calc_basis"] = "两个口径：GPU TDP×小时（433.2 MWh）与加闲置/基础设施实测增量（689.8 MWh，均未乘 PUE）；乘 PUE 的 519.6 MWh 只是在表 4 的 433 MWh 上乘表 4 的 PUE 1.2，不是论文的结果"
v["patterson_basis"], v["patterson_source"] = PT["measurement_basis"], PT["source"]
v["patterson_pue_definition_text"] = PT["pue_definition_text"]
for nm, m in PT["models"].items():
    for k, x in m.items():
        v[f"patterson_{nm}_{k}"] = x
    calc = m["watts_per_accelerator"] * m["chips"] * m["days"] * 24 * m["pue"] / 1e6
    v[f"patterson_{nm}_energy_mwh_recomputed_calc"] = round(calc, 1)
    assert abs(calc / m["energy_mwh"] - 1) < 0.015
v["patterson_gpt3_flop_per_joule_calc"] = sig(PT["models"]["gpt3"]["flops"] / (PT["models"]["gpt3"]["energy_mwh"] * 3.6e9), 3)       # 1 MWh = 3.6e9 J
v["patterson_t5_flop_per_joule_calc"] = sig(PT["models"]["t5"]["flops"] / (PT["models"]["t5"]["energy_mwh"] * 3.6e9), 3)
v["patterson_flop_per_joule_basis"] = "论文的总 FLOPs ÷（论文的能耗 MWh × 3.6e9 J）；能耗含 PUE 与主机分摊；FLOPs 是模型训练的理论算量，不是硬件峰值"
v["patterson_tdp_w_tpu_v3"], v["patterson_tdp_w_v100"] = PT["tdp_w_tpu_v3"], PT["tdp_w_v100"]

# PUE 与数据中心用电
for nm, d in PUE_AND_DATACENTER.items():
    v.update(take_all(nm, {k: x for k, x in d.items() if k not in ("source", "measurement_basis")}))
    v[f"{nm}_source"], v[f"{nm}_basis"] = d["source"], d["measurement_basis"]
v["pue_scopes_note"] = "LBNL 是美国全国模拟平均；Google 是自家车队运营商自报；IEA 是全球估算（用电量，不是 PUE）：三者范围不同，不互相比较"
v["lbnl_pue_change_calc"] = round(PUE_AND_DATACENTER["lbnl_2024"]["pue_simulated_2014"] - PUE_AND_DATACENTER["lbnl_2024"]["pue_simulated_2023"], 1)
v["pue_overhead_pct_at_1_09_calc"] = round(100 * (PUE_AND_DATACENTER["google_fleet"]["pue_2025"] - 1))
v["pue_overhead_pct_at_1_4_calc"] = round(100 * (PUE_AND_DATACENTER["lbnl_2024"]["pue_simulated_2023"] - 1))
v["pue_overhead_formula_note"] = "PUE = 设施总能耗 ÷ IT 设备能耗；开销占 IT 能耗的比例 = PUE − 1（Patterson 论文的例子：开销 50% 则 PUE 为 1.50）"
assert (v["pue_overhead_pct_at_1_09_calc"], v["pue_overhead_pct_at_1_4_calc"]) == (9, 40)

for nm in ("iso_iec_30134_2_2026", "green_grid_wp49", "iso_iec_22989_2022", "eu_ai_act_agi_term"):
    v.update(take_all(f"std_{nm}", STANDARDS_AND_DOCS[nm]))

# ============ 四、元分析（32.4）：给了分母的比例
n_all = len(META_ANALYSIS_ITEMS)
cnt = lambda st, ch=None: sum(1 for x in META_ANALYSIS_ITEMS if x[3] == st and (ch is None or x[1] == ch))
v["meta_n_items"] = n_all
v["meta_n_given"], v["meta_n_partial"], v["meta_n_not_given"] = cnt("given"), cnt("partial"), cnt("not_given")
assert (v["meta_n_given"], v["meta_n_partial"], v["meta_n_not_given"]) == (18, 1, 15) and sum((18, 1, 15)) == n_all
v["meta_share_given_pct_calc"] = round(100 * v["meta_n_given"] / n_all, 1)
v["meta_share_given_or_partial_pct_calc"] = round(100 * (v["meta_n_given"] + v["meta_n_partial"]) / n_all, 1)
v["meta_share_not_given_pct_calc"] = round(100 * v["meta_n_not_given"] / n_all, 1)
for ch in (18, 19, 20):
    n_ch = sum(1 for x in META_ANALYSIS_ITEMS if x[1] == ch)
    v[f"meta_ch{ch}_n_items"], v[f"meta_ch{ch}_n_given"], v[f"meta_ch{ch}_n_not_given"] = n_ch, cnt("given", ch), cnt("not_given", ch)
    v[f"meta_ch{ch}_n_partial"] = cnt("partial", ch)
    v[f"meta_ch{ch}_share_given_pct_calc"] = round(100 * cnt("given", ch) / n_ch, 1)
wet = [x for x in META_ANALYSIS_ITEMS if x[1] in (18, 20)]
v["meta_wet_ch18_20_n_items"] = len(wet)
v["meta_wet_ch18_20_n_given"] = sum(1 for x in wet if x[3] == "given")
v["meta_wet_ch18_20_share_given_pct_calc"] = round(100 * v["meta_wet_ch18_20_n_given"] / len(wet), 1)
assert (v["meta_wet_ch18_20_n_items"], v["meta_wet_ch18_20_n_given"]) == (25, 15)
v["meta_independent_review_n_items"] = len(META_ANALYSIS_INDEPENDENT_REVIEWS)
v["meta_no_baseline_n"] = len(META_ANALYSIS_NO_BASELINE)
v["meta_no_baseline_text"] = "；".join(META_ANALYSIS_NO_BASELINE)
v["meta_unit_note"] = "一条 = 资料卡里的一条验证性陈述（可数的成功/尝试）；资料卡里只是计算机基准或纯计算的结果（如序列恢复率、PoseBusters）不算在内"

# ============ 五、AGI 定义（32.5）
for nm, d in AGI_DEFINITIONS.items():
    v.update(take_all(f"agi_{nm}", {k: x for k, x in d.items() if k != "source"}))
    v[f"agi_{nm}_source"] = d["source"]
v["agi_morris_levels_text"] = "；".join(AGI_DEFINITIONS["morris_2023"]["levels"])
v["agi_n_definitions_collected"] = sum(1 for k in AGI_DEFINITIONS if k != "iso_22989") + 1      # 5 条论文/公司 + 1 条标准
v["agi_n_with_measurable_criterion"] = 2                                                          # Legg-Hutter 的公式；Chollet 的 ARC 配套基准
v["agi_measurable_note"] = "只有 Legg-Hutter 的公式与 Chollet 的 ARC 基准给出了可操作的测量办法；OpenAI、ISO、Morris、Bubeck 都没有带门槛数的判据"

# ============ 六、暴露度（32.6）
for nm, d in EXPOSURE_DEFINITIONS.items():
    v.update(take_all(f"exposure_{nm}", {k: x for k, x in d.items() if k != "source"}))
    v[f"exposure_{nm}_source"] = d["source"]

# ============ 冲突：未解决的只导出标志；已解决的导出写法
n_unres = 0
for name, c in SOURCE_CONFLICTS.items():
    if c["resolved"]:
        v[f"conflict_resolved_{name.split('_', 1)[0].lower()}_how"] = c["how_to_write"]
    else:
        n_unres += 1
v["n_source_conflicts"] = len(SOURCE_CONFLICTS)
v["n_source_conflicts_unresolved"] = n_unres
assert v["n_source_conflicts"] == 13 and n_unres == 5
v["conflict_c1_how_to_write"] = SOURCE_CONFLICTS["C1_kaplan_vs_hoffmann_optimal_split"]["how_to_write"]

# 不许有 None；不许夹带前瞻性键
assert all(x is not None for x in v.values()), [k for k, x in v.items() if x is None]
assert not any(w in k for k in v for w in ("expected", "forecast", "future", "projection", "roadmap"))

# ---------- 收集“模块里值为 None”的字段（模块全部常量里的 None 叶子）
mod_none = []
for cname, cval in _module_constants().items():
    if cname in ("TOP500_LISTS", "TOP500_POWER1_KW"):
        continue
    for kind, path, _ in _walk(cval, cname):
        if kind == "none":
            mod_none.append(path)

# ---------- 摘要
print(f"核对日 {v['checked_on']}；共导出 {len(v)} 个值（本章不对未发生的年份给数；外推只做回测）")
print(f"TOP500：{v['top500_n_lists_calc']} 期（{v['top500_first_label']} 至 {v['top500_last_label']}），第 1 名 {v['top500_n1_changes_calc']} 次易主、{v['top500_n1_distinct_systems_calc']} 台系统；"
      f"第 1 名 Rmax {v['top500_n1_1993_06_gf']} GF → {v['top500_n1_2026_11_ef']} EF（{v['top500_n1_2026_11_system']}）；第 500 名 {v['top500_n500_1993_06_gf']} GF → {v['top500_n500_2026_11_tf']} TF")
print(f"  第 500 名年增长（本书据序列重算）：1994–2008 {v['top500_n500_growth_pct_1994_2008_calc']}%（官方 {v['top500_official_n500_growth_pct_per_year_1994_2008']}%）、"
      f"2008–2015 {v['top500_n500_growth_pct_2008_2015_calc']}%（官方 {v['top500_official_n500_growth_pct_per_year_since_2008_as_stated_2014_2015']}%）、2008–2026 {v['top500_n500_growth_pct_2008_2026_calc']}%")
print(f"  回测（只用 {v['top500_backtest_fit_first']}–{v['top500_backtest_fit_last']}）：第 500 名拟合 {v['top500_backtest_n500_fit_growth_pct_calc']}%/年；实际 ÷ 外推 "
      f"2013-06 = {v['top500_backtest_n500_actual_over_fit_2013_06_calc']}、2018-11 = {v['top500_backtest_n500_actual_over_fit_2018_11_calc']}、2026-11 = {v['top500_backtest_n500_actual_over_fit_2026_11_calc']}；"
      f"第 1 名拟合 {v['top500_backtest_n1_fit_growth_pct_calc']}%/年，实际 ÷ 外推 {v['top500_backtest_n1_actual_over_fit_2013_06_calc']}、{v['top500_backtest_n1_actual_over_fit_2018_11_calc']}、{v['top500_backtest_n1_actual_over_fit_2026_11_calc']}")
print(f"规模定律：Kaplan N_opt∝C^{v['kaplan_n_opt_exponent']}、D_opt∝C^{v['kaplan_d_opt_exponent']}（算力×10 → 参数×{v['kaplan_factor_n_per_10x_compute_calc']}、数据×{v['kaplan_factor_d_per_10x_compute_calc']}；"
      f"Hoffmann 转述为 {v['hoff_kaplan_ratio_as_stated_n_times']}、{v['hoff_kaplan_ratio_as_stated_d_times']}）；Hoffmann 方法 1/2/3 的 a = {v['hoff_a_approach1']}/{v['hoff_a_approach2']}/{v['hoff_a_approach3']}")
print(f"  回测 Kaplan→Llama 3 算力 {v['llama3_flops_in_pf_days_calc']:.3g} PF-day：N_opt ≈ {v['kaplan_backcast_n_opt_at_llama3_flops_calc']:.2g}（是实际 405B 的 {v['kaplan_backcast_n_opt_over_actual_405b_calc']} 倍），"
      f"D_opt ≈ {v['kaplan_backcast_d_opt_at_llama3_flops_calc']:.2g} token（实际的 {v['kaplan_backcast_d_opt_over_actual_tokens_calc']} 倍）；Hoffmann 方法 3 损失 Chinchilla {v['hoff_a3_loss_chinchilla_calc']} < Gopher {v['hoff_a3_loss_gopher_calc']}")
print(f"能源：A100 稠密 {v['a100_bf16_dense_tflops_per_w_calc']} TFLOPS/W、MI300X 稠密 {v['mi300x_bf16_dense_tflops_per_w_calc']}（标称峰值/标称功耗）；DGX A100 整机 {v['dgx_a100_system_max_power_kw']} kW 对 8 卡 TDP {v['dgx_a100_gpu_tdp_total_kw_calc']} kW；"
      f"Llama 2 TDP 能量 {v['llama2_total_tdp_energy_mwh_calc']} MWh（反算 {v['llama2_implied_tco2_per_mwh_calc']} tCO2/MWh）；BLOOM {v['bloom_energy_mwh_gpu_tdp_calc']} MWh（TDP）/ {v['bloom_energy_mwh_all_in_before_pue_calc']} MWh（含闲置与基础设施，未乘 PUE）")
print(f"元分析：{v['meta_n_items']} 条，给分母 {v['meta_n_given']}（{v['meta_share_given_pct_calc']}%）、部分 {v['meta_n_partial']}、没给 {v['meta_n_not_given']}（{v['meta_share_not_given_pct_calc']}%）；"
      f"第 18+20 章 {v['meta_wet_ch18_20_n_given']}/{v['meta_wet_ch18_20_n_items']}（{v['meta_wet_ch18_20_share_given_pct_calc']}%）")
print(f"AGI：收 {v['agi_n_definitions_collected']} 条有出处的定义，带可测办法的 {v['agi_n_with_measurable_criterion']} 条")

print("\n—— 本章不印的数（future_facts.NOT_PRINTED，按名字）——")
for name, why in NOT_PRINTED.items():
    print(f"  · {name}：{why}")
print("\n—— 模块里值为 None（核不到）、因此没有导出的字段（均已在 NONE_FIELDS 登记）——")
for path in mod_none:
    print(f"  · {path}")
print("\n—— 导出时跳过的列表/表（算例程序直接 import future_facts）——")
for name in _not_exported:
    print(f"  · {name}")
print("  · TOP500_LISTS / TOP500_YEARS / TOP500_RMAX1_GFLOPS / TOP500_RMAX500_GFLOPS 等逐期序列")
print("\n—— 来源冲突（future_facts.SOURCE_CONFLICTS）——")
for name, c in SOURCE_CONFLICTS.items():
    print(f"  · {name}：{'已解决' if c['resolved'] else '**未解决，值不导出，只导出 conflict_* 标志**'}")

print("\n—— 导出的全部值（名字 = 值，长文本截断到 60 字，仅供人核对）——")
for k, x in v.items():
    s = repr(x)
    print(f"  {k:62s} {s if len(s) <= 62 else s[:60] + '…'}")

# ---------------- 正文直接要用的派生字符串（列表不能进占位符，这里先拼好）
v["top500_anchor_labels_text"] = "、".join(ANCH_LABELS)
v["agi_definition_sources_text"] = "；".join(d["source"] for k, d in AGI_DEFINITIONS.items() if k != "iso_22989")
v["not_printed_names_text"] = "、".join(NOT_PRINTED)
v["unresolved_conflicts_text"] = "、".join(k.split("_", 1)[0] for k, c in SOURCE_CONFLICTS.items() if not c["resolved"])
print(f"\n派生字符串：未解决冲突 = {v['unresolved_conflicts_text']}")

out(**v)
