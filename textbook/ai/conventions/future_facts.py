"""第 32 章（人工智能的未来）的事实模块：规模定律、TOP500 历史序列、算力与能源口径、通用人工智能的可操作定义、
科学范式的元分析清单、就业暴露度的方法学定义。一处定义、处处引用。

【本章纪律（细则 §2.28.1，违反就是废品）】
  1. 本章不对尚未发生的年份给数。只收已经发生、可核到的数；面向未发生年份的任何说法一概不收。
     `check()` 扫全部键名与字符串值，出现“预计/预期/将达到/路线图/预测/forecast/projected/roadmap”一类字样就 raise。
     ——因此原文里带这类字样的句子（Llama 3 论文、NVIDIA 规格页、Chinchilla 论文各有一处）**不存进本模块**，
     只在资料卡里逐字引用；本模块里只留改写，并在 NOT_PRINTED 登记。
  2. 只收论文正文、官方技术报告、官方统计、标准文本、官方规格书。媒体、分析机构估算、第三方汇总站点不收。
  3. 每个数连口径（统计范围、测量方法、单位、截至日期）。口径不全 → NOT_PRINTED；核不到 → None 并在 NONE_FIELDS 登记。
  4. 所有能源与算力的数必须带 `measurement_basis`（整机还是芯片？含不含散热？峰值还是实测？）——`check()` 逐条强制。
     算力 TFLOPS 还必须带 `precision`（哪种精度）与 `sparsity`（含不含稀疏）。
  5. 标准/法规/定义文件类条目记 `checked_on`（2026-12-21），并注明此后可能已变。
  6. 引原文逐字；WebFetch 回来的文字只算二手，`verbatim_verified: False` 的条目正文印之前必须对原文再核一遍。

【怎么用】
  * 列表（TOP500 逐期序列等）放在这里，算例程序直接 `from future_facts import TOP500_YEARS, TOP500_RMAX1_GFLOPS` 使用；
  * `ch32/code/tab32_1.py` 只导出正文要印的标量，列表拼成字符串再导出。
"""
from __future__ import annotations

import re

CHECKED_ON = "2026-12-21"        # 本模块全部标准/文件类条目的核对日（建卡日）
TODAY = "2026-12-21"

# ====================================================================== A. TOP500（top500.org，2026-12-21 取）
TOP500_METHOD = {
    "source": "top500.org：/statistics/perfdevel/（官方逐期表：Sum、#1、#500，单位 GFlop/s）；逐期榜单页 /lists/top500/list/年/月/",
    "as_of": "榜单共 68 期，1993-06 至 2026-11（每年 6 月、11 月各一期）",
    "measurement_basis": "Rmax 是 Linpack（HPL）实测的最大性能；Rpeak 是理论峰值上界。按 Rmax 排名。单位 GFlop/s（本模块内一律用 GFlop/s 存）。",
    "rmax_definition": "Rmax - Maximal LINPACK performance achieved",
    "rpeak_definition": "Rpeak - Theoretical peak performance",
    "ranking_rule": "按 Rmax 值排序（description 页：first by their Rmax value）",
    "linpack_algorithm": "LU factorization with partial pivoting",
    "linpack_operation_count": "2/3 n^3 + O(n^2) double precision floating point operations",
    "linpack_precision": "64 位浮点（FAQ：Flop/s will refer to 64 bit floating point operations）",
    "excluded_methods": "Strassen 类方法；先用低于 64 位精度求解再迭代修正的算法；软件模拟",
    "rpeak_clock_note": "R peak values are calculated using the advertised clock rate of the CPU.",
    "single_number_caveat": "This performance does not reflect the overall performance of a given system, as no single number ever can.",
    "lists_per_year": 2,
    "first_list": "1993-06",
    "n_lists": 68,
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

# 官方在榜单亮点页里自己写的趋势判断（只收已发生的、对过去的描述；原文见资料卡）
TOP500_OFFICIAL_TREND = {
    "as_of": "2014-06、2015-06、2017-11、2018-06、2020-11 各期官方亮点页",
    "measurement_basis": "第 500 名的 Rmax 增长率，官方在 2014/2015 年亮点页中按 1994–2008 与 2008 年以后两段给出",
    "n500_growth_pct_per_year_1994_2008": 90,
    "n500_growth_pct_per_year_since_2008_as_stated_2014_2015": 55,
    "n500_statement_scope": "两个百分数是官方 2014 年和 2015 年亮点页的说法；2015 页把落后年数写作 6 年，2014 页写作 5 年",
    "nov2020_entry_level_pf": 1.32,
    "nov2020_statement": "官方 2020-11 亮点页称这一期反映增长曲线趋平，新上榜系统数是项目自 1993 年以来最少的一期",
    "checked_on": CHECKED_ON,
}

# 2020-11 官方：HPL 与混合精度基准不是同一个量，不能混着比
TOP500_MIXED_PRECISION_NOTE = {
    "as_of": "2020-11 官方亮点页",
    "measurement_basis": "HPL（64 位）实测 vs HPC-AI 混合精度基准实测；两者基准与精度不同",
    "fugaku_hpl_pf": 442,
    "fugaku_hpc_ai_mixed_ef": 2.0,
    "fugaku_hpc_ai_mixed_ef_previous_jun2020": 1.4,
    "note": "官方称这是任何精度、任何硬件上首次超过一百亿亿次的基准测量；它不是 HPL 的 Rmax，不进 TOP500 序列",
}

# 逐期行：(期, #1 Rmax GFlop/s, #500 Rmax GFlop/s, #1 系统名, #1 核数, #1 Rpeak GFlop/s, #1 功耗 kW 或 None)
# 1993-06 至 2001-11、2004-11 的功耗官方未列 → None（共 19 期）。#500 的 Rpeak 未收（NOT_PRINTED）。
# 2018-11 当期页面表头写 GFlop/s 但数值是 TFlop/s 量级，已按 perfdevel 表与亮点页（143.5 PF）校正（冲突 T1）。
TOP500_LISTS = (
    ("1993-06", 59.7, 0.42, "CM-5", 1024, 131.0, None),
    ("1993-11", 124.0, 0.47, "Numerical Wind Tunnel", 140, 235.79, None),
    ("1994-06", 143.4, 0.84, "XP/S140", 3680, 184.0, None),
    ("1994-11", 170.0, 1.16, "Numerical Wind Tunnel", 140, 235.79, None),
    ("1995-06", 170.0, 1.96, "Numerical Wind Tunnel", 140, 235.79, None),
    ("1995-11", 170.0, 2.49, "Numerical Wind Tunnel", 140, 235.79, None),
    ("1996-06", 220.4, 3.31, "SR2201", 1024, 307.2, None),
    ("1996-11", 368.2, 4.62, "CP-PACS", 2048, 614.4, None),
    ("1997-06", 1068.0, 7.67, "ASCI Red", 7264, 1453.0, None),
    ("1997-11", 1338.0, 9.51, "ASCI Red", 9152, 1830.4, None),
    ("1998-06", 1338.0, 13.39, "ASCI Red", 9152, 1830.4, None),
    ("1998-11", 1338.0, 17.12, "ASCI Red", 9152, 1830.4, None),
    ("1999-06", 2121.0, 24.7, "ASCI Red", 9472, 3154.0, None),
    ("1999-11", 2379.0, 33.09, "ASCI Red", 9632, 3207.0, None),
    ("2000-06", 2379.0, 43.82, "ASCI Red", 9632, 3207.0, None),
    ("2000-11", 4938.0, 55.3, "ASCI White", 8192, 12288.0, None),
    ("2001-06", 7226.0, 67.78, "ASCI White", 8192, 12288.0, None),
    ("2001-11", 7226.0, 94.3, "ASCI White", 8192, 12288.0, None),
    ("2002-06", 35860.0, 134.3, "Earth-Simulator", 5120, 40960.0, 3200),
    ("2002-11", 35860.0, 195.8, "Earth-Simulator", 5120, 40960.0, 3200),
    ("2003-06", 35860.0, 241.4, "Earth-Simulator", 5120, 40960.0, 3200),
    ("2003-11", 35860.0, 378.6, "Earth-Simulator", 5120, 40960.0, 3200),
    ("2004-06", 35860.0, 606.9, "Earth-Simulator", 5120, 40960.0, 3200),
    ("2004-11", 70720.0, 840.02, "BlueGene/L", 32768, 91750.0, None),
    ("2005-06", 136800.0, 1166.0, "BlueGene/L", 65536, 183500.0, 716),
    ("2005-11", 280600.0, 1645.7, "BlueGene/L", 131072, 367000.0, 1433),
    ("2006-06", 280600.0, 2026.0, "BlueGene/L", 131072, 367000.0, 1433),
    ("2006-11", 280600.0, 2736.9, "BlueGene/L", 131072, 367000.0, 1433),
    ("2007-06", 280600.0, 4031.0, "BlueGene/L", 131072, 367000.0, 1433),
    ("2007-11", 478200.0, 5937.33, "BlueGene/L", 212992, 596380.0, 2329),
    ("2008-06", 1026000.0, 8996.78, "Roadrunner", 122400, 1375780.0, 2345),
    ("2008-11", 1105000.0, 12593.5, "Roadrunner", 129600, 1456700.0, 2483),
    ("2009-06", 1105000.0, 17110.0, "Roadrunner", 129600, 1456700.0, 2483),
    ("2009-11", 1759000.0, 20070.0, "Jaguar", 224162, 2331000.0, 6950),
    ("2010-06", 1759000.0, 24670.0, "Jaguar", 224162, 2331000.0, 6950),
    ("2010-11", 2566000.0, 31124.36, "Tianhe-1A", 186368, 4701000.0, 4040),
    ("2011-06", 8162000.0, 40187.29, "K computer", 548352, 8773630.0, 9899),
    ("2011-11", 10510000.0, 50941.4, "K computer", 705024, 11280380.0, 12660),
    ("2012-06", 16324751.0, 60824.4, "Sequoia", 1572864, 20132660.0, 7890),
    ("2012-11", 17590000.0, 76411.0, "Titan", 560640, 27112550.0, 8209),
    ("2013-06", 33862700.0, 96646.0, "Tianhe-2", 3120000, 54902400.0, 17808),
    ("2013-11", 33862700.0, 117992.0, "Tianhe-2", 3120000, 54902400.0, 17808),
    ("2014-06", 33862700.0, 134248.88, "Tianhe-2", 3120000, 54902400.0, 17808),
    ("2014-11", 33862700.0, 153357.9, "Tianhe-2", 3120000, 54902400.0, 17808),
    ("2015-06", 33862700.0, 164790.72, "Tianhe-2", 3120000, 54902400.0, 17808),
    ("2015-11", 33862700.0, 206400.0, "Tianhe-2", 3120000, 54902400.0, 17808),
    ("2016-06", 93014593.88, 286239.7, "Sunway TaihuLight", 10649600, 125435900.0, 15371),
    ("2016-11", 93014593.88, 350400.0, "Sunway TaihuLight", 10649600, 125435900.0, 15371),
    ("2017-06", 93014593.88, 433300.0, "Sunway TaihuLight", 10649600, 125435900.0, 15371),
    ("2017-11", 93014593.88, 548672.0, "Sunway TaihuLight", 10649600, 125435900.0, 15371),
    ("2018-06", 122300000.0, 715551.0, "Summit", 2282544, 187659270.0, 8806),
    ("2018-11", 143500000.0, 874800.0, "Summit", 2397824, 200794880.0, 9783),
    ("2019-06", 148600000.0, 1021000.0, "Summit", 2414592, 200790000.0, 10096),
    ("2019-11", 148600000.0, 1142000.0, "Summit", 2414592, 200790000.0, 10096),
    ("2020-06", 415530000.0, 1228000.0, "Fugaku", 7299072, 513850000.0, 28335),
    ("2020-11", 442010000.0, 1316840.0, "Fugaku", 7630848, 537210000.0, 29899),
    ("2021-06", 442010000.0, 1511000.0, "Fugaku", 7630848, 537210000.0, 29899),
    ("2021-11", 442010000.0, 1649110.0, "Fugaku", 7630848, 537210000.0, 29899),
    ("2022-06", 1102000000.0, 1649110.0, "Frontier", 8730112, 1685650000.0, 21100),
    ("2022-11", 1102000000.0, 1729000.0, "Frontier", 8730112, 1685650000.0, 21100),
    ("2023-06", 1194000000.0, 1872000.0, "Frontier", 8699904, 1679820000.0, 22703),
    ("2023-11", 1194000000.0, 2014460.0, "Frontier", 8699904, 1679820000.0, 22703),
    ("2024-06", 1206000000.0, 2129920.0, "Frontier", 8699904, 1714810000.0, 22786),
    ("2024-11", 1742000000.0, 2310230.0, "El Capitan", 11039616, 2746380000.0, 29581),
    ("2025-06", 1742000000.0, 2435000.0, "El Capitan", 11039616, 2746380000.0, 29581),
    ("2025-11", 1809000000.0, 2574020.0, "El Capitan", 11340000, 2821100000.0, 29685),
    ("2026-06", 2198400000.0, 2661460.0, "LineShine", 13789440, 2735820000.0, 42220),
    ("2026-11", 2198400000.0, 2867640.0, "LineShine", 13789440, 2735820000.0, 42220),)

# 逐期序列（算例程序直接用；全部由上面的 TOP500_LISTS 派生，check() 逐项核对等长与大小关系）
TOP500_LABELS = tuple(r[0] for r in TOP500_LISTS)
TOP500_YEARS = tuple(int(r[0][:4]) + (int(r[0][5:]) - 1) / 12 for r in TOP500_LISTS)      # 6 月 = x.417，11 月 = x.833
TOP500_RMAX1_GFLOPS = tuple(r[1] for r in TOP500_LISTS)
TOP500_RMAX500_GFLOPS = tuple(r[2] for r in TOP500_LISTS)
TOP500_SYSTEM1 = tuple(r[3] for r in TOP500_LISTS)
TOP500_CORES1 = tuple(r[4] for r in TOP500_LISTS)
TOP500_RPEAK1_GFLOPS = tuple(r[5] for r in TOP500_LISTS)
TOP500_POWER1_KW = tuple(r[6] for r in TOP500_LISTS)           # 含 None（19 期）

# 锚点（人核对用；check() 断言它们与逐期序列一致）。单位 GFlop/s。
TOP500_ANCHORS = {
    "as_of": "各期官方榜单",
    "measurement_basis": "Linpack（HPL）Rmax，64 位；#1 为当期第 1 名，#500 为当期第 500 名",
    "jun1993_n1_gflops": 59.7,
    "jun1993_n500_gflops": 0.42,
    "jun2008_n1_gflops": 1026000.0,
    "jun2008_n500_gflops": 8996.78,
    "nov2010_n1_gflops": 2566000.0,
    "nov2010_n500_gflops": 31124.36,
    "jun2022_n1_gflops": 1102000000.0,
    "nov2025_n1_gflops": 1809000000.0,
    "jun2026_n1_gflops": 2198400000.0,
    "nov2026_n1_gflops": 2198400000.0,
    "nov2026_n500_gflops": 2867640.0,
    "nov2026_n1_system": "LineShine",
    "nov2026_n1_cores": 13789440,
    "nov2026_n1_rpeak_gflops": 2735820000.0,
    "nov2026_n1_power_kw": 42220,
    "nov2026_power_basis": "榜单列的系统功耗，官方未在榜单页说明是否含散热；只作整机量级参考",
}

# ====================================================================== B. 规模定律原始论文
KAPLAN_2020 = {
    "source": "Kaplan 等 2020，arXiv:2001.08361v1（2020-01-23）",
    "as_of": "论文发布日 2020-01-23",
    "measurement_basis": "测试损失（nats/token，WebText2 测试集），N 只数非嵌入参数；算力 C≈6NBS 为估算而非实测；PF-day = 8.64e19 FLOP",
    "pf_day_flop": 8.64e19,
    "compute_formula": "C ≈ 6NBS",
    "n_definition": "N 为非嵌入参数量（不含词嵌入与位置嵌入）",
    "form_loss_n": "L(N) = (N_c/N)^alpha_N",
    "alpha_n": 0.076,
    "n_c": 8.8e13,
    "n_c_unit": "非嵌入参数个数",
    "form_loss_d": "L(D) = (D_c/D)^alpha_D",
    "alpha_d": 0.095,
    "d_c": 5.4e13,
    "d_c_unit": "token",
    "form_loss_cmin": "L(C_min) = (C_c^min/C_min)^alpha_C^min",
    "alpha_cmin": 0.050,
    "c_c_min": 3.1e8,
    "c_c_min_unit": "PF-day",
    "form_loss_nd": "L(N,D) = [(N_c/N)^(alpha_N/alpha_D) + D_c/D]^alpha_D",
    "alpha_c_naive": 0.057,
    "c_c_naive": 1.6e7,
    "c_c_naive_unit": "PF-day（固定批量的朴素算力）",
    "b_star_tokens": 2.1e8,
    "alpha_b": 0.21,
    "n_opt_exponent": 0.73,
    "n_opt_coefficient_ne": 1.3e9,
    "n_opt_coefficient_unit": "参数个数；自变量 C_min 以 PF-day 计",
    "batch_exponent": 0.24,
    "s_min_exponent": 0.03,
    "d_opt_exponent": 0.27,
    "d_opt_coefficient_de": 2.0e10,
    "d_opt_coefficient_unit": "token（1 个 epoch）",
    "doubling_n_loss_factor": 0.95,
    "fit_n_min": 768,
    "fit_n_max": 1.5e9,
    "fit_n_unit": "非嵌入参数个数",
    "fit_d_min_tokens": 2.2e7,
    "fit_d_max_tokens": 2.3e10,
    "fit_context_tokens": 1024,
    "fit_steps": 2.5e5,
    "fit_batch_tokens": 512 * 1024,
    "webtext2_tokens": 2.29e10,
    "stated_span_cmin_orders": 8,
    "stated_span_n_orders": 6,
    "stated_span_d_orders": 2,          # 原文写 over two orders；与上面 2.2e7–2.3e10（约 3 个数量级）打架，见 SOURCE_CONFLICTS
    "scope_no_deviation_stated": "作者写明：在上端没有观察到偏离这些趋势的迹象，但性能终究要在损失归零之前趋平",
    "scope_not_fundamental": "作者写明：拟合常数取决于 WebText2、词表与分词，因此没有根本意义",
    "scope_no_theory": "作者写明：对所提出的任何一条规模定律，目前没有扎实的理论解释",
    "scope_trust_unknown": "作者写明：没有理论或对修正项的系统认识，很难判断这些规律在什么条件下可信",
    "scope_nd_small_d": "作者写明：L(N,D) 的拟合在最小的 D 上较差",
    "scope_ctx_ignored": "作者写明：算力估算忽略了与上下文长度有关的项",
    "checked_on": CHECKED_ON,
}

HOFFMANN_2022 = {
    "source": "Hoffmann 等 2022（Chinchilla），arXiv:2203.15556v1（2022-03-29）",
    "as_of": "论文发布日 2022-03-29",
    "measurement_basis": "训练损失/测试损失（按论文各方法）；N 与 FLOPs 都把嵌入计入；FLOPs ≈ 6ND 为估算而非实测",
    "compute_formula": "FLOPs ≈ 6ND",
    "n_definition": "N 为总参数量（含嵌入）",
    "n_models_trained": 400,
    "n_models_trained_note": "原文：over 400 models，即 400 多个模型",
    "fit_params_min": 7.0e7,
    "fit_params_max_abstract": 1.6e10,
    "fit_tokens_min_abstract": 5.0e9,
    "fit_tokens_max_abstract": None,                 # 摘要写 500B、引言写 400B+，打架 → 不印（C3）
    "fit_tokens_max_intro": None,
    "approach1_params_min": 7.0e7,
    "approach1_params_max": 1.0e10,
    "approach1_n_horizons": 4,
    "approach1_horizon_range_factor": 16,
    "approach2_n_flop_counts": 9,
    "approach2_flops_min": 6.0e18,
    "approach2_flops_max": 3.0e21,
    "approach2_params_max": 1.6e10,
    "form_loss": "L(N,D) = E + A/N^alpha + B/D^beta",
    "approach3_E": 1.69,
    "approach3_A": 406.4,
    "approach3_B": 410.7,
    "approach3_alpha": 0.34,
    "approach3_beta": 0.28,
    "approach3_note": "附录 D 式 (10) 的值；Besiroglu 等指出正文取整后的参数与原始拟合不符（见 BESIROGLU_2024）",
    "a_approach1": 0.50,
    "b_approach1": 0.50,
    "a_approach2": 0.49,
    "b_approach2": 0.51,
    "a_approach3": 0.46,
    "b_approach3": 0.54,
    "a_kaplan_as_listed": 0.73,
    "b_kaplan_as_listed": 0.27,
    "ci_basis": "表 2 的区间为自助法（80% 子样本重复 100 次）的第 10 与第 90 百分位",
    "a_approach1_ci": (0.488, 0.502),
    "a_approach2_ci": (0.462, 0.534),
    "a_approach3_ci": (0.454, 0.455),
    "chinchilla_params": 7.0e10,
    "chinchilla_tokens": 1.4e12,
    "gopher_params": 2.8e11,
    "gopher_tokens_approx": 3.0e11,
    "same_compute_as_gopher": True,
    "kaplan_ratio_as_stated_n_times": 5.5,
    "kaplan_ratio_as_stated_d_times": 1.8,
    "table3_approach1_header": "参数量 | FLOPs | token 数（逐字取自表 3，方法 1）",
    "table3_approach1": (
        (4.0e8, 1.92e19, 8.0e9),
        (1.0e9, 1.21e20, 2.02e10),
        (1.0e10, 1.23e22, 2.051e11),
        (6.7e10, 5.76e23, 1.5e12),
        (1.75e11, 3.85e24, 3.7e12),
        (2.8e11, 9.90e24, 5.9e12),
        (5.2e11, 3.43e25, 1.1e13),
        (1.0e12, 1.27e26, 2.12e13),
        (1.0e13, 1.30e28, 2.162e14),
    ),
    "caveat_two_runs": "作者写明：大规模上只有两次可比的训练（Chinchilla 与 Gopher），中间规模没有额外检验",
    "caveat_concavity": "作者写明：在高算力预算处观察到 log N_opt 有些上凹，因此仍可能高估了大模型的最优规模",
    "caveat_epochs": "作者写明：所有模型都只训练了不到一个 epoch 的数据",
    "caveat_extrapolation": "作者写明：把结论外推多个数量级存在显著不确定性",
    "caveat_curvature": "作者写明：后续工作可以把可能存在的曲率纳入拟合",
    "explained_difference_kaplan": "作者给出的差异原因：Kaplan 对所有模型用固定的 token 数与学习率日程，且其模型多在 1 亿参数以下，而本文多在 5 亿参数以上",
    "checked_on": CHECKED_ON,
}

# 后来者对两篇论文分歧的讨论（论文正文，第三方；不是官方文件）
PEARCE_SONG_2024 = {
    "source": "Pearce 与 Song，TMLR 2024-11，arXiv:2406.12907v3",
    "as_of": "2024-11",
    "measurement_basis": "论文内的模拟与重新拟合；局部指数是在小规模区间内的斜率",
    "claim": "分歧大部分可归因于 Kaplan 数的是非嵌入参数而不是总参数，再加上其分析在小规模上做",
    "local_exponent_non_embedding": 0.78,
    "local_exponent_total_params": 0.51,
}

BESIROGLU_2024 = {
    "source": "Besiroglu 等（Epoch AI），arXiv:2404.10102v2（预印本）",
    "as_of": "预印本 v2",
    "measurement_basis": "对 Chinchilla 方法 3 的重新拟合；根据论文 TeX 源码里的数据",
    "claim": "方法 3 的报告估计与前两种方法不一致、拟合不了提取出的数据，且置信区间窄得不可信",
    "cause_optimizer": "原因之一：优化器在收敛前停止",
    "cause_rounding": "原因之二：正文里参数取整（TeX 源码里 beta 约 0.2849，正文写 0.28）",
    "beta_tex_source": 0.2849,
    "beta_body": 0.28,
    "status": "预印本，未见正式发表版；本书只作为批评意见转述",
}

# 自报的外推与算力量（均为论文自己写的、对已完成训练的描述）
LLAMA3_REPORT = {
    "source": "Llama 3 论文，arXiv:2407.21783v3",
    "as_of": "论文 v3",
    "measurement_basis": "论文自报：规模定律拟合用的小模型算力 6e18–1e22 FLOP；旗舰为实际训练完的 405B 模型；MFU 为实测",
    "scaling_models_flops_min": 6.0e18,
    "scaling_models_flops_max": 1.0e22,
    "scaling_models_params_min": 4.0e7,
    "scaling_models_params_max": 1.6e10,
    "fit_alpha": 0.53,
    "fit_a": None,                                   # 论文给 A=0.29，与其自称的 16.55T 对不上（C6）→ 不印
    "extrapolated_to_flops": 3.8e25,
    "extrapolated_params": 4.02e11,
    "extrapolated_tokens": None,                     # 论文写 16.55T，与拟合常数的算术结果对不上 → 不印
    "flagship_params": 4.05e11,
    "flagship_tokens": 1.56e13,
    "claim_qualitative": "作者自述：这一外推跨越四个数量级，相当准确，只是略微低估了最终性能（定性说法，无数字）",
    "gpus": 16000,
    "gpu_model": "H100",
    "gpu_tdp_w": 700,
    "mfu_pct_range": (38, 43),
    "tflops_per_gpu_mfu43": 430,
    "tflops_per_gpu_mfu41": 400,
    "tflops_per_gpu_mfu38": 380,
    "interruptions_in_54_days": 466,
    "energy_or_carbon_reported_in_paper": False,
    "checked_on": CHECKED_ON,
}

GPT3_COMPUTE = {
    "source": "GPT-3 论文，arXiv:2005.14165v4，表 D.1",
    "as_of": "论文 v4",
    "measurement_basis": "总训练算力（论文估算，含前向与反向），单位 PF-day 与 FLOP",
    "pf_days_175b": 3640,
    "flops_175b": 3.14e23,
}

PALM_MFU = {
    "source": "PaLM 论文，arXiv:2204.02311v5，表 3",
    "as_of": "论文 v5",
    "measurement_basis": "MFU = 实测 token 吞吐 / 在峰值 FLOPs 下的理论最大吞吐，只计前向+反向，不计重算",
    "mfu_gpt3_pct": 21.3,
    "mfu_gpt3_hardware": "V100",
    "mfu_gopher_pct": 32.5,
    "mfu_gopher_hardware": "TPU v3",
    "mfu_mt_nlg_pct": 30.2,
    "mfu_mt_nlg_hardware": "A100",
    "mfu_palm_pct": 46.2,
    "mfu_palm_hardware": "6144 块 TPU v4",
    "hfu_palm_pct": 57.8,
}

# ====================================================================== C. 加速卡规格书、能耗、PUE、数据中心用电
# 每张卡的 flops 记录：precision（精度）、sparsity（含不含稀疏）、tflops（标称峰值，不是实测）
ACCELERATORS = {
    "a100_sxm": {
        "source": "NVIDIA A100 数据表（2021-06 版）",
        "as_of": "数据表 Jun21",
        "measurement_basis": "单卡（SXM 模块）；厂商标称最大热设计功耗；算力为厂商标称峰值，不是实测；不含整机与机房",
        "tdp_w": 400,
        "tdp_kind": "最大 TDP（Max TDP）",
        "memory_bandwidth_gb_s_80gb": 2039,
        "flops": {
            "bf16_dense": {"precision": "BF16 张量核心", "sparsity": "无稀疏", "tflops": 312},
            "bf16_sparse": {"precision": "BF16 张量核心", "sparsity": "含稀疏", "tflops": 624},
            "tf32_dense": {"precision": "TF32 张量核心", "sparsity": "无稀疏", "tflops": 156},
            "tf32_sparse": {"precision": "TF32 张量核心", "sparsity": "含稀疏", "tflops": 312},
            "fp64_vector": {"precision": "FP64", "sparsity": "不适用", "tflops": 9.7},
            "fp64_tensor": {"precision": "FP64 张量核心", "sparsity": "不适用", "tflops": 19.5},
            "fp32": {"precision": "FP32", "sparsity": "不适用", "tflops": 19.5},
        },
        "checked_on": CHECKED_ON,
    },
    "h100_sxm": {
        "source": "NVIDIA H100 官方产品页（nvidia.com/en-us/data-center/h100/）",
        "as_of": "2026-12-21 取页",
        "measurement_basis": "单卡（SXM）；厂商标称最大功耗（可配置）；算力为厂商标称峰值，不是实测；页面只给含稀疏的张量算力",
        "max_power_w": 700,
        "max_power_note": "页面写 Up to 700W (configurable)",
        "memory_bandwidth_tb_s": 3.35,
        "flops": {
            "bf16_sparse": {"precision": "BF16 张量核心", "sparsity": "含稀疏（页面脚注 With sparsity）", "tflops": 1979},
            "bf16_dense": {"precision": "BF16 张量核心", "sparsity": "无稀疏（页面未给）", "tflops": None},
            "fp8_sparse": {"precision": "FP8 张量核心", "sparsity": "含稀疏（页面脚注 With sparsity）", "tflops": 3958},
            "tf32": {"precision": "TF32 张量核心", "sparsity": "页面脚注对该项是否适用未能逐项核实", "tflops": None},
            "fp64_vector": {"precision": "FP64", "sparsity": "不适用", "tflops": 34},
            "fp64_tensor": {"precision": "FP64 张量核心", "sparsity": "不适用", "tflops": 67},
            "fp32": {"precision": "FP32", "sparsity": "不适用", "tflops": 67},
        },
        "checked_on": CHECKED_ON,
    },
    "mi300x": {
        "source": "AMD Instinct MI300X 数据表（GD-83，版权年 2025）",
        "as_of": "数据表 2025",
        "measurement_basis": "单卡（OAM）；厂商标称最大总板功率（TBP）；算力为厂商标称峰值，不是实测",
        "max_tbp_w": 750,
        "memory_gb": 192,
        "memory_bandwidth_tb_s": 5.3,
        "flops": {
            "bf16_dense": {"precision": "BF16/FP16 矩阵", "sparsity": "无稀疏", "tflops": 1307.4},
            "bf16_sparse": {"precision": "BF16/FP16 矩阵", "sparsity": "含稀疏", "tflops": 2614.9},
            "fp8_dense": {"precision": "FP8 矩阵", "sparsity": "无稀疏", "tflops": 2614.9},
            "fp8_sparse": {"precision": "FP8 矩阵", "sparsity": "含稀疏", "tflops": 5229.8},
            "fp64_vector": {"precision": "FP64 向量", "sparsity": "不适用", "tflops": 81.7},
            "fp64_matrix": {"precision": "FP64 矩阵", "sparsity": "不适用", "tflops": 163.4},
        },
        "checked_on": CHECKED_ON,
    },
    "tpu_v4": {
        "source": "Jouppi 等，ISCA 2023，arXiv:2304.01433，表 4",
        "as_of": "论文发表时",
        "measurement_basis": "单芯片（ASIC+HBM）；功耗为生产负载下的实测，不含主机与机房；峰值算力为标称；论文未给 TDP",
        "tdp_w": None,                                # 表中为 N.A.
        "idle_w": 90,
        "min_w": 121,
        "mean_w": 170,
        "max_w": 192,
        "transistors": 2.2e10,
        "flops": {
            "peak": {"precision": "bf16 或 int8", "sparsity": "论文未说明稀疏", "tflops": 275},
        },
        "mlperf_note": "论文表 6 在 64 芯片系统上跑 MLPerf，A100 的功耗是 TPU v4 的 1.3–1.9 倍",
        "checked_on": CHECKED_ON,
    },
    "tpu_v3": {
        "source": "Jouppi 等，ISCA 2023，arXiv:2304.01433，表 4",
        "as_of": "论文发表时",
        "measurement_basis": "单芯片（ASIC+HBM）；功耗为生产负载下的实测，不含主机与机房；峰值算力为标称",
        "idle_w": 123,
        "min_w": 175,
        "mean_w": 220,
        "max_w": 262,
        "transistors": 1.0e10,
        "flops": {
            "peak": {"precision": "bf16", "sparsity": "论文未说明稀疏", "tflops": 123},
        },
        "checked_on": CHECKED_ON,
    },
}

# 整机（服务器）规格：功耗是整机，口径不同于上面的单卡，不能直接和 tdp_w 混加
SYSTEMS = {
    "dgx_a100_640gb": {
        "source": "NVIDIA DGX A100 640GB 数据表",
        "as_of": "数据表（取页日 2026-12-21）",
        "measurement_basis": "整机（8 块 A100 80GB + CPU + 内存 + 网络）；厂商标称最大系统功耗；不含机房散热",
        "n_gpus": 8,
        "system_max_power_kw": 6.5,
        "ai_pflops_headline": None,                  # 数据表写 5 petaFLOPS AI，未写精度与稀疏 → 算不了，不印
        "checked_on": CHECKED_ON,
    },
    "dgx_b200": {
        "source": "NVIDIA DGX B200 官方页",
        "as_of": "2026-12-21 取页",
        "measurement_basis": "整机（8 块 Blackwell GPU + 2 颗 Xeon 8570 + 内存 + 网络）；厂商标称最大系统功耗约值；不含机房散热",
        "n_gpus": 8,
        "system_max_power_kw_approx": 14.3,
        "flops": {
            "fp8_sparse": {"precision": "FP8 张量核心", "sparsity": "含稀疏（页面脚注：所示为稀疏规格）", "pflops": 72},
            "fp4_sparse": {"precision": "FP4 张量核心", "sparsity": "含稀疏", "pflops": 144},
            "fp4_dense": {"precision": "FP4 张量核心", "sparsity": "无稀疏", "pflops": 72},
        },
        "dense_vs_sparse_rule": "页面脚注称稠密性能是所示稀疏规格的一半",
        "checked_on": CHECKED_ON,
    },
}

# 论文正文自己报的训练能耗/碳排
TRAINING_ENERGY = {
    "llama2": {
        "source": "Llama 2 论文，arXiv:2307.09288v2，表 2",
        "as_of": "论文 v2",
        "measurement_basis": "只按 GPU 的 TDP×GPU 小时估算；正文写明不含互连、非 GPU 服务器功耗与数据中心散热；A100-80GB 的 TDP 取 400 W 或 350 W；碳排为论文给出的 tCO2eq",
        "caption_conflict_note": "表题说功率已按 PUE 调整，与正文口径相反（C7）",
        "rows": {
            "7b": {"gpu_hours": 184320, "gpu_power_w": 400, "tco2eq": 31.22},
            "13b": {"gpu_hours": 368640, "gpu_power_w": 400, "tco2eq": 62.44},
            "34b": {"gpu_hours": 1038336, "gpu_power_w": 350, "tco2eq": 153.90},
            "70b": {"gpu_hours": 1720320, "gpu_power_w": 400, "tco2eq": 291.42},
        },
        "total_gpu_hours": 3311616,
        "total_tco2eq": 539.00,
        "carbon_intensity_stated": None,             # 论文没给，本书反算只作 _calc
        "energy_mwh_stated": None,                   # 论文没给 MWh
        "checked_on": CHECKED_ON,
    },
    "bloom": {
        "source": "BLOOM 论文，arXiv:2211.02001v1",
        "as_of": "论文 v1",
        "measurement_basis": "GPU 小时×TDP 估算（论文称无法追踪实时功耗），忽略 CPU；另给闲置与基础设施的实测增量",
        "gpu_hours": 1082990,
        "gpu_model": "A100 SXM4 80GB",
        "gpu_tdp_w": 400,
        "energy_kwh_gpu_tdp": 433196,
        "train_wall_clock": "118 天 5 小时 41 分",
        "grid_gco2eq_per_kwh": 57,
        "tco2eq_dynamic": 24.69,
        "energy_kwh_idle_and_infra_extra": 256646,
        "tco2eq_idle_and_infra_extra": 14.6,
        "tco2eq_embodied": 11.2,
        "tco2eq_total_all_in": 50.5,
        "table4_pue_for_bloom": 1.2,
        "table4_bloom_mwh": 433,
        "checked_on": CHECKED_ON,
    },
    "patterson_2021": {
        "source": "Patterson 等 2021，arXiv:2104.10350，表 4",
        "as_of": "论文发布时",
        "measurement_basis": "能耗 = 每加速器实测平均功耗（含内存、网卡、风扇、主机 CPU 的分摊）× 芯片数 × 时间 × PUE；Google 模型由作者实测，GPT-3 的 V100 功耗、FLOPs、PUE 由 OpenAI 提供",
        "models": {
            "et_nas": {"watts_per_accelerator": 208, "chips": 200, "days": 6.8, "flops": 2.91e21, "energy_mwh": 7.5, "pue": 1.10},
            "t5": {"watts_per_accelerator": 310, "chips": 512, "days": 20, "flops": 4.05e22, "energy_mwh": 85.7, "pue": 1.12},
            "meena": {"watts_per_accelerator": 289, "chips": 1024, "days": 30, "flops": 1.12e23, "energy_mwh": 232, "pue": 1.09},
            "gshard_600b": {"watts_per_accelerator": 288, "chips": 1024, "days": 3.1, "flops": 1.33e22, "energy_mwh": 24.1, "pue": 1.09},
            "switch": {"watts_per_accelerator": 245, "chips": 1024, "days": 27, "flops": 8.22e22, "energy_mwh": 179, "pue": 1.10},
            "gpt3": {"watts_per_accelerator": 330, "chips": 10000, "days": 14.8, "flops": 3.14e23, "energy_mwh": 1287, "pue": 1.10},
        },
        "tdp_w_tpu_v2": 280,
        "tdp_w_tpu_v3": 450,
        "tdp_w_v100": 300,
        "pue_definition_text": "If the overhead were 50%, the Power Usage Effectiveness (PUE) would be 1.50.",
        "gpt3_energy_is_derived_by_patterson": True,
    },
}

# PUE 的定义、官方/运营商统计（口径各不相同，互相不可直接比较）
PUE_AND_DATACENTER = {
    "lbnl_2024": {
        "source": "LBNL/美国能源部《2024 United States Data Center Energy Usage Report》（LBNL-2001637）",
        "as_of": "报告覆盖 2014–2023 年；系统已发生年份的估算",
        "measurement_basis": "美国全国数据中心用电的自下而上估算（服务器、存储、网络、基础设施含散热）；PUE 是模拟值，假定系统按设计投运；报告自己不给 PUE 的形式定义",
        "verbatim_verified": False,                  # 经 WebFetch 摘要取得，正文印之前必须对 PDF 再核
        "twh_2014_2016_approx": 60,
        "twh_2018_approx": 76,
        "share_2018_pct": 1.9,
        "twh_2023": None,                            # 报告 p.52 写 176，p.58 写约 178，打架（C9）
        "share_2023_pct": 4.4,
        "server_twh_2014_approx": 30,
        "server_twh_2023_approx": 100,
        "pue_simulated_2014": 1.6,
        "pue_simulated_2023": 1.4,
        "wue_l_per_kwh_approx": 0.36,
        "checked_on": CHECKED_ON,
    },
    "iea_energy_and_ai": {
        "source": "国际能源署（IEA）《Energy and AI》",
        "as_of": "2024 年数据（IEA 称为 estimated，即估算值）",
        "measurement_basis": "全球数据中心用电估算，含服务器、存储、网络设备及配套部件（含散热）；IEA 自己写明对现状和未来的数据中心用电都有很大不确定性",
        "verbatim_verified": False,
        "twh_2024_estimated": 415,
        "share_of_global_2024_pct": 1.5,
        "growth_pct_per_year_last_five_years": 12,
        "is_estimate": True,
        "checked_on": CHECKED_ON,
    },
    "google_fleet": {
        "source": "Google 数据中心效率页（datacenters.google/efficiency），运营商自报",
        "as_of": "2025 年（滚动 12 个月）",
        "measurement_basis": "Google 自家大规模稳定运行数据中心的全车队平均 PUE，含全部开销来源；运营商自报，非官方统计，不代表行业",
        "verbatim_verified": False,
        "pue_2025": 1.09,
        "pue_2024": 1.09,
        "pue_2019_2023": 1.10,
        "checked_on": CHECKED_ON,
    },
}

# ====================================================================== 标准与定义类文件（均记 checked_on；此后可能已变）
STANDARDS_AND_DOCS = {
    "iso_iec_30134_2_2026": {
        "name": "ISO/IEC 30134-2:2026 数据中心关键性能指标 第 2 部分：电能利用效率（PUE）",
        "edition": "第 2 版",
        "published": "2026-01-16",
        "replaces": "ISO/IEC 30134-2:2016",
        "pue_categories": "PUE1 基础、PUE2 中级、PUE3 高级（按测量分辨率分级）",
        "it_energy_definition_2016_edition": "information technology (IT) equipment energy consumption: energy consumed, measured in kilowatt-hour (kWh), by equipment that is used to store, process, and transport data within the computer room, telecommunication room and control room spaces",
        "pue_formula_text": None,                    # 第 2 版公式与总能耗定义原文未取到 → 不印
        "document_type": "国际标准（ISO 官网页禁止用其内容喂 AI 工具，只记最少事实）",
        "verbatim_verified": False,
        "checked_on": CHECKED_ON,
        "may_have_changed_since": True,
    },
    "green_grid_wp49": {
        "name": "Green Grid 白皮书 WP#49（2012）",
        "document_type": "行业白皮书，不是标准文本；ISO/IEC 30134-2 的参考文献引用了它",
        "pue_definition_gist": "PUE 是设施总能耗与 IT 设备能耗之比",
        "pue_min": 1.0,
        "caveat_gist": "白皮书写明 PUE 不是数据中心生产率指标，也不是独立完整的能效指标，不鼓励不加分析地用 PUE 比较不同数据中心",
        "verbatim_verified": False,
        "checked_on": CHECKED_ON,
        "may_have_changed_since": True,
    },
    "iso_iec_22989_2022": {
        "name": "ISO/IEC 22989:2022 人工智能概念与术语",
        "edition": "第 1 版",
        "published": "2022-07",
        "term_3_1_14": "general AI / AGI / artificial general intelligence",
        "agi_definition": "type of AI system that addresses a broad range of tasks with a satisfactory level of performance",
        "note_2_stronger_sense": "AGI is often used in a stronger sense, meaning systems that not only can perform a wide variety of tasks, but all tasks that a human can perform.",
        "narrow_ai_definition": "type of AI system that is focused on defined tasks to address a specific problem",
        "document_type": "国际标准；本书只见到 iTeh 预览件，印之前要对 ISO 官方文本再核",
        "section_5_2_body_read": False,
        "verbatim_verified": False,
        "checked_on": CHECKED_ON,
        "may_have_changed_since": True,
    },
    "eu_ai_act_agi_term": {
        "name": "欧盟 2024/1689 号条例（官方公报 XHTML 全文）",
        "agi_term_occurrences": 0,
        "defined_term_instead": "第 3(63) 条定义的是通用目的 AI 模型（general-purpose AI model），是法律概念，不是 AGI 判据",
        "document_type": "法规文本",
        "verbatim_verified": True,
        "checked_on": CHECKED_ON,
        "may_have_changed_since": True,
    },
}

# ====================================================================== D. 通用人工智能的可操作定义（只收能核到出处的）
AGI_DEFINITIONS = {
    "openai_charter": {
        "source": "OpenAI Charter（openai.com/charter，2026-12-21 取页）",
        "as_of": "取页日；页面发布日期未核实",
        "criterion_text": "highly autonomous systems that outperform humans at most economically valuable work",
        "kind": "公司章程里的描述性定义；没有可测的判据或基准",
        "checked_on": CHECKED_ON,
        "may_have_changed_since": True,
    },
    "legg_hutter_2007": {
        "source": "Legg 与 Hutter 2007，arXiv:0712.3329v1",
        "as_of": "2007",
        "criterion_text": "Intelligence measures an agent's ability to achieve goals in a wide range of environments.",
        "formula_text": "Upsilon(pi) := sum over mu in E of 2^(-K(mu)) V_mu^pi",
        "kind": "形式化度量；作者自己写明 Kolmogorov 复杂度 K 不可计算，只能近似",
        "checked_on": CHECKED_ON,
        "may_have_changed_since": False,
    },
    "chollet_2019": {
        "source": "Chollet 2019，arXiv:1911.01547v2",
        "as_of": "2019",
        "criterion_text": "The intelligence of a system is a measure of its skill-acquisition efficiency over a scope of tasks, with respect to priors, experience, and generalization difficulty.",
        "kind": "定义加配套基准（ARC）；作者主张 ARC 可测一种类人的通用流体智力",
        "checked_on": CHECKED_ON,
        "may_have_changed_since": False,
    },
    "morris_2023": {
        "source": "Morris 等，arXiv:2311.02462v5（2025-09-24 版；ICML 2024，PMLR 235）",
        "as_of": "v5",
        "criterion_text": "表现 × 通用性 的矩阵；表现分级按“有相关技能的成年人样本”的百分位",
        "levels": (
            "0 无 AI", "1 Emerging（等于或略好于不熟练的人）", "2 Competent（至少技能成年人的第 50 百分位）",
            "3 Expert（第 90 百分位）", "4 Exceptional（第 99 百分位；早期版本称 Virtuoso）", "5 Superhuman（胜过 100% 的人）"),
        "n_principles": 6,
        "limit_text": "we do not propose a benchmark in this paper",
        "kind": "分级框架，不是基准；各级的测法由别处另定",
        "checked_on": CHECKED_ON,
        "may_have_changed_since": False,
    },
    "bubeck_2023": {
        "source": "Bubeck 等 2023（Sparks of AGI），arXiv:2303.12712v5",
        "as_of": "v5",
        "criterion_text": "We use AGI to refer to systems that demonstrate broad capabilities of intelligence, including reasoning, planning, and the ability to learn from experience, and with these capabilities at or above human-level.",
        "limit_text": "This definition does not specify how to measure or compare these abilities.",
        "kind": "论文自用的工作定义；作者自己写明它没有给出测量办法",
        "checked_on": CHECKED_ON,
        "may_have_changed_since": False,
    },
    "iso_22989": {
        "source": "见 STANDARDS_AND_DOCS.iso_iec_22989_2022",
        "kind": "标准文本里的术语定义；只说‘广泛任务上有令人满意的表现’，没有门槛数",
    },
}

# ====================================================================== E. 科学范式的元分析清单（第 18、19、20 章资料卡整理）
# 一条 = 资料卡里的一条“验证性陈述”。status：given（给了分母）、partial（只给了部分口径）、not_given（没给分母）
META_ANALYSIS_ITEMS = (
    ("18-01", 18, "RFdiffusion 无条件单体 9/18", "given"),
    ("18-02", 18, "RFdiffusion TIM 桶至少 8/11", "given"),
    ("18-03", 18, "RFdiffusion 对称寡聚体至少 87/608", "given"),
    ("18-04", 18, "RFdiffusion 二面体 D2/D3/D4 的成功数", "not_given"),
    ("18-05", 18, "RFdiffusion 二十面体 1/48", "given"),
    ("18-06", 18, "RFdiffusion p53/MDM2 55/96", "given"),
    ("18-07", 18, "RFdiffusion Ni2+ 18/36、37/44、17/17", "given"),
    ("18-08", 18, "RFdiffusion 从头设计结合体约 19%（N/M 未给）", "not_given"),
    ("18-09", 18, "ProteinMPNN 可溶 73/96、SEC 50", "given"),
    ("18-10", 18, "ProteinMPNN 原始 AF 序列试了 150 条、可溶数未给", "not_given"),
    ("18-11", 18, "ProteinMPNN C5/C6 环 88%、27.7% 对 40%、0（集合大小未给）", "not_given"),
    ("18-12", 18, "ProteinMPNN 纳米颗粒 13/76（27 个骨架）", "given"),
    ("18-13", 18, "ProteinMPNN 单体晶体结构 1 个（尝试数未给）", "not_given"),
    ("18-14", 18, "ProteinMPNN 环状结构 10 个（尝试数未给）", "not_given"),
    ("18-15", 18, "ProteinMPNN SH3 结合体（无计数）", "not_given"),
    ("18-16", 18, "虚拟筛选 AmpC 5/44（选了 51）", "given"),
    ("18-17", 18, "虚拟筛选 D4 122/549（选了 589）", "given"),
    ("18-18", 18, "虚拟筛选褪黑素受体 15/38（选了 40）", "given"),
    ("19-01", 19, "盘古 2018 年 88 个命名气旋", "given"),
    ("19-02", 19, "热浪论文 60 次热浪（2000–2023）", "given"),
    ("19-03", 19, "极端纪录论文 2020 年 244,450 个格点", "given"),
    ("19-04", 19, "GraphCast 对 HRES 1,380 个目标（变量×预报时效×层次，不是个例数）", "partial"),
    ("19-05", 19, "GraphCast 热带气旋个例数", "not_given"),
    ("19-06", 19, "AIFS 热带气旋个例数与数值", "not_given"),
    ("19-07", 19, "GenCast 区域极端事件个例数", "not_given"),
    ("19-08", 19, "GraphCast 大气河", "not_given"),
    ("19-09", 19, "GraphCast 前 2% 极端事件", "not_given"),
    ("20-01", 20, "A-Lab 36/57、353 次实验、17 天", "given"),
    ("20-02", 20, "A-Lab 17/57 未得到、其中 11 个慢动力学", "given"),
    ("20-03", 20, "A-Lab 353 个配方中 30%", "given"),
    ("20-04", 20, "Xue 2016 从 36 个合成出 14 个新合金", "given"),
    ("20-05", 20, "GNoME 736 个独立实现（分母含糊：2.2M 还是 381k）", "not_given"),
    ("20-06", 20, "GNoME 可用的锂离子导体个数（只有图）", "not_given"),
    ("20-07", 20, "A-Lab 主动学习：9 个靶标改进、6 个零产率（进入主动学习的总数未记）", "not_given"),
)

# 独立复核（单列，不并入上面的 34 条）：每一条都给了分母
META_ANALYSIS_INDEPENDENT_REVIEWS = (
    ("R-01", "Leeman 等对 A-Lab：18/36、8/36、24/36、3/36 的错误计数"),
    ("R-02", "Leeman 等对 A-Lab：修订后成功率 3/58（约 5%），其中 2 个此前已知"),
    ("R-03", "Cheetham 与 Seshadri：审 GNoME 2,047 条中的 250 条"),
    ("R-04", "Cheetham 与 Seshadri：384,870 条稳定结构中的 10 条（全部在 ICSD 里查到，只有 1 条空间群相同）"),
)
META_ANALYSIS_NO_BASELINE = (
    "A-Lab 的人类基线未给", "Ada 的人类基线未给", "Ada 的贝叶斯优化对随机搜索未给")

# ====================================================================== F. 就业暴露度的方法学定义与声明限制（不收任何岗位数量）
EXPOSURE_DEFINITIONS = {
    "eloundou_2023": {
        "source": "Eloundou 等，arXiv:2303.10130v5（工作论文）",
        "as_of": "v5",
        "definition_text": "We define exposure as a proxy for potential economic impact without distinguishing between labor-augmenting or labor-displacing effects.",
        "operational_text": "a measure of whether access to an LLM or LLM-powered system would reduce the time required for a human to perform a specific DWA or complete a task by at least 50 percent",
        "threshold_pct_time_reduction": 50,
        "threshold_note": "作者自己说这个 50% 门槛有些随意，为便于标注员判断而选",
        "rubric_levels": "E0 无暴露、E1 直接暴露、E2 加软件后暴露、E3 加图像能力后暴露（分析时 E2 与 E3 合并）",
        "limit_text": "This exposure measure reflects an estimate of the technical capacity to make human labor more efficient; however, social, economic, regulatory, and other determinants imply that technical feasibility does not guarantee labor productivity or automation outcomes.",
        "limit_text_table4": "it does not necessarily suggest that their tasks can be fully automated by these technologies",
        "onet_version": "O*NET 27.2",
        "onet_n_occupations": 1016,
        "checked_on": CHECKED_ON,
    },
    "ilo_wp96_2023": {
        "source": "ILO 工作论文 96（2023，Gmyrek、Berg、Bescond）",
        "as_of": "2023",
        "definition_gist": "用 GPT-4 给任务打分，按 ISCO-08 四位职业汇总，列出更可能受 GPT-4 类技术影响的职业",
        "limit_text": "We stress the focus of our work on the concepts of 'exposure' and 'potential', which does not imply automation",
        "limit_upper_bound": "our exercise is likely to be estimating the upper bound of the exposure to GPT",
        "limit_no_headline": "The objective of this exercise is not to derive headline figures",
        "verbatim_verified": False,
        "checked_on": CHECKED_ON,
    },
}

# ====================================================================== 本章不印的（名字 → 原因）
NOT_PRINTED = {
    # ---- A
    "top500_n500_rpeak": "第 500 名的 Rpeak 没有逐期核取，口径不全",
    "transistor_count_timeline": "厂商官方规格页没有给晶体管数；只在 TPU v4 论文表里有两个点（TPU v3 约 1e10、TPU v4 约 2.2e10），连不成年表",
    # ---- B
    "hoffmann_fit_tokens_max": "摘要写到 500B token、引言写 400B 以上，两处打架，上限不印",
    "llama3_fit_coefficient_a": "论文给的 A=0.29 与指数 0.53 代入后算不出它自称的 16.55T token，内部不自洽",
    "llama3_extrapolated_tokens": "同上，论文自称的 16.55T 与自己的拟合常数对不上",
    "hoffmann_text_175b_280b_numbers": "§3.4 正文里 175B、280B 的 FLOPs 与 token 数跟表 3 不一致，只用表 3",
    "hoffmann_tableA3_approach3_175b_flops": "附录表 A3 方法 3 的 175B 行 FLOPs 印成 1.26e24，而 6ND 是 1.26e25，疑似排版错",
    "kaplan_span_d_orders": "原文称 D 跨过两个多数量级，而 2.2e7 到 2.3e10 约三个数量级，不印这个‘数量级’说法",
    "forward_wording_quotes": "几处原文逐字句含面向未发生情形的字样（Llama 3 论文、NVIDIA 规格页、Chinchilla 论文各一处）：只在资料卡里逐字引用，不进模块、不进正文",
    # ---- C
    "h100_bf16_dense_tflops": "H100 官方页只给含稀疏的数，稠密值页面没印，不推算",
    "h100_tf32_tflops": "页面脚注 With sparsity 对 TF32 一项是否适用，未能逐项核实",
    "tpu_v4_tdp_w": "论文表中 TDP 一栏写 N.A.，不印",
    "dgx_a100_headline_pflops": "数据表写 5 petaFLOPS AI，没写精度与是否稀疏，没法做算术",
    "llama2_carbon_intensity_and_mwh": "论文没给碳强度也没给 MWh；本书反算只作 _calc，不当论文数字",
    "llama3_energy_and_carbon": "Llama 3 论文正文没有能耗与碳排数；模型卡里的数没取",
    "bloom_table4_other_models": "BLOOM 表 4 里 GPT-3、Gopher、OPT 的数含推算项，斜体标记在提取中丢失，不印",
    "gpt3_energy": "GPT-3 论文没报能耗；1,287 MWh 是 Patterson 等据 OpenAI 提供的数推出的，只算在 Patterson 名下",
    "palm_gopher_energy": "PaLM、Gopher 的能耗未读到，不印",
    "iso_30134_2_pue_formula": "ISO/IEC 30134-2:2026 的公式与总能耗定义原文未取到；ISO 官网页禁止用其内容喂 AI 工具",
    "lbnl_2023_twh": "LBNL 报告 p.52 写 176 TWh、p.58 写约 178 TWh，同一份报告内部打架，两个都不印",
    "lbnl_other_years": "2014–2016、2018、2023 之外各年的 LBNL 数没核，不印",
    "iea_regional_figures": "IEA 分地区的数没逐条核，不印",
    "pue_industry_survey_averages": "论文转引的美国数据中心平均 PUE 1.58/1.59 与 Uptime 调查的 1.54 是行业调查/二手来源，不算官方统计，不收为数据",
    "all_datacenter_later_year_numbers": "任何关于数据中心未来用电的数，一律不收",
    # ---- D
    "agi_timeline_opinions": "关于什么时候达到 AGI 的任何观点，一律不收",
    "iso_22989_section_5_2_body": "ISO/IEC 22989 的 5.2 节正文没读到，只用 3.1.14 的术语条",
    # ---- F
    "exposure_share_numbers": "各研究报告的暴露占比与岗位数，一律不收",
    "felten_aioe": "Felten 等 AIOE 指数的方法学文件没取到",
    "ilo_2025_refined_index": "ILO 2025 修订指数的文件没取到",
}

# NOT_PRINTED 里哪些名字在本模块里有对应字段、该字段必须是 None（名字 → 字段路径）
NONE_FIELDS = {
    "hoffmann_fit_tokens_max": "HOFFMANN_2022.fit_tokens_max_abstract",
    "hoffmann_fit_tokens_max_intro": "HOFFMANN_2022.fit_tokens_max_intro",
    "llama3_fit_coefficient_a": "LLAMA3_REPORT.fit_a",
    "llama3_extrapolated_tokens": "LLAMA3_REPORT.extrapolated_tokens",
    "h100_bf16_dense_tflops": "ACCELERATORS.h100_sxm.flops.bf16_dense.tflops",
    "h100_tf32_tflops": "ACCELERATORS.h100_sxm.flops.tf32.tflops",
    "tpu_v4_tdp_w": "ACCELERATORS.tpu_v4.tdp_w",
    "dgx_a100_headline_pflops": "SYSTEMS.dgx_a100_640gb.ai_pflops_headline",
    "llama2_carbon_intensity_and_mwh": "TRAINING_ENERGY.llama2.carbon_intensity_stated",
    "llama2_mwh_not_stated": "TRAINING_ENERGY.llama2.energy_mwh_stated",
    "lbnl_2023_twh": "PUE_AND_DATACENTER.lbnl_2024.twh_2023",
    "iso_30134_2_pue_formula": "STANDARDS_AND_DOCS.iso_iec_30134_2_2026.pue_formula_text",
}
# 上面个别名字不在 NOT_PRINTED 的键里（同一原因的拆分），登记到这里指向它们所属的条目
NONE_FIELD_PARENT = {
    "hoffmann_fit_tokens_max_intro": "hoffmann_fit_tokens_max",
    "llama2_mwh_not_stated": "llama2_carbon_intensity_and_mwh",
}

# ====================================================================== 两个来源打架的
SOURCE_CONFLICTS = {
    "C1_kaplan_vs_hoffmann_optimal_split": {
        "what": "给定算力，最优模型参数量与数据量怎么分：Kaplan 2020 给 N_opt 正比于 C^0.73、D_opt 正比于 C^0.27；Hoffmann 2022 三种方法给 0.50/0.50、0.49/0.51、0.46/0.54",
        "side_a": "Kaplan：N_opt ∝ C^0.73，D_opt ∝ C^0.27（非嵌入参数；模型多在 1 亿参数以下）",
        "side_b": "Hoffmann：N_opt ∝ C^a，D_opt ∝ C^b，a 约 0.5、b 约 0.5（总参数；模型多在 5 亿参数以上）",
        "partial_explanations": "Hoffmann 自己归因于固定 token 数与学习率日程、模型规模区间不同；Pearce 与 Song 归因于非嵌入对总参数的计数差别加小规模分析；Besiroglu 等另批评 Hoffmann 方法 3 的拟合",
        "resolved": False,
        "how_to_write": "两个结论并排写，各带自己的计数口径与拟合范围；不说谁‘对’，只说两者拟合的规模区间都在它们各自的范围内；用 Llama 3 的已知事实（405B、15.6T token）看哪个更接近实际做法",
    },
    "C2_hoffmann_describes_kaplan_ratio": {
        "what": "Hoffmann 描述 Kaplan：算力增大 10 倍，模型增 5.5 倍、数据只增 1.8 倍；用 Kaplan 的指数 0.73/0.27 算是 10^0.73 约 5.37 倍、10^0.27 约 1.86 倍",
        "resolved": True,
        "how_to_write": "正文用指数，倍数由程序算出（5.37、1.86），注明 Hoffmann 转述的是 5.5 与 1.8",
    },
    "C3_hoffmann_token_range": {
        "what": "Hoffmann 摘要写 5 到 500B token，引言写 5B 到 400B 以上",
        "resolved": False,
        "how_to_write": "token 上限不印，只印参数量范围（7000 万到 160 亿以上）",
    },
    "C4_kaplan_orders_of_d": {
        "what": "Kaplan 说数据量跨了两个多数量级，而他自己写的数据集范围 2.2e7 到 2.3e10 约三个数量级",
        "resolved": True,
        "how_to_write": "只印范围的两端，数量级由程序算",
    },
    "C5_kaplan_batch_b_star": {
        "what": "Kaplan §1.4 写临界批量 2e8 token，表 5 写 2.1e8",
        "resolved": True,
        "how_to_write": "取表 5 的 2.1e8",
    },
    "C6_llama3_extrapolation_constants": {
        "what": "Llama 3 论文给的拟合常数（A=0.29、指数 0.53）代入 3.8e25 FLOP 约得 10.5T token，而论文说外推得 16.55T；又说外推跨四个数量级，而 1e22 到 3.8e25 是 3.58 个",
        "resolved": False,
        "how_to_write": "不印 A，也不印 16.55T；只印算力范围两端、405B 与 15.6T 这些实际训练的数",
    },
    "C7_llama2_caption_vs_text": {
        "what": "Llama 2 表 2 表题说功率已按 PUE 调整，正文却说只按 GPU TDP 算、不含散热",
        "resolved": False,
        "how_to_write": "按正文口径（只含 GPU TDP）写，并注明表题与正文措辞不一致",
    },
    "C8_bloom_scope": {
        "what": "BLOOM 表 4 里的 433 MWh 只有 GPU TDP×小时；论文自己的全口径另有闲置与基础设施增量 256,646 kWh",
        "resolved": True,
        "how_to_write": "两个数分开写，每个带口径，不相加成一个‘BLOOM 总能耗’，除非连 PUE 一起交代",
    },
    "C9_lbnl_2023_twh": {
        "what": "LBNL 报告同一份文件里 2023 年用电 p.52 写 176 TWh、p.58 写约 178 TWh",
        "resolved": False,
        "how_to_write": "不印 2023 年的 TWh，只印占比 4.4% 与 2014–2016、2018 的数；印之前对 PDF 再核",
    },
    "C10_pue_scopes": {
        "what": "PUE 数互不可比：LBNL 是美国全国模拟平均（1.6 到 1.4），Google 是自家车队实测（1.09）；论文转引的 1.58 与 Uptime 的 1.54 是行业调查",
        "resolved": True,
        "how_to_write": "每个 PUE 都写明是谁的、什么范围；不拿不同范围的 PUE 相比",
    },
    "C11_top500_labels": {
        "what": "T1：2018-11 当期页表头写 GFlop/s、数值是 TFlop/s 量级；T2：2013–2015 的第 1 名页面写 Tianhe-2A、官方第 1 名时间线写 Tianhe-2；T3：/resources/top-systems/ 页过时（缺 LineShine，NWT 只出现一期）",
        "resolved": True,
        "how_to_write": "T1 用 perfdevel 表与亮点页的 143.5 PF；T2 写 Tianhe-2；T3 不用该页，一律用逐期榜单页",
    },
    "C12_morris_level_naming": {
        "what": "Morris 等第 4 级早期版本叫 Virtuoso，v5 叫 Exceptional",
        "resolved": True,
        "how_to_write": "按 v5 写 Exceptional，注明早期版本叫法",
    },
    "C13_agi_definitions_differ": {
        "what": "各来源的 AGI 定义结构不同：ISO 22989 说广泛任务上表现令人满意；OpenAI 说在多数有经济价值的工作上胜过人；Morris 是分级矩阵；Chollet 是技能获取效率；Bubeck 自己说没给测量办法",
        "resolved": True,
        "how_to_write": "并排列出，不选一个当‘标准’；写明哪些带可测判据（只有 Legg-Hutter 的公式和 Chollet 的 ARC 配套基准）、哪些没有",
    },
}

# ====================================================================== 校验
_DATE = re.compile(r"^\d{4}-\d{2}(-\d{2})?$")

# 键名里不许出现的前瞻性字样
_FORWARD_KEY = re.compile(
    r"(预计|预期|将达到|将要|即将|路线图|预测|展望|forecast|project(ed|ion)|roadmap|expect|anticipat|future|will_|planned|outlook)", re.I)
# 字符串值里不许出现的前瞻性字样
_FORWARD_STR = re.compile(
    r"(预计|预期|将达到|将要|即将|路线图|预测|展望|forecast|projected|projection|roadmap|expected to|anticipated|will reach|will be reached|outlook)", re.I)

# 能源/算力类键名（出现就必须有 measurement_basis）
_ENERGY_KEY = re.compile(
    r"(_w$|^w$|_kw$|_mw$|_mwh$|_kwh$|_twh$|tflops|pflops|_flops$|^flops$|flop$|_flop$|pue|co2|gpu_hours|^tops$|pf_days|mfu|hfu|tdp)", re.I)
_FLOPS_REC_KEY = re.compile(r"^(tflops|pflops)$")
_MAX_STRING = 2500


def _walk(obj, path=""):
    """遍历所有键、字符串值、None 叶子。"""
    if isinstance(obj, dict):
        for k, v in obj.items():
            kp = f"{path}.{k}" if path else str(k)
            yield ("key", kp, k)
            yield from _walk(v, kp)
    elif isinstance(obj, (list, tuple)):
        for i, v in enumerate(obj):
            yield from _walk(v, f"{path}[{i}]")
    elif isinstance(obj, str):
        yield ("str", path, obj)
    elif obj is None:
        yield ("none", path, None)


def _module_constants():
    g = globals()
    return {k: v for k, v in g.items() if k.isupper() and not k.startswith("_") and isinstance(v, (dict, list, tuple))}


def _check_basis(obj, path, basis, prec_spec):
    """遍历嵌套 dict：凡含能源/算力类键，就必须能从本层或祖先层找到 measurement_basis；
    含 tflops/pflops 的记录还必须有 precision 与 sparsity。"""
    if isinstance(obj, dict):
        basis = obj.get("measurement_basis", basis)
        prec_spec = (obj.get("precision", prec_spec[0]), obj.get("sparsity", prec_spec[1]))
        for k, v in obj.items():
            if _ENERGY_KEY.search(str(k)) and not isinstance(v, (dict, list, tuple)):
                assert basis, f"{path}.{k}：能源/算力的数没有 measurement_basis（整机还是芯片、含不含散热、峰值还是实测）"
            if _FLOPS_REC_KEY.match(str(k)):
                assert prec_spec[0] and prec_spec[1], f"{path}.{k}：算力必须带 precision 与 sparsity"
        for k, v in obj.items():
            _check_basis(v, f"{path}.{k}", basis, prec_spec)
    elif isinstance(obj, (list, tuple)):
        for i, v in enumerate(obj):
            _check_basis(v, f"{path}[{i}]", basis, prec_spec)


def _get(path):
    cur = globals()[path.split(".")[0]]
    for part in path.split(".")[1:]:
        cur = cur[part]
    return cur


# 不含逐期大表与派生序列的常量（序列里的 None 功耗另行登记）
_BASIS_EXEMPT = {"TOP500_LISTS", "TOP500_LABELS", "TOP500_YEARS", "TOP500_RMAX1_GFLOPS", "TOP500_RMAX500_GFLOPS",
                 "TOP500_SYSTEM1", "TOP500_CORES1", "TOP500_RPEAK1_GFLOPS", "TOP500_POWER1_KW",
                 "META_ANALYSIS_ITEMS", "META_ANALYSIS_INDEPENDENT_REVIEWS", "META_ANALYSIS_NO_BASELINE",
                 "NOT_PRINTED", "NONE_FIELDS", "NONE_FIELD_PARENT", "SOURCE_CONFLICTS"}


# 只是标准/定义/方法学文件的条目：不含测得的能源算力数，改由 checked_on 约束
_DOC_ONLY = {"STANDARDS_AND_DOCS", "AGI_DEFINITIONS", "EXPOSURE_DEFINITIONS"}


def check() -> None:
    consts = _module_constants()

    # ---- 零、纪律扫描
    for name, d in consts.items():
        for kind, path, val in _walk(d, name):
            if kind == "key":
                assert not _FORWARD_KEY.search(str(val)), f"{path}：键名带前瞻性字样——本章不对未发生的年份给数"
            elif kind == "str":
                assert not _FORWARD_STR.search(val), f"{path}：字符串里出现前瞻性字样——这类句子只许在资料卡里逐字引用，不进模块"
                assert len(val) <= _MAX_STRING, f"{path}：字符串超长"
                assert '"' not in val, f"{path}：中文字符串里不许出现英文直引号"

    # ---- 一、NOT_PRINTED 与 None 字段互相钉死
    for must in ("top500_n500_rpeak", "transistor_count_timeline", "forward_wording_quotes", "all_datacenter_later_year_numbers",
                 "agi_timeline_opinions", "exposure_share_numbers"):
        assert must in NOT_PRINTED, f"{must} 必须留在 NOT_PRINTED 里"
    for name, path in NONE_FIELDS.items():
        parent = NONE_FIELD_PARENT.get(name, name)
        assert parent in NOT_PRINTED, f"{name}：NONE_FIELDS 登记了但 NOT_PRINTED 里没有（{parent}）"
        assert _get(path) is None, f"{path}：登记为不印，值却不是 None"
    registered = set(NONE_FIELDS.values())
    for name, d in consts.items():
        if name in _BASIS_EXEMPT:
            continue
        for kind, path, val in _walk(d, name):
            if kind == "none":
                assert path in registered, f"{path}：值为 None 但没有在 NONE_FIELDS 登记（核不到必须说清为什么不印）"
    # 逐期表里功耗为 None 的 19 期：官方 1993-06 至 2001-11 与 2004-11 未列
    none_power = [r[0] for r in TOP500_LISTS if r[6] is None]
    assert len(none_power) == 19 and none_power[-1] == "2004-11" and "2001-11" in none_power

    # ---- 二、能源/算力条目必须有口径
    for name, d in consts.items():
        if name in _BASIS_EXEMPT or name in _DOC_ONLY:
            continue
        if isinstance(d, dict):
            _check_basis(d, name, d.get("measurement_basis"), (None, None))
    for name in ("TOP500_METHOD", "TOP500_ANCHORS", "KAPLAN_2020", "HOFFMANN_2022", "LLAMA3_REPORT", "GPT3_COMPUTE", "PALM_MFU",
                 "TOP500_OFFICIAL_TREND", "TOP500_MIXED_PRECISION_NOTE"):
        assert consts[name].get("measurement_basis"), f"{name} 缺 measurement_basis"
    for k, d in ACCELERATORS.items():
        assert d.get("measurement_basis") and d.get("as_of") and d.get("checked_on"), k
    for k, d in SYSTEMS.items():
        assert d.get("measurement_basis") and d.get("as_of") and d.get("checked_on"), k
    for k, d in TRAINING_ENERGY.items():
        assert d.get("measurement_basis") and d.get("as_of"), k
    for k, d in PUE_AND_DATACENTER.items():
        assert d.get("measurement_basis") and d.get("as_of") and d.get("checked_on"), k
        assert isinstance(d.get("verbatim_verified"), bool), f"{k}：必须标明是否对原文逐字核过"
    # 单卡功耗与整机功耗口径不同：整机条目必须声明整机
    for k, d in SYSTEMS.items():
        assert "整机" in d["measurement_basis"] and "机房" in d["measurement_basis"], f"{k}：整机条目须声明整机且说明含不含机房散热"
    for k, d in ACCELERATORS.items():
        assert "单卡" in d["measurement_basis"] or "单芯片" in d["measurement_basis"], k

    # ---- 三、标准与文件类：checked_on、此后可能已变
    for k, r in STANDARDS_AND_DOCS.items():
        assert _DATE.match(str(r.get("checked_on"))) and r["checked_on"] <= TODAY, f"{k}: checked_on 缺失或格式不对"
        assert r.get("may_have_changed_since") is True, f"{k}: 必须注明此后可能已变"
        assert isinstance(r.get("verbatim_verified"), bool), f"{k}: 必须标明是否对原文逐字核过"
    for k, r in AGI_DEFINITIONS.items():
        if k != "iso_22989":
            assert _DATE.match(str(r.get("checked_on"))), k
    for k, r in EXPOSURE_DEFINITIONS.items():
        assert _DATE.match(str(r.get("checked_on"))), k
    assert STANDARDS_AND_DOCS["eu_ai_act_agi_term"]["agi_term_occurrences"] == 0

    # ---- 四、TOP500 逐期序列
    n = len(TOP500_LISTS)
    assert n == TOP500_METHOD["n_lists"] == 68
    assert len(TOP500_YEARS) == len(TOP500_RMAX1_GFLOPS) == len(TOP500_RMAX500_GFLOPS) == len(TOP500_LABELS) == n
    assert TOP500_LABELS[0] == "1993-06" and TOP500_LABELS[-1] == "2026-11"
    assert all(a < b for a, b in zip(TOP500_YEARS, TOP500_YEARS[1:])), "期次必须严格递增、无缺期"
    assert all(min(abs((b - a) - 5 / 12), abs((b - a) - 7 / 12)) < 1e-9 for a, b in zip(TOP500_YEARS, TOP500_YEARS[1:])), "6→11 间隔 5 个月、11→6 间隔 7 个月，无缺期"
    for lab in TOP500_LABELS:
        assert lab[5:] in ("06", "11"), lab
    for i, (lab, r1, r500, nm, cores, rpk, pw) in enumerate(TOP500_LISTS):
        assert 0 < r500 < r1, f"{lab}: #500 必须小于 #1"
        assert r1 <= rpk * (1 + 1e-9), f"{lab}: Rmax 不能超过 Rpeak"
        if i:
            assert r500 >= TOP500_LISTS[i - 1][2] * 0.99, f"{lab}: #500 逐期应不降（容许 1% 取整）"
    a = TOP500_ANCHORS
    d = dict(zip(TOP500_LABELS, TOP500_LISTS))
    for lab, k1, k500 in (("1993-06", "jun1993_n1_gflops", "jun1993_n500_gflops"), ("2008-06", "jun2008_n1_gflops", "jun2008_n500_gflops"),
                          ("2010-11", "nov2010_n1_gflops", "nov2010_n500_gflops"), ("2026-11", "nov2026_n1_gflops", "nov2026_n500_gflops")):
        assert d[lab][1] == a[k1] and d[lab][2] == a[k500], lab
    assert d["2022-06"][1] == a["jun2022_n1_gflops"] and d["2025-11"][1] == a["nov2025_n1_gflops"] and d["2026-06"][1] == a["jun2026_n1_gflops"]
    assert d["2026-11"][3] == a["nov2026_n1_system"] and d["2026-11"][4] == a["nov2026_n1_cores"]
    assert d["2026-11"][5] == a["nov2026_n1_rpeak_gflops"] and d["2026-11"][6] == a["nov2026_n1_power_kw"]
    assert d["2018-11"][1] == 143.5e6 and d["2018-11"][5] == 200794.88e3, "2018-11 已按 T1 校正为 TFlop/s 量级"
    assert d["2013-06"][3] == "Tianhe-2" and d["2024-11"][3] == "El Capitan"

    # ---- 五、规模定律：论文里自洽的几处断言
    K = KAPLAN_2020
    assert abs(2 ** (-K["alpha_n"]) - K["doubling_n_loss_factor"]) < 0.005
    assert abs(K["n_opt_exponent"] + K["d_opt_exponent"] - 1.0) < 1e-9
    assert K["fit_batch_tokens"] == 524288
    H = HOFFMANN_2022
    assert abs(H["a_approach1"] + H["b_approach1"] - 1) < 1e-9 and abs(H["a_approach2"] + H["b_approach2"] - 1) < 1e-9
    assert abs(H["a_approach3"] + H["b_approach3"] - 1) < 1e-9
    assert abs(H["approach3_beta"] / (H["approach3_alpha"] + H["approach3_beta"]) - H["a_approach3"]) < 0.01, "a = beta/(alpha+beta)"
    assert abs(H["approach3_alpha"] / (H["approach3_alpha"] + H["approach3_beta"]) - H["b_approach3"]) < 0.01, "b = alpha/(alpha+beta)"
    for n_, f_, d_ in H["table3_approach1"]:
        assert abs(6 * n_ * d_ / f_ - 1) < 0.06, f"表 3：FLOPs 应约等于 6ND（{n_}）"
    assert abs(6 * H["chinchilla_params"] * H["chinchilla_tokens"] / (6 * H["gopher_params"] * H["gopher_tokens_approx"]) - 1) < 0.20, "Chinchilla 与 Gopher 约同算力（Gopher 的 token 数是约数，6ND 粗算差 17%）"
    assert abs(GPT3_COMPUTE["pf_days_175b"] * K["pf_day_flop"] / GPT3_COMPUTE["flops_175b"] - 1) < 0.01

    # ---- 六、能耗：论文表内部的加法与公式
    L2 = TRAINING_ENERGY["llama2"]
    assert sum(r["gpu_hours"] for r in L2["rows"].values()) == L2["total_gpu_hours"]
    assert abs(sum(r["tco2eq"] for r in L2["rows"].values()) - L2["total_tco2eq"]) < 0.05
    B = TRAINING_ENERGY["bloom"]
    assert abs(B["gpu_hours"] * B["gpu_tdp_w"] / 1000 - B["energy_kwh_gpu_tdp"]) < 1, "BLOOM：GPU 小时 × TDP = 433,196 kWh"
    P = TRAINING_ENERGY["patterson_2021"]["models"]
    for nm, m in P.items():
        calc = m["watts_per_accelerator"] * m["chips"] * m["days"] * 24 * m["pue"] / 1e6
        assert abs(calc / m["energy_mwh"] - 1) < 0.015, f"Patterson {nm}：按式子复算应与表一致"
    assert abs(GPT3_COMPUTE["flops_175b"] / P["gpt3"]["flops"] - 1) < 1e-9
    assert SYSTEMS["dgx_a100_640gb"]["system_max_power_kw"] > SYSTEMS["dgx_a100_640gb"]["n_gpus"] * ACCELERATORS["a100_sxm"]["tdp_w"] / 1000
    ar = ACCELERATORS["a100_sxm"]["flops"]
    assert ar["bf16_sparse"]["tflops"] == 2 * ar["bf16_dense"]["tflops"]
    mr = ACCELERATORS["mi300x"]["flops"]
    assert abs(mr["bf16_sparse"]["tflops"] - 2 * mr["bf16_dense"]["tflops"]) < 0.2

    # ---- 七、元分析清单：编号唯一、状态合法、分章计数与资料卡一致
    ids = [x[0] for x in META_ANALYSIS_ITEMS]
    assert len(ids) == len(set(ids)) == 34
    assert all(x[3] in ("given", "partial", "not_given") for x in META_ANALYSIS_ITEMS)
    cnt = {(ch, st): sum(1 for x in META_ANALYSIS_ITEMS if x[1] == ch and x[3] == st) for ch in (18, 19, 20) for st in ("given", "partial", "not_given")}
    assert (cnt[(18, "given")], cnt[(18, "not_given")]) == (11, 7)
    assert (cnt[(19, "given")], cnt[(19, "partial")], cnt[(19, "not_given")]) == (3, 1, 5)
    assert (cnt[(20, "given")], cnt[(20, "not_given")]) == (4, 3)

    # ---- 八、冲突登记：每条都标 resolved 与 how_to_write
    for k, c in SOURCE_CONFLICTS.items():
        assert isinstance(c.get("resolved"), bool) and c.get("how_to_write") and c.get("what"), k
    assert SOURCE_CONFLICTS["C1_kaplan_vs_hoffmann_optimal_split"]["resolved"] is False


check()

if __name__ == "__main__":
    check()
    print("ok")
