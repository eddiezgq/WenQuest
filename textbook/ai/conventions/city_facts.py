"""第 30 章（智慧城市与公共服务）要印的公开数字与官方口径，一处定义、处处引用。

出处逐条记在
`docs/教材/人工智能/参考/第30章_智慧城市AI原始数字资料_2026-12.md`（建卡 2026-12-21）。

纪律与第 17—28 章同，本章从严：只收**论文正文、官方数据集说明/README、官方法规与政府统计**给出的原始值；
厂商材料、地方项目宣传、新闻报道一律不算。每条都要有口径（怎么采的、统计期、定义、单位）；
口径不全的，值可以留在这里但必须在 `NOT_PRINTED` 登记缺口；核不到的字段写 `None`，**绝不猜、绝不用“约”“据报道”填空**。

本章另有四条自己的纪律：
  1. **不收任何“某市上了智能信号灯，拥堵下降百分之多少”一类的自报效果**（本章最多的话术）。
     `check()` 会扫描本模块所有字典的**键**，凡带“下降/提升/改善/缓解/成效”或 reduc/improv/boost 之类字样的键直接报错；
     并扫描所有字典的**字符串值**，凡出现“拥堵/延误……下降/减少……百分之 X”句式的直接报错。
  2. **不收跨论文的预测误差比较**（A 论文的 MAE 对 B 论文的 MAE）：数据集、预测目标（速度 / 流量）、划分、基线定义各不相同。
     论文表里同一张表内的数只作“同一论文内”的原始值收，并带 `within_paper_only` 标记。
  3. **法规一律记 `checked_on` 与原文链接**，并注明此后可能已变（`may_have_changed_since=True`）。
  4. **两个来源打架又定不了的，照 `med_facts.TERMINOLOGY_CONFLICT` 的办法记成冲突、`resolved: False`，正文不印**。

本章最要紧的两条口径：
  * 公开交通数据集上的成绩建立在**插补过 / 清洗过的数据**上，而“官方原始观测”与“论文里用的那份”不是一回事
    （见 `IMPUTATION_BY_DATASET`）；
  * “历史平均”基线在不同论文里**定义不同**（见 `HA_DEFINITIONS`）——同叫 HA，不是同一个东西。
"""
from __future__ import annotations

import re
from datetime import date

CHECKED_ON = "2026-12-21"      # 本卡核对日（法规、官方页面的取回日）

# ====================================================== 一、公开交通数据集（30.1、30.6 节）
# ---- 1.1 DCRNN 论文（Li, Yu, Shahabi, Liu, ICLR 2018, arXiv:1707.01926v3）里的两个数据集
DCRNN_PAPER = {
    "title": "Diffusion Convolutional Recurrent Neural Network: Data-Driven Traffic Forecasting",
    "venue": "ICLR 2018",
    "arxiv": "1707.01926v3",                      # v3: 22 Feb 2018
    "ref": "arXiv:1707.01926v3，§4、附录 E.1、E.2；官方代码仓库 liyaguang/DCRNN（master 分支，2026-12-21 取回，未记提交号）",
    # 附录 E.1: “In both of those datasets, we aggregate traffic speed readings into 5 minutes windows, and apply
    #   Z-Score normalization. 70% of data is used for training, 20% are used for testing while the remaining
    #   10% for validation.”
    "target_variable": "traffic speed",           # 预测目标是**速度**（“predict the future traffic speeds”）
    "interval_minutes": 5,
    "split_text_ratio": (70, 10, 20),             # 训练 / 验证 / 测试 = 70 / 10 / 20（论文原文写的顺序是 70 / 20 / 10：训练、测试、验证）
    "metrics": ("MAE", "RMSE", "MAPE"),
    # §4.2: “Missing values are excluded in calculating these metrics.”——缺失值**不进**指标计算
    "missing_excluded_from_metrics": True,
    # 摘要里的“consistent improvement of 12% - 15% over state-of-the-art baselines”是论文自己的结论，**不收**（见 NOT_PRINTED）
}

METR_LA = {
    # §4: “METR-LA This traffic dataset contains traffic information collected from loop detectors in the highway
    #   of Los Angeles County (Jagadish et al., 2014). We select 207 sensors and collect 4 months of data ranging
    #   from Mar 1st 2012 to Jun 30th 2012 for the experiment.” 附录 E.1: “The total number of observed traffic
    #   data points is 6,519,002.”
    "sensors": 207,
    "period_text": "Mar 1st 2012 .. Jun 30th 2012",
    "period_start": (2012, 3, 1), "period_end": (2012, 6, 30),
    "months_text": 4,
    "observed_points": 6_519_002,                 # “observed”：论文称其为“观测到的数据点数”
    "interval_minutes": 5,
    "target_variable": "traffic speed",
    # 论文把来源写成 Jagadish et al. 2014（一篇泛谈大数据的文章），**没有**写成 PeMS——本章不替它改口说“出自 PeMS”
    "source_stated_in_paper": "loop detectors in the highway of Los Angeles County (Jagadish et al., 2014)",
    "source_is_pems_stated": None,
    "missing_rate_stated": None,                  # 论文没给缺失率，只给了观测到的点数；缺失率只能由本书折算（见下）
    "ref": "DCRNN_PAPER",
}

PEMS_BAY = {
    # §4: “PEMS-BAY This traffic dataset is collected by California Transportation Agencies (CalTrans) Performance
    #   Measurement System (PeMS). We select 325 sensors in the Bay Area and collect 6 months of data ranging from
    #   Jan 1st 2017 to May 31th 2017 for the experiment.” 附录 E.1: “The total number of observed traffic data
    #   points is 16,937,179.”
    "sensors": 325,
    "period_text": "Jan 1st 2017 .. May 31th 2017",      # **与“6 months”和点数对不上，见 PEMS_BAY_PERIOD_CONFLICT**
    "months_text": 6,
    "observed_points": 16_937_179,
    "interval_minutes": 5,
    "target_variable": "traffic speed",
    "source_stated_in_paper": "California Transportation Agencies (CalTrans) Performance Measurement System (PeMS)",
    "missing_rate_stated": None,
    "ref": "DCRNN_PAPER",
}


def _grid_points(sensors: int, start: tuple, end: tuple, per_day: int = 288) -> int:
    """按“论文写的起止日期、每天 288 个 5 分钟窗口、每个传感器每窗口一个点”折算的满格点数（**本书折算，不是论文数**）。"""
    days = (date(*end) - date(*start)).days + 1
    return sensors * days * per_day


# 本书折算（不是论文数）：论文写的起止日期若按字面算，满格点数是多少
METR_LA_DERIVED = {
    "grid_points_if_full_text_period": _grid_points(207, (2012, 3, 1), (2012, 6, 30)),   # 207 × 122 天 × 288
    "observed_fraction_if_full_text_period": 6_519_002 / _grid_points(207, (2012, 3, 1), (2012, 6, 30)),
    "note": "按论文写的起止日期折算，约 89.6% 的格子有观测——但论文没写实际是否覆盖到 6 月 30 日，故这个比例只是折算，不是论文给的缺失率",
    "is_paper_stated_missing_rate": False,
}

# 同一论文内部口径冲突：日期、月数、点数三者对不上——**记成冲突、不印**（照 med_facts.TERMINOLOGY_CONFLICT）
PEMS_BAY_PERIOD_CONFLICT = {
    "url": "arxiv.org/abs/1707.01926v3（§4 与附录 E.1）",
    "checked_on": "2026-12-21",
    "reading_a": "日期：Jan 1st 2017 到 May 31th 2017（共 151 天）",
    "reading_b": "“collect 6 months of data”；且 16,937,179 个观测点比 325 × 151 × 288 = 14,133,600 个满格点还多",
    "grid_points_by_dates": _grid_points(325, (2017, 1, 1), (2017, 5, 31)),     # 14,133,600
    "grid_points_if_jan_to_jun": _grid_points(325, (2017, 1, 1), (2017, 6, 30)),   # 16,941,600（若实际到 6 月 30 日）
    "observed_exceeds_grid_by_dates": 16_937_179 > _grid_points(325, (2017, 1, 1), (2017, 5, 31)),
    "resolved": False,                              # **未解决**：论文没有更正；按点数看更像到 6 月底，但这是本书推断，不是论文说的
    "what_to_do": "正文不印 PEMS-BAY 的结束日期，也不印它的缺失率；只印“325 个传感器、5 分钟、2017 年上半年的一段”并注明论文自相矛盾",
}

# 官方代码里的划分：**按时间先后切**，不是随机（论文正文只写了 70/20/10 比例，没写“按时间”）
DCRNN_SPLIT_CODE = {
    "source": "liyaguang/DCRNN 仓库 scripts/generate_training_data.py（master 分支）",
    "train": "first 70% of samples", "val": "next 10%", "test": "last 20%",     # x[:num_train]；x[num_train:num_train+num_val]；x[-num_test:]
    "is_chronological": True,                       # 切片是顺序切片，没有 shuffle
    "paper_text_says_chronological": None,          # 论文正文没写“按时间”——这一层只来自代码
    "input_steps": 12, "output_steps": 12,          # x_offsets = -11..0，y_offsets = 1..12：用过去 12 步（1 小时）预测未来 12 步
    "ref": "官方代码 generate_training_data.py",
}

# ---- 1.2 PEMS03/04/07/08（STSGCN 的 Table 1；04、08 同时见 ASTGCN）
STSGCN_PAPER = {
    "title": "Spatial-Temporal Synchronous Graph Convolutional Networks: A New Framework for Spatial-Temporal Network Data Forecasting",
    "venue": "AAAI-20",
    "ref": "AAAI-20 论文 Table 1、Experiments/Datasets、Experiment Settings（ojs.aaai.org/index.php/AAAI/article/view/5438）",
    # “We construct four different datasets from 4 districts respectively, namely PEMS03, PEMS04, PEMS07 and PEMS08.”
    "split_text": "6 : 2 : 2（train : validation : test）",   # “We split all datasets with ratio 6 : 2 : 2 into training sets, validation sets and test sets.”
    "split_ratio": (6, 2, 2),
    "target_variable": "traffic flow",              # “The flow data is aggregated to 5 minutes”——预测的是**流量**，不是速度
    "interval_minutes": 5,
    "history_steps": 12, "horizon_steps": 12,
    "graph_rule": "two monitors on the same road are connected",   # “If the two monitors are on the same road, the two points are considered to be connected in the spatial network.”
    "missing_handling_stated": None,                # STSGCN 正文没写缺失值怎么处理——未核到
    "has_ha_baseline": False,                       # STSGCN 的基线里没有 HA
}

ASTGCN_PAPER = {
    "title": "Attention Based Spatial-Temporal Graph Convolutional Networks for Traffic Flow Forecasting",
    "venue": "AAAI-19",
    "ref": "AAAI-19 论文 Experiments/Datasets、Preprocessing、Baselines（ojs.aaai.org/index.php/AAAI/article/view/3881）",
    # “collected by the Caltrans Performance Measurement System (PeMS) (Chen et al. 2001) in real time every 30 seconds.
    #   The traffic data are aggregated into every 5-minute interval from the raw data.”
    "raw_interval_seconds": 30, "interval_minutes": 5,
    "pems_detectors_total_text": "more than 39,000",       # “The system has more than 39,000 detectors”
    "measurements": ("total flow", "average speed", "average occupancy"),
    # “We remove some redundant detectors to ensure the distance between any adjacent detectors is longer than
    #   3.5 miles.”（PeMSD4：3848 → 307；PeMSD8：1979 → 170）
    "detector_filter_min_gap_miles": 3.5,
    # “The traffic data are aggregated every 5 minutes, so each detector contains 288 data points per day.
    #   The missing values are filled by the linear interpolation.”
    "missing_filled_by": "linear interpolation",
    "points_per_detector_per_day": 288,
}

PEMS_0348 = {
    "pems03": {"sensors": 358, "period_text": "9/1/2018 - 11/30/2018", "period_start": (2018, 9, 1), "period_end": (2018, 11, 30),
               "first_source": "STSGCN Table 1", "district_in_text": None,
               "missing_handling_stated": None, "imputed_by_authors": None},
    "pems04": {"sensors": 307, "period_text": "1/1/2018 - 2/28/2018", "period_start": (2018, 1, 1), "period_end": (2018, 2, 28),
               "sensors_before_filter": 3848, "roads_before_filter": 29,       # ASTGCN: “containing 3848 detectors on 29 roads”
               "region_text": "San Francisco Bay Area",                        # ASTGCN
               "first_source": "ASTGCN（AAAI-19）；STSGCN Table 1 一致",
               "split_in_astgcn": "first 50 days train, remaining days test",   # ASTGCN: “We choose data on the first 50 days as the training set, and the remains as the test set.”
               "missing_handling_stated": "linear interpolation (ASTGCN)", "imputed_by_authors": True},
    "pems07": {"sensors": 883, "period_text": "5/1/2017 - 8/31/2017", "period_start": (2017, 5, 1), "period_end": (2017, 8, 31),
               "first_source": "STSGCN Table 1", "district_in_text": None,
               "missing_handling_stated": None, "imputed_by_authors": None},
    "pems08": {"sensors": 170, "period_text": "7/1/2016 - 8/31/2016", "period_start": (2016, 7, 1), "period_end": (2016, 8, 31),
               "sensors_before_filter": 1979, "roads_before_filter": 8,        # ASTGCN: “contains 1979 detectors on 8 roads”
               "region_text": "San Bernardino",                                  # ASTGCN
               "first_source": "ASTGCN（AAAI-19）；STSGCN Table 1 一致",
               "split_in_astgcn": "first 50 days train, last 12 days test",     # ASTGCN: “the first 50 days ... the last 12 days are the test set”
               "missing_handling_stated": "linear interpolation (ASTGCN)", "imputed_by_authors": True},
    # **同一数据集在不同论文里的划分不同**：ASTGCN 按前 50 天 / 后若干天切，STSGCN 按 6:2:2 切——两篇的成绩不可比
    "split_differs_between_papers": True,
    # 预测目标不同：DCRNN 系（METR-LA、PEMS-BAY）预测**速度**；STSGCN 系（PEMS03/04/07/08）预测**流量**
    "target_differs_from_dcrnn_datasets": True,
    # 论文没给：各数据集总时间步数、缺失率、原始数据文件的发布地址与许可
    "total_steps_stated": None,
    "missing_rate_stated": None,
}

# ---- 1.3 STGCN 的 PeMSD7(M/L)（Yu, Yin, Zhu, IJCAI 2018, arXiv:1709.04875）
STGCN_PEMSD7 = {
    "ref": "arXiv:1709.04875，§4.1、§4.2",
    # “PeMSD7 was collected from Caltrans Performance Measurement System (PeMS) in real-time by over 39,000 sensor
    #   stations ... The dataset is also aggregated into 5-minute interval from 30-second data samples. We randomly
    #   select a medium and a large scale among the District 7 of California containing 228 and 1,026 stations,
    #   labeled as PeMSD7(M) and PeMSD7(L), respectively ... The time range of PeMSD7 dataset is in the weekdays of
    #   May and June of 2012.”
    "stations_m": 228, "stations_l": 1026,
    "district": 7,
    "period_text": "weekdays of May and June of 2012",
    "weekdays_only": True,                         # “only workday traffic data are adopted”
    "interval_minutes": 5, "raw_interval_seconds": 30,
    # §4.2: “The linear interpolation method is used to fill missing values after data cleaning.”
    "missing_filled_by": "linear interpolation after data cleaning",
    "data_cleaning_rule_stated": None,             # “data cleaning” 具体怎么清洗论文没写
    "has_ha_baseline": True, "ha_definition_stated": None,   # 基线表里有 HA，但正文没定义它
    "target_variable": "traffic speed (BJER4 写 “historical speed records”；图轴标 Speed (km/h))",
}

# ---- 1.4 Caltrans PeMS 官方对数据的说明
CALTRANS_PEMS = {
    "ref": ("pems.dot.ca.gov（PeMS traffic data downloads 页，2026-12-21 取回）；"
            "dot.ca.gov/programs/traffic-operations/mpr/pems-source（PeMS Data Source 页，2026-12-21 取回）；"
            "Bickel, Chen, Kwon, Rice, van Zwet, Varaiya, “Measuring Traffic”, Statistical Science 22(4), 2007"),
    "checked_on": "2026-12-21",
    # dot.ca.gov: “Data is collected in real-time from nearly 40,000 individual detectors spanning the freeway system
    #   across all major metropolitan areas of California.”
    "detectors_text": "nearly 40,000 individual detectors",
    # Bickel 等 2007: “Ninety percent of point sensors are inductive loops buried in the pavement; the others are
    #   overhead video cameras or side-fired radar detectors.”
    "inductive_loop_share_text": "ninety percent of point sensors",
    "other_detector_types": ("overhead video cameras", "side-fired radar detectors"),
    # Bickel 等 2007: “A detector reports every 30 seconds the number of passing vehicles, and the percentage of time
    #   that it was covered by a vehicle.”（flow = 车辆数；occupancy = 被占用的时间百分比）
    "raw_interval_seconds": 30,
    "raw_fields": ("flow", "occupancy"),
    "single_loop_measures_speed_directly": False,   # Bickel: “A single inductance loop does not directly measure velocity.”
    # pems.dot.ca.gov: “These are 5-minute aggregate data, not 30-second raw observations.”
    "aggregate_interval_minutes": 5,
    # 同页字段表：“% Observed — Percentage of individual lane points at this location that were observed rather than
    #   imputed.”；“Lane N Observed — Indicates whether the data were observed or imputed. 1 = observed; 0 = imputed”
    "has_observed_vs_imputed_flag": True,
    "imputed_values_exist_in_official_5min_files": True,
    # 同页：“The basic five-minute rollup normalizes flow by the number of good samples received from the controller.”
    "flow_normalized_by_good_samples": True,
    # 官方页面本身标着“pending confirmation”（占用率单位 % 还是小数待确认），且没有给任何缺失率数值、没有给插补算法
    "page_has_pending_confirmation_note": True,
    "official_missing_rate": None,                  # 官方页面没给缺失率数值
    "official_imputation_algorithm_current": None,  # 现行插补算法官方页面没写——未核到
    "pems_requires_account": True,                  # dot.ca.gov: “To use PeMS, you must apply for an account.”
    # 官方页面：PeMS 14 对 PeMS 12 改了速度算法并**重新处理了历史数据**，还把“conventional highways”从汇总里去掉
    "pems14_reprocessed_history": True,
    "pems14_removed_conventional_highways": True,
    "version_of_benchmark_datasets": None,          # 公开基准数据集取自 PeMS 哪个版本——各论文没写，未核到
}

# 插补是怎么做的：只核到 PeMS 开发团队 2004/2007 年论文里的描述——**是当年的算法，不能当作现行算法**
PEMS_IMPUTATION_BERKELEY = {
    "ref": "Bickel et al., “Measuring Traffic”, Statistical Science 22(4):581–597, 2007, §2、§4（预印本：Berkeley Statistics Tech Report 664, 2004）",
    # §2: “Missing values occur when there is communication error or hardware breakdown.”
    "missing_causes": ("communication error", "hardware breakdown"),
    # §2: “The goal of detection and imputation is to produce a complete grid of clean data in real time.”
    "goal": "produce a complete grid of clean data in real time",
    # §4: “Holes in the data due to missing or bad observations must be filled with imputed values.”
    "bad_values_are_also_imputed": True,            # 不只是缺失，**被判为坏的值也被替换**
    # §4: “in practice we use the neighborhood defined by the set of loops at the same location.”
    "neighborhood": "loops at the same location",
    # §4: 估计量 q̂_i(t) = average(q̂_ij(t) : j in N(i), Δ̂_j = 0)，q̂_ij 是 q_i 对 q_j 的回归，只对“好”邻居平均
    "method": "regression on neighboring good detectors, averaged",
    "describes_current_algorithm": None,            # 论文是 2004/2007 年的，现行 PeMS 是否沿用——未核到
    "imputed_share_stated": None,                   # 论文没给被插补的比例
}

# **本章的关键表**：各数据集“给你的是原始观测还是插补过的”
#   True = 论文明说做过插补；None = 论文没说（**不等于“没插补”**）；False 没有出现：没有任何一份资料明说“未插补”
IMPUTATION_BY_DATASET = {
    "caltrans_pems_official_5min": {"imputed_values_present": True, "flagged_per_lane": True,
                                    "who_imputed": "PeMS itself", "ref": "pems.dot.ca.gov 字段表"},
    "metr_la": {"imputed_by_authors": None, "missing_excluded_in_metrics": True, "ref": "DCRNN §4.2"},
    "pems_bay": {"imputed_by_authors": None, "missing_excluded_in_metrics": True, "ref": "DCRNN §4.2"},
    "pems04": {"imputed_by_authors": True, "method": "linear interpolation", "ref": "ASTGCN Preprocessing"},
    "pems08": {"imputed_by_authors": True, "method": "linear interpolation", "ref": "ASTGCN Preprocessing"},
    "pems03": {"imputed_by_authors": None, "ref": "STSGCN（未写）"},
    "pems07": {"imputed_by_authors": None, "ref": "STSGCN（未写）"},
    "pemsd7_m_l": {"imputed_by_authors": True, "method": "linear interpolation after data cleaning", "ref": "STGCN §4.2"},
    # 公开发布的 .h5/.npz 文件里**是否保留了“观测/插补”标记**：各论文与官方 README 都没写——未核到
    "public_files_keep_observed_flag": None,
    # 含义（本书推论，不是原文）：官方 5 分钟文件里有插补标记，而基准数据集论文里没有——
    #   基准成绩建立在“官方插补 + 作者再插补/清洗”之后的数据上，成绩好不好看不出有多少来自填出来的值
    "inference_benchmark_scores_rest_on_filled_data": True,
}

# ====================================================== 二、预测基线“历史平均（HA）”的定义（30.1、30.6 节）
HA_DEFINITIONS = {
    "dcrnn": {
        # DCRNN 附录 E: “HA Historical Average, which models the traffic flow as a seasonal process, and uses weighted
        #   average of previous seasons as the prediction. The period used is 1 week, and the prediction is based on
        #   aggregated data from previous weeks. For example, the prediction for this Wednesday is the averaged traffic
        #   speeds from last four Wednesdays. As the historical average method does not depend on short-term data, its
        #   performance is invariant to the small increases in the forecasting horizon”
        "season": "1 week",
        "n_previous_seasons_in_example": 4,
        "weighted": True,                           # “weighted average of previous seasons”（权重怎么定，原文没写）
        "weights_stated": None,
        "same_time_of_day_stated": None,            # 例子只写“last four Wednesdays”，没明说同一时刻——**本书理解为同一时刻，但原文没写**
        "uses_recent_observations": False,          # “does not depend on short-term data”
        "horizon_invariant": True,                  # 论文表里 HA 在 15/30/60 分钟三个步长上的数相同
        "ref": "arXiv:1707.01926v3 附录 E（基线说明）",
    },
    "astgcn": {
        # ASTGCN Baselines: “HA: Historical Average method. Here, we use the average value of the last 12 time slices
        #   to predict the next value.”
        "text": "average value of the last 12 time slices to predict the next value",
        "window_slices": 12,
        "window_minutes_derived": 12 * 5,           # 本书折算：12 个 5 分钟窗口 = 60 分钟（ASTGCN 写了 5 分钟聚合）
        "season": None,                             # **没有“上周同一时刻”的季节性**
        "uses_recent_observations": True,           # 用的是**最近** 12 个窗口——这是“近期平均”，不是“历史同期平均”
        "ref": "AAAI-19 ASTGCN，Baselines",
    },
    "stgcn": {
        # STGCN 基线表与正文列出 “Historical Average (HA)”，**没有给任何定义**
        "text": None,
        "ref": "arXiv:1709.04875，§4.2 Baselines",
    },
    # **同叫 HA，定义至少有两种**：一种是“前几周同一天”（DCRNN），一种是“最近一小时的平均”（ASTGCN）；还有一篇没定义（STGCN）
    "definitions_differ": True,
    "sufficient_to_compare_across_papers": False,
}

# 同一张表内的原始值（**只在 DCRNN 论文自己的 Table 1 内部有意义**，不得与别的论文的 MAE 比）
DCRNN_TABLE1_MAE = {
    "within_paper_only": True,
    "unit_note": "速度的平均绝对误差；单位论文没写（本书不替它补单位）",
    "metr_la": {                                   # 论文 Table 1，METR-LA；HA 行三个步长的值相同
        "ha": {15: 4.16, 30: 4.16, 60: 4.16},
        "dcrnn": {15: 2.77, 30: 3.15, 60: 3.60},
    },
    "pems_bay": {
        "ha": {15: 2.88, 30: 2.88, 60: 2.88},
        "dcrnn": {15: 1.38, 30: 1.74, 60: 2.07},
    },
    "ha_is_constant_across_horizons": True,         # 与附录“invariant to the small increases in the forecasting horizon”一致
    # 论文 Table 1 与 Table 2 对 DCRNN 在 METR-LA 上 1 小时 RMSE 的记录差 0.01（7.59 对 7.60）——小口径不一致，不用 RMSE
    "table1_table2_rmse_1h_mismatch": (7.59, 7.60),
}

# ====================================================== 三、交通工程的标准定义（30.3 节）
HCM_LOS_SIGNALIZED = {
    # FHWA《Traffic Signal Timing Manual》(FHWA-HOP-08-024, 2008) Table 3-3 “Motor vehicle LOS thresholds at signalized
    #   intersections”，表下注 “Source: (2)”，第 3 章参考文献 (2) = Transportation Research Board, Highway Capacity Manual 2000.
    # 正文: “The HCM defines Level of Service for signalized intersections in terms of control delay using delay thresholds
    #   given in Table 3-3.”
    "unit": "seconds per vehicle (control delay per vehicle)",
    "thresholds": {            # 表上原样：A “≤ 10”，B “> 10-20”，C “> 20-35”，D “> 35-55”，E “> 55-80”，F “> 80”
        "A": (None, 10), "B": (10, 20), "C": (20, 35), "D": (35, 55), "E": (55, 80), "F": (80, None),
    },
    "a_text": "≤ 10", "b_text": "> 10-20", "c_text": "> 20-35", "d_text": "> 35-55", "e_text": "> 55-80", "f_text": "> 80",
    # 控制延误的定义（同书）: “Control delay is the portion of delay that is attributable to the control device (the signal,
    #   its assignment of right-of-way, and the timing used to transition right-of-way in a safe manner) plus the time
    #   decelerating to a queue, waiting in queue, and accelerating from a queue.”
    "delay_measure": "control delay (signal-attributable delay + decel to queue + waiting in queue + accel from queue)",
    "intersection_delay_is_volume_weighted_average": True,   # “intersection control delay consists of an average across all movements, weighted by volume”
    "source_manual_edition": "Highway Capacity Manual 2000（经 FHWA 2008 年手册转引）",
    "hcm_original_text_read": None,                 # HCM 原书（付费）本次没读；HCM 后续版（2010/2016/2022）的分界值是否一致——未核到
    "ref": "FHWA-HOP-08-024（2008）第 3 章 Table 3-3；ops.fhwa.dot.gov/publications/fhwahop08024；本次读的是 libraryarchives.metro.net 上的全书 PDF 副本",
    "checked_on": "2026-12-21",
    "may_have_changed_since": True,
}

WEBSTER_CYCLE = {
    # 同手册第 6 章式 (6-1)：“Webster used computer simulation and field observation to develop a cycle-optimization
    #   equation intended to minimize delays when arrivals are random. The formula is as follows:
    #   C = (1.5 L + 5) / (1.0 − Y)   where: C = optimum cycle length, (s)；Y = critical lane volume divided by the
    #   saturation flow, summed over the phases；L = lost time per cycle, (s).”
    "formula": "C = (1.5*L + 5) / (1.0 - Y)",
    "coef_L": 1.5, "const_s": 5.0,
    "C_unit": "s", "L_unit": "s (lost time per cycle)",
    "Y_definition": "critical lane volume divided by the saturation flow, summed over the phases",
    "valid_only_if": "Y < 1",                       # 本书推论：分母为 1.0 − Y，Y ≥ 1 时公式无意义（手册没有单独写这句）
    "intent": "cycle length intended to minimize delays when arrivals are random",
    # 手册同节: “Most of the analytical tools developed for cycle length selection focus on undersaturated flow”
    "focus_on_undersaturated_flow": True,
    # 原始出处：手册第 6 章脚注 14: “Webster, F.V., “Traffic Signal Settings,” Road Research Technical Paper No. 30, HMSO, London (1958)”
    "original_ref": "Webster, F. V., “Traffic Signal Settings”, Road Research Technical Paper No. 30, HMSO, London, 1958",
    "original_read": None,                          # 1958 年原件本次没读，公式形式取自 FHWA 手册转述
    "ref": "FHWA-HOP-08-024（2008）第 6 章式 (6-1) 与参考文献 14",
    "checked_on": "2026-12-21",
}

SATURATION_FLOW = {
    # 手册第 3 章 §3.3.2: “Saturation flow rate is simply the headway in seconds between vehicles moving from a queued
    #   condition, divided into 3600 seconds per hour. For example, vehicles departing from a queue with an average
    #   headway of 2.2 seconds have a saturation flow rate of 3600 / 2.2 = 1636 vehicles per hour per lane.”
    "definition": "3600 / (headway in seconds between vehicles moving from a queued condition)",
    "example_headway_s": 2.2, "example_rate_veh_per_hour_per_lane": 1636,
    # “saturation flow rates vary by movement, time, and location and commonly range from 1,500 to 2,000 passenger cars
    #   per hour per lane (2).”
    "common_range_pc_per_hour_per_lane": (1500, 2000),
    # “It should be noted that this is significantly different than the ideal saturation flow rate, which is typically
    #   assumed to be 1,900 passenger cars per hour per lane.”
    "ideal_pc_per_hour_per_lane": 1900,
    "ideal_is_typically_assumed": True,             # 原文是 “typically assumed”，不是“规定”
    "ideal_conditions_spelled_out": None,           # “理想条件”具体指什么（车道宽、坡度、无重车等）——该手册这一节没列，未核到
    "ref": "FHWA-HOP-08-024（2008）§3.3.2；引 HCM 2000",
    "checked_on": "2026-12-21",
}

# ====================================================== 四、轨迹数据的可识别性（30.5 节，本章最有力的一算）
UNIQUE_IN_THE_CROWD = {
    "paper": "de Montjoye, Hidalgo, Verleysen, Blondel, “Unique in the Crowd: The privacy bounds of human mobility”, Scientific Reports 3:1376, 25 March 2013",
    "ref": "nature.com/articles/srep01376（摘要、Results、Methods、Fig. 2 与 Fig. 4 图注；2026-12-21 取回）",
    "checked_on": "2026-12-21",
    # 摘要: “We study fifteen months of human mobility data for one and a half million individuals ... in a dataset where the
    #   location of an individual is specified hourly and with a spatial resolution equal to that given by the carrier's
    #   antennas, four spatio-temporal points are enough to uniquely identify 95% of the individuals.”
    "users_text": "~1.5 M users",
    "months": 15,
    "collection_period": "April 2006 to June 2007",        # Methods: “The data collection took place from April 2006 to June 2007 in a western country.”
    "data_kind": "mobile phone operator records (calls and text messages), each interaction records the connecting antenna",
    # **分辨率（必须一起收）**
    "temporal_resolution_hours": 1,                        # Methods: “The dataset's intrinsic temporal resolution is one hour”
    "spatial_resolution": "location of the connecting antenna (Voronoi cell of ~6500 antennas)",
    "antennas_text": "nearly 6500",
    "antenna_area_km2_range": (0.15, 15),                  # “covering areas ranging from 0.15 km2 in cities to 15 km2 in rural areas”
    "inhabitants_per_antenna_text": "~2000 on average",
    "interactions_per_user_per_month": 114,                # “On average, 114 interactions per user per month”
    # **点是怎么取的**：Methods: “The p points composing Ip are taken at random among all the interactions the user had with the service.”
    "points_chosen": "at random among the user's own interactions",
    "points_known_to_attacker_are_exact": True,            # 假设外部信息精确到同一分辨率
    "estimate_sample_size": 2500,                          # “estimated as the percentage of 2500 random traces that are unique given p points”
    # 结果（Fig. 2B 图注与正文）：
    #   “knowing as few as four spatio-temporal points taken at random (Ip = 4) is enough to uniquely characterize 95% of the
    #   traces amongst 1.5 M users.” ; “Four randomly chosen points are enough to uniquely characterize 95% of the users
    #   (ε > .95), whereas two randomly chosen points still uniquely characterize more than 50% of the users (ε > .5).”
    "unique_share_p4_lower_bound": 0.95,
    "unique_share_p2_lower_bound": 0.50,
    # Fig. 2C / Methods: 最难识别的一批（1000 个重度用户，每月 ≥ 75 次）里，“At most eleven points are enough to uniquely
    #   characterize all considered traces.”
    "max_points_for_all_heavy_users": 11,
    "heavy_user_threshold_per_month": 75,
    # 粗化分辨率后（p = 4）：“we find that ε > .5 when using a resolution of h = 5 hours and v = 5 antennas”；
    #   “given four points, ε > .6 in a dataset with a temporal resolution of h = 15 hours or a spatial resolution of v = 15 antennas”
    "coarsened_p4_h5_v5_lower_bound": 0.5,
    "coarsened_p4_h15_only_lower_bound": 0.6,
    "coarsened_p4_v15_only_lower_bound": 0.6,
    # 公式：“ε = α − (νh)^β”（ν 为空间聚合的天线数，h 为时间窗小时数）；“β = 0.157 − 0.007p”；
    #   “given four points, a two-fold decrease in spatial or temporal resolution makes it 9.3% less likely to identify an
    #   individual, while given ten points, the same two-fold decrease results in a reduction of only 6.2%”
    "beta_formula": "beta = 0.157 - 0.007 * p",
    "beta_intercept": 0.157, "beta_slope_per_point": -0.007,
    "halving_resolution_cost_p4_pct": 9.3, "halving_resolution_cost_p10_pct": 6.2,
    "alpha_value_stated_in_main_text": None,                # α 的取值在补充材料 Table S1，正文没给——本次未取补充材料
    # 作者自己的限定（Discussion）: “This study is likely to underestimate ε and therefore the ease of re-identification, as
    #   the spatio-temporal points are drawn at random from users' mobility traces.”
    "authors_say_likely_underestimates": True,
    # 外推限制：这是**一个国家、一家运营商、2006—2007 年**的数据；论文自己论证“应当可推广”，但没在别的数据上测
    "single_country_single_operator": True,
    "country_named": None,                                  # 论文只写 “a western country”，没写国名
    "ref_conflict": "UNIQUE_IN_THE_CROWD_CONFLICT",
}

# 同一篇论文里**正文与图注**对 h=7 小时、v=7 天线这一格的写法不一致：**记成冲突、不印**
UNIQUE_IN_THE_CROWD_CONFLICT = {
    "url": "nature.com/articles/srep01376（Results “Scaling properties” 正文与 Figure 4 图注）",
    "checked_on": "2026-12-21",
    "reading_a": "正文：“ε > .4 in a dataset with a temporal resolution of h = 7 hours and a spatial resolution of v = 7 antennas”",
    "reading_b": "图注：“less than 40% of the traces are uniquely characterized in a dataset with a temporal resolution of h = 7 hours and with clusters of v = 7 antennas”",
    "resolved": False,                                      # 一个说“大于 0.4”，一个说“小于 40%”——**未解决**
    "what_to_do": "正文不印 h=7 且 v=7 这一格的数；要用就让程序自己在合成轨迹上算",
}

CREDIT_CARD_UNICITY = {
    "paper": "de Montjoye, Radaelli, Singh, Pentland, “Unique in the shopping mall: On the reidentifiability of credit card metadata”, Science 347(6221):536–539, 30 January 2015",
    "doi": "10.1126/science.1256297",
    # 摘要核对来源：Europe PMC（DOI 检索）；正文数字取自 Zenodo 上的该文 fulltext.pdf 副本（**不是出版社页面**，付印前须回出版社版核）
    "ref": "Europe PMC 摘要；Zenodo 记录 10937279 的 fulltext.pdf（2026-12-21 取回）",
    "checked_on": "2026-12-21",
    "users_text": "1.1 million", "months": 3, "shops": 10_000,
    "country_text": "an OECD country",                      # “in an Organisation for Economic Co-operation and Development country”
    "country_named": None,
    # 正文: “Each transaction was time-stamped with a resolution of 1 day and associated with one shop.”
    "temporal_resolution_days": 1,
    "spatial_resolution": "one shop per transaction",
    "simply_anonymized": True,                              # “did not contain any names, account numbers, or obvious identifiers”
    "unique_share_p4": 0.90,                                # “four spatiotemporal points are enough to uniquely reidentify 90% of individuals”
    "price_adds_unicity_pct": 22,                           # “knowing the price of a transaction increases the risk of reidentification by 22%, on average”
    # 粗化后：“with a spatial resolution of v = 350 shops, h = 15 days, and approximate price a = 0.50 ... less than a 15% chance of
    #   reidentifying an individual knowing four points (e4 < 0.15). However, if we know 10 points, we now have more than an 80% chance”
    "coarsened_h15_v350_price_p4_upper_bound": 0.15,
    "coarsened_h15_v350_price_p10_lower_bound": 0.80,
    "women_odds_ratio_vs_men_text": 1.214,                  # GLM：“the odds of women being reidentified are 1.214 times greater than for men”
}

K_ANONYMITY = {
    "paper": "Sweeney, “k-anonymity: a model for protecting privacy”, International Journal on Uncertainty, Fuzziness and Knowledge-based Systems 10(5):557–570, 2002",
    "ref": "作者实验室站点的论文 PDF（dataprivacylab.org/dataprivacy/projects/kanonymity/kanonymity.pdf，2026-12-21 取回）",
    "checked_on": "2026-12-21",
    # 摘要: “A release provides k-anonymity protection if the information for each person contained in the release cannot be
    #   distinguished from at least k-1 individuals whose information also appears in the release.”
    "abstract_definition": ("A release provides k-anonymity protection if the information for each person contained in the release "
                           "cannot be distinguished from at least k-1 individuals whose information also appears in the release."),
    # Definition 3: “Let RT(A1,...,An) be a table and QIRT be the quasi-identifier associated with it. RT is said to satisfy
    #   k-anonymity if and only if each sequence of values in RT[QIRT] appears with at least k occurrences in RT[QIRT].”
    "definition_3": ("Let RT(A1,...,An) be a table and QIRT be the quasi-identifier associated with it. RT is said to satisfy "
                     "k-anonymity if and only if each sequence of values in RT[QIRT] appears with at least k occurrences in RT[QIRT]."),
    "defined_on": "a table with a quasi-identifier chosen by the data holder",
    # “Assumption (quasi-identifier). The data holder can identify attributes in his private data that may also appear in external
    #   information and therefore, can accurately identify quasi-identifiers.”——k-匿名**以数据持有者能准确列出准标识符为前提**
    "assumes_holder_can_name_quasi_identifier": True,
    # Sweeney 2002 引用自己 2000 年的研究: “87% (216 million of 248 million) of the population in the United States had reported
    #   characteristics that likely made them unique based only on {5-digit ZIP2, gender, date of birth}”（ZIP2 的 2 是原文脚注号）
    "us_population_unique_by_zip_gender_dob_text": "87% (216 million of 248 million)",
    "us_87pct_is_cited_not_remeasured": True,       # 2002 年这篇是转引（引文 [1]），不是该文自己测的；别的研究给过不同数——未核
    "original_study_read": None,
    # 论文没有讨论轨迹数据（定义针对“表 + 准标识符”）——“k-匿名在轨迹上几乎不成立”是本书用程序算出来的，不是 Sweeney 的结论
    "paper_discusses_trajectories": False,
}

# ====================================================== 五、隐私与公共安全的法规原文（30.4、30.5 节）
# 每条都有：law / article / text（逐字）/ in_force_from / checked_on / url / may_have_changed_since
_PIPL_URL = "cac.gov.cn/2021-08/20/c_1631050028355286.htm（页面注“来源：中国人大网”）；对照 stats.gov.cn/gk/tjfg/xgfxfg/202503/t20250310_1958923.html（来源：国家法律法规数据库）"
_PIPL = {"law": "中华人民共和国个人信息保护法", "adopted": "2021-08-20（第十三届全国人民代表大会常务委员会第三十次会议通过）",
         "in_force_from": "2021-11-01", "checked_on": "2026-12-21", "url": _PIPL_URL, "may_have_changed_since": True}
_FRT_URL = "cac.gov.cn/2025-03/21/c_1744174262156096.htm；对照 news.cn/politics/20250321/ea3d56716acd40c585bee9052a5c6a7b/c.html"
_FRT = {"law": "人脸识别技术应用安全管理办法（国家互联网信息办公室、中华人民共和国公安部令第 19 号）",
        "adopted": "2025-03-13 公布（2024-09-30 国家互联网信息办公室 2024 年第 23 次室务会会议审议通过，并经公安部同意）",
        "in_force_from": "2025-06-01", "checked_on": "2026-12-21", "url": _FRT_URL, "may_have_changed_since": True}
_GDPR_URL = ("legislation.gov.uk/eur/2016/679/article/9/adopted?view=plain 与 .../article/4/adopted?view=plain（英国国家档案馆发布的"
             "“as adopted”原始文本）；对照 gdpr-info.eu/art-9-gdpr/；**EUR-Lex 本次取不到（返回空页）**")
_GDPR = {"law": "Regulation (EU) 2016/679 (General Data Protection Regulation)", "adopted": "2016-04-27",
         "in_force_from": None, "checked_on": "2026-12-21",   # 适用日本次没从取回的条文页核到（见 NOT_PRINTED.gdpr_application_date）；不凭记忆填
         "url": _GDPR_URL, "may_have_changed_since": True}

LAW_RECORDS = {
    "pipl_art_26": {**_PIPL, "article": "第二十六条",
                    "text": ("在公共场所安装图像采集、个人身份识别设备，应当为维护公共安全所必需，遵守国家有关规定，并设置显著的提示标识。"
                             "所收集的个人图像、身份识别信息只能用于维护公共安全的目的，不得用于其他目的；取得个人单独同意的除外。")},
    "pipl_art_28": {**_PIPL, "article": "第二十八条",
                    "text": ("敏感个人信息是一旦泄露或者非法使用，容易导致自然人的人格尊严受到侵害或者人身、财产安全受到危害的个人信息，"
                             "包括生物识别、宗教信仰、特定身份、医疗健康、金融账户、行踪轨迹等信息，以及不满十四周岁未成年人的个人信息。"
                             "只有在具有特定的目的和充分的必要性，并采取严格保护措施的情形下，个人信息处理者方可处理敏感个人信息。")},
    "pipl_art_29": {**_PIPL, "article": "第二十九条",
                    "text": "处理敏感个人信息应当取得个人的单独同意；法律、行政法规规定处理敏感个人信息应当取得书面同意的，从其规定。"},
    "pipl_art_30": {**_PIPL, "article": "第三十条",
                    "text": ("个人信息处理者处理敏感个人信息的，除本法第十七条第一款规定的事项外，还应当向个人告知处理敏感个人信息的必要性以及对个人权益的影响；"
                             "依照本法规定可以不向个人告知的除外。")},
    "pipl_art_13": {**_PIPL, "article": "第十三条",
                    "text": ("符合下列情形之一的，个人信息处理者方可处理个人信息：（一）取得个人的同意；"
                             "（二）为订立、履行个人作为一方当事人的合同所必需，或者按照依法制定的劳动规章制度和依法签订的集体合同实施人力资源管理所必需；"
                             "（三）为履行法定职责或者法定义务所必需；（四）为应对突发公共卫生事件，或者紧急情况下为保护自然人的生命健康和财产安全所必需；"
                             "（五）为公共利益实施新闻报道、舆论监督等行为，在合理的范围内处理个人信息；"
                             "（六）依照本法规定在合理的范围内处理个人自行公开或者其他已经合法公开的个人信息；（七）法律、行政法规规定的其他情形。"
                             "依照本法其他有关规定，处理个人信息应当取得个人同意，但是有前款第二项至第七项规定情形的，不需取得个人同意。")},
    "pipl_art_34": {**_PIPL, "article": "第三十四条",
                    "text": "国家机关为履行法定职责处理个人信息，应当依照法律、行政法规规定的权限、程序进行，不得超出履行法定职责所必需的范围和限度。"},
    "pipl_art_55": {**_PIPL, "article": "第五十五条",
                    "text": ("有下列情形之一的，个人信息处理者应当事前进行个人信息保护影响评估，并对处理情况进行记录：（一）处理敏感个人信息；"
                             "（二）利用个人信息进行自动化决策；（三）委托处理个人信息、向其他个人信息处理者提供个人信息、公开个人信息；"
                             "（四）向境外提供个人信息；（五）其他对个人权益有重大影响的个人信息处理活动。")},
    "pipl_art_73_3_4": {**_PIPL, "article": "第七十三条（三）（四）",
                        "text": ("（三）去标识化，是指个人信息经过处理，使其在不借助额外信息的情况下无法识别特定自然人的过程。"
                                 "（四）匿名化，是指个人信息经过处理无法识别特定自然人且不能复原的过程。")},
    "frt_art_13": {**_FRT, "article": "第十三条",
                   "text": ("在公共场所安装人脸识别设备，应当为维护公共安全所必需，依法合理确定人脸信息采集区域，并设置显著提示标识。"
                            "任何组织和个人不得在宾馆客房、公共浴室、公共更衣室、公共卫生间等公共场所中的私密空间内部安装人脸识别设备。")},
    "frt_art_4": {**_FRT, "article": "第四条",
                  "text": "应用人脸识别技术处理人脸信息，应当具有特定的目的和充分的必要性，采取对个人权益影响最小的方式，并实施严格保护措施。"},
    "frt_art_10": {**_FRT, "article": "第十条",
                   "text": ("实现相同目的或者达到同等业务要求，存在其他非人脸识别技术方式的，不得将人脸识别技术作为唯一验证方式。"
                            "个人不同意通过人脸信息进行身份验证的，应当提供其他合理、便捷的方式。国家对应用人脸识别技术验证个人身份另有规定的，从其规定。")},
    "frt_art_15_first_para": {**_FRT, "article": "第十五条第一款（首句）",
                              "text": "个人信息处理者应当在应用人脸识别技术处理的人脸信息存储数量达到10万人之日起30个工作日内向所在地省级以上网信部门履行备案手续。"},
    "frt_art_19_5_6": {**_FRT, "article": "第十九条（五）（六）",
                       "text": ("（五）验证个人身份，是指通过收集获得的人脸信息与信息系统存储的特定人脸信息进行“一对一”比对，确认和核对两者是否为同一人。"
                                "（六）辨识特定个人，是指通过收集获得的人脸信息与信息系统存储的特定范围内人脸信息进行“一对多”比对，发现和识别具有特定身份的个人。")},
    "gdpr_art_4_14": {**_GDPR, "article": "Article 4(14)",
                      "text": ("‘biometric data’ means personal data resulting from specific technical processing relating to the physical, physiological or "
                               "behavioural characteristics of a natural person, which allow or confirm the unique identification of that natural person, "
                               "such as facial images or dactyloscopic data;")},
    "gdpr_art_9_1": {**_GDPR, "article": "Article 9(1)",
                     "text": ("Processing of personal data revealing racial or ethnic origin, political opinions, religious or philosophical beliefs, or trade "
                              "union membership, and the processing of genetic data, biometric data for the purpose of uniquely identifying a natural person, "
                              "data concerning health or data concerning a natural person's sex life or sexual orientation shall be prohibited.")},
    "gdpr_art_9_2_a": {**_GDPR, "article": "Article 9(2)(a)",
                       "text": ("Paragraph 1 shall not apply if one of the following applies: (a) the data subject has given explicit consent to the processing "
                                "of those personal data for one or more specified purposes, except where Union or Member State law provide that the prohibition "
                                "referred to in paragraph 1 may not be lifted by the data subject;")},
    "gdpr_art_9_2_g": {**_GDPR, "article": "Article 9(2)(g)",
                       "text": ("processing is necessary for reasons of substantial public interest, on the basis of Union or Member State law which shall be "
                                "proportionate to the aim pursued, respect the essence of the right to data protection and provide for suitable and specific "
                                "measures to safeguard the fundamental rights and the interests of the data subject;")},
    "gdpr_art_9_4": {**_GDPR, "article": "Article 9(4)",
                     "text": ("Member States may maintain or introduce further conditions, including limitations, with regard to the processing of genetic data, "
                              "biometric data or data concerning health.")},
}

LAW_STRUCTURE_FACTS = {
    # 从原文直接读出的结构（不是评论）：
    "pipl_26_purpose_limited_to_public_security": True,       # “只能用于维护公共安全的目的，不得用于其他目的；取得个人单独同意的除外”
    "pipl_26_exception_is_separate_consent": True,
    "pipl_26_requires_prompt_sign": True,                     # “设置显著的提示标识”
    "pipl_28_lists_trajectory_as_sensitive": True,            # “行踪轨迹”在敏感个人信息的列举里
    "pipl_28_lists_biometric_as_sensitive": True,
    "pipl_28_list_is_open_ended": True,                       # “包括……等信息”——是列举不是穷尽
    "pipl_29_requires_separate_consent": True,
    "pipl_55_sensitive_processing_needs_impact_assessment": True,
    "frt_effective": "2025-06-01",
    "frt_scope_excludes_rnd_and_training": True,              # 第二条第二款：为研发、算法训练应用人脸识别技术处理人脸信息的，不适用本办法
    "frt_filing_threshold_persons": 100_000,                  # 第十五条：存储数量达到 10 万人
    "frt_filing_deadline_working_days": 30,
    "gdpr_9_1_prohibits_by_default": True,                    # “shall be prohibited”，再由 9(2) 列例外
    "gdpr_biometric_prohibition_only_for_unique_identification": True,   # “biometric data for the purpose of uniquely identifying a natural person”
    "gdpr_4_14_names_facial_images": True,
    # 两个体系的结构差异（原文推出）：中国第二十六条是“用途限定 + 单独同意例外”，欧盟 9(1) 是“默认禁止 + 列举例外”
    "cn_art26_vs_eu_art9_differ_in_structure": True,
}

# ====================================================== 六、预警等级的官方定义（30.6 节）
CMA_WARNING_RULES = {
    "law": "气象灾害预警信号发布与传播办法（中国气象局令第 16 号）及所附《气象灾害预警信号及防御指南》",
    "signed": "2007-06-12", "in_force_from": "自发布之日起施行",
    "ref": "国务院公报 2008 年第 7 号 gov.cn/gongbao/content/2008/content_912553.htm",
    "checked_on": "2026-12-21", "may_have_changed_since": True,
    "newer_version_checked": None,                  # 是否已有取代它的新版：本次未核到（2015 年令第 26 号是《气象预报发布与传播管理办法》，不是替代）
    # 第三条: “预警信号的级别依据气象灾害可能造成的危害程度、紧急程度和发展态势一般划分为四级：Ⅳ级（一般）、Ⅲ级（较重）、Ⅱ级（严重）、
    #   Ⅰ级（特别严重），依次用蓝色、黄色、橙色和红色表示，同时以中英文标识。”
    "levels": {"IV": ("一般", "蓝色"), "III": ("较重", "黄色"), "II": ("严重", "橙色"), "I": ("特别严重", "红色")},
    # 第十六条第二款: 省、自治区、直辖市可以“选用或者增设本办法规定的预警信号种类，设置不同信号标准，并经国务院气象主管机构审查同意”
    "local_standards_may_differ": True,
}

CMA_RAINSTORM = {
    # 附件“二、暴雨预警信号”，“标准：”一行逐字：
    "blue":   {"window_h": 12, "mm": 50,  "text": "12小时内降雨量将达50毫米以上，或者已达50毫米以上且降雨可能持续。"},
    "yellow": {"window_h": 6,  "mm": 50,  "text": "6小时内降雨量将达50毫米以上，或者已达50毫米以上且降雨可能持续。"},
    "orange": {"window_h": 3,  "mm": 50,  "text": "3小时内降雨量将达50毫米以上，或者已达50毫米以上且降雨可能持续。"},
    "red":    {"window_h": 3,  "mm": 100, "text": "3小时内降雨量将达100毫米以上，或者已达100毫米以上且降雨可能持续。"},
    "criteria_are_forecast_or_already_reached": True,   # “将达……以上，或者已达……以上且降雨可能持续”：既有预报也有实况
    "levels_count": 4,
    "ref": "CMA_WARNING_RULES",
}

CMA_HEAT = {
    # 附件“七、高温预警信号”（三级，没有蓝色）：
    "yellow": {"text": "连续3天日最高气温将在35℃以上。", "tmax_c": 35, "days": 3},
    "orange": {"text": "24小时内最高气温将升至37℃以上。", "tmax_c": 37, "window_h": 24},
    "red":    {"text": "24小时内最高气温将升至40℃以上。", "tmax_c": 40, "window_h": 24},
    "levels_count": 3,
    "ref": "CMA_WARNING_RULES",
}

NWS_DEFINITIONS = {
    "source": "NOAA National Weather Service Glossary（forecast.weather.gov/glossary.php?word=warning / watch / advisory，2026-12-21 取回）",
    "checked_on": "2026-12-21", "may_have_changed_since": True,
    "watch": ("A watch is used when the risk of a hazardous weather or hydrologic event has increased significantly, but its occurrence, "
              "location, and/or timing is still uncertain. It is intended to provide enough lead time so that those who need to set their "
              "plans in motion can do so."),
    "warning": ("A warning is issued when a hazardous weather or hydrologic event is occurring, is imminent, or has a very high probability "
                "of occurring. A warning is used for conditions posing a threat to life or property."),
    # advisory 一条见 NWS_ADVISORY_CONFLICT：两处 NWS 页面措辞不同，且一处与 warning 逐字相同——**记冲突、不印**
    "advisory": None,
    "watch_warning_cross_checked_with_wfo_page": True,   # 对照 weather.gov/dtx/wwa_defs：watch 的意思一致；warning 少了 “is imminent”，措辞略异
    "wfo_page_url": "weather.gov/dtx/wwa_defs（NWS Detroit/Pontiac 办公室页面）",
}

NWS_ADVISORY_CONFLICT = {
    "url_a": "forecast.weather.gov/glossary.php?word=advisory",
    "reading_a": ("Advisory (Abbrev. ADVY) - Highlights special weather conditions that are less serious than a warning. They are for events that may "
                  "cause significant inconvenience, and if caution is not exercised, it could lead to situations that may threaten life and/or property."),
    "url_b": "weather.gov/dtx/wwa_defs",
    "reading_b": ("Advisory: Issued when a hazardous event is occurring or has a very high probability of occurrence. Advisories describe events that "
                  "cause significant inconvenience."),    # 前半句与该页 Warning 一条逐字相同
    "checked_on": "2026-12-21",
    "resolved": False,                              # 都是 NWS 的页面，未能用 NWS 指令文本裁决（NWSI 10-17xx 系列里没有这条定义）
    "what_to_do": "正文不引 advisory 的原话；付印前回 NWS 官方指令或词汇表页面核对",
}

FORECAST_VERIFICATION = {
    # WWRP/WGNE 预报检验联合工作组（JWGFVR）的预报检验网页（托管在 cawcr.gov.au）
    "source": "cawcr.gov.au/projects/verification/（2026-12-21 取回）",
    "checked_on": "2026-12-21",
    "pod": "POD = hits / (hits + misses)",                                      # “Probability of detection (hit rate)”
    "far": "FAR = false alarms / (hits + false alarms)",                         # “False alarm ratio”
    "csi": "CSI = hits / (hits + misses + false alarms)",                        # “Threat score (critical success index)”
    "pofd": "POFD = false alarms / (correct negatives + false alarms)",         # “Probability of false detection (false alarm rate)”
    "far_question": "What fraction of the predicted \"yes\" events actually did not occur (i.e., were false alarms)?",
    "pod_question": "What fraction of the observed \"yes\" events were correctly forecast?",
    "success_ratio_is_one_minus_far": True,                                     # “SR is equal to 1-FAR.”
    # **两个名字很像、分母不同**：false alarm *ratio*（FAR，分母是“预报了的次数”）与 false alarm *rate*（POFD，分母是“没发生的次数”）
    "far_and_pofd_differ": True,
    # POD 的原文备注: “Can be artificially improved by issuing more "yes" forecasts to increase the number of hits. Should be used
    #   in conjunction with the false alarm ratio”
    "pod_can_be_inflated_by_issuing_more_warnings": True,
    "far_sensitive_to_event_frequency": True,       # “Very sensitive to the climatological frequency of the event.”
    "official_numeric_values_collected": False,     # 只收定义，不收任何具体数值（见 NOT_PRINTED）
}

TORNADO_WARNING_METRICS_PAPER = {
    "paper": "Brooks & Correia, “Long-Term Performance Metrics for National Weather Service Tornado Warnings”, Weather and Forecasting 33(6), Dec 2018, DOI 10.1175/WAF-D-18-0120.1",
    "ref": "NOAA Institutional Repository noaa/25664（摘要、§3、§4；2026-12-21 取回）",
    "checked_on": "2026-12-21",
    "period_covered": (1986, 2016),
    # 摘要: “Threshold changes lead to trade-offs between false alarms and missed detections. Such changes provide further evidence for
    #   changes in what the warning system as a whole considers important, as well as highlighting the limitations of measuring
    #   performance by looking at metrics independently.”
    "threshold_change_trades_false_alarms_for_misses": True,
    "metrics_must_be_read_together": True,
    # 摘要: “the false alarm ratio slowly decreased” (到 2011 年) ; “the lead time, probability of detection, and false alarm ratio all
    #   decrease in 2012.”——**降低虚警时，命中率与提前量一起降**
    "pod_and_far_moved_together_in_2012": True,
    # 论文自己的归因（§3）：“we see lower POD1, POFD, and FAR in recent years, consistent with a change in threshold rather than a large
    #   change in quality.”
    "authors_attribute_to_threshold_not_quality": True,
    "annual_far_values_collected": False,           # 只收论文的定性结论与定义，逐年数值不收（不同年份的“警报”口径随政策变过）
    "ref_far_example_note": "论文 §3 的模型例：FAR 约 0.75 时，降 FAR 引起的 POD 变化约为 FAR 变化的两倍——是作者的模型推断，不是实测，不印",
}

# ====================================================== 七、智慧农业（30.7 节，分量最小）
USDA_NASS_SURVEYS = {
    "ref": ("nass.usda.gov/Surveys/Guide_to_NASS_Surveys/Agricultural_Yield/index.php；"
            "nass.usda.gov/Surveys/Guide_to_NASS_Surveys/Objective_Yield/index.php（2026-12-21 取回）"),
    "checked_on": "2026-12-21",
    "agricultural_yield": {
        # “The Agricultural Yield survey provides farmer reported survey data of expected crop yields used to forecast and estimate
        #   crop production levels throughout the growing season.”
        "is_farmer_reported": True,
        "measures": "expected yield per acre reported by farm operators",
        "frequency": "monthly, May through November",
        # “Sample sizes range from 5,500 (June) to 27,000 (August).”
        "sample_size_range": (5_500, 27_000),
        "primary_collection_method": "telephone interview",
        "reference_date": "the 1st of the month",
    },
    "objective_yield": {
        # “Monthly plant and fruit counts, fruit measurements, and maturity determinations are made until the crop is mature or
        #   harvested. At maturity or immediately before harvest, a final crop cutting is made.”
        "is_field_measured": True,
        "crops": ("winter wheat", "corn for grain", "soybeans", "cotton"),    # 页面首句三种，状态清单里另列棉花
        "method": "in-field counts and measurements; final crop cutting; lab weighs sample fruit",
        # “Estimates of harvest loss are computed and subtracted from the biological (gross) yield of the harvest plots to determine
        #   net yield per acre.”
        "gross_vs_net_yield_distinguished": True,
        "number_of_sample_fields_stated": None,     # 该页没给样本田数——未核到
        "data_collection": "personal visits to the field",
    },
    "yield_definition_text": None,                  # 该两页都没有逐字定义“yield = production / harvested acres”——未核到
}

CROPNET_DATASET = {
    "paper": "Lin et al., “An Open and Large-Scale Dataset for Multi-Modal Climate Change-aware Crop Yield Predictions”, KDD ’24 (arXiv:2406.06081)",
    "ref": "arXiv:2406.06081（摘要、§3、Table 4 注；2026-12-21 取回）",
    "checked_on": "2026-12-21",
    # “covering a total of 2291 U.S. counties from 2017 to 2022”
    "counties": 2291, "years": (2017, 2022),
    "crops": ("corn", "cotton", "soybeans", "winter wheat"),
    # “The USDA Crop Dataset, sourced from the USDA Quick Statistic website, contains annual crop yield information ... serving as
    #   the ground-truth label for crop yield prediction tasks.”
    "yield_label_source": "USDA Quick Stats, county level, one value per crop per year",
    "yield_unit": {"cotton": "LB/AC", "others": "BU/AC"},
    "satellite_spatial_resolution_m": 40,           # “a spatial resolution of around 40 meters (covering an area of 9x9 km with 224x224 pixels)”
    "satellite_tile_km": 9, "satellite_tile_pixels": 224,
    "satellite_revisit_days_in_dataset": 14,
    "weather_grid_km": 9,                           # WRF-HRRR 气象格点 9 km
    "total_size_gb": 2362.6,
    # **标签本身是调查/估计值**：Quick Stats 的县级产量怎么产生（调查样本量、模型）本次未核到官方说明
    "county_yield_label_generation_checked": None,
    "label_is_ground_truth_text": True,             # 论文自称 “ground-truth label”；本书注意它是官方统计估计，不是逐田实测
}

# ====================================================== 八、本章明确不印的数与不收的话
NOT_PRINTED = {
    # ---- 铁律类
    "vendor_self_reported_traffic_results": ("任何城市、厂商、平台、地方项目自报的“拥堵下降 / 通行时间缩短 / 延误减少百分之多少”——"
                                             "新闻、宣传、项目验收材料一律不算原始资料，基线、统计期、比较对象都不可核"),
    "agency_office_self_report": ("美国气象局某地办公室网页自报的“虚警率降低百分之 X”（weather.gov/bmx/research_falsealarms 一类）——"
                                  "属机构自报的改进，不收；本章只收检验指标的定义与同行评议论文的定性结论"),
    "paper_abstract_self_claims": ("论文摘要里自己写的“比基线好 X%”（如 DCRNN 摘要里的改进幅度）——是论文对自己模型的结论，不收；"
                                          "本章的提升由程序在统一划分上自己算"),
    "cross_paper_error_comparison": ("不同论文之间的 MAE/RMSE/MAPE 比较——数据集、预测目标（速度 / 流量）、划分、HA 定义、缺失处理都不同；"
                                     "含 DCRNN、ASTGCN、STSGCN、STGCN 各表的绝对数值（DCRNN Table 1 里 HA 与 DCRNN 同表的数仅作论文内部原始值收）"),
    # ---- 数据集
    "pems_bay_end_date_and_missing_rate": ("PEMS-BAY 的结束日期与缺失率——论文写 Jan 1st 2017 到 May 31th 2017，同时写 6 months，"
                                           "观测点数 16,937,179 又超过按这个日期算出的满格点数 14,133,600，自相矛盾，未解决"),
    "metr_la_missing_rate": ("METR-LA 的缺失率——论文没给；按它写的日期折算约 89.6% 有观测，但论文没写实际是否覆盖到 6 月 30 日，"
                             "折算只作程序里的参考，不作论文数"),
    "pems_missing_rates_all": "PEMS03/04/07/08 与 PEMSD7 的缺失率——各论文都没给",
    "pems_total_steps": "各 PEMS 数据集的总时间步数——论文没给，且别处流传的数没有原始出处",
    "public_files_observed_flag": "公开发布的 h5/npz 文件里是否保留“观测/插补”标记——论文与官方 README 都没写，未核到",
    "pems_current_imputation_algorithm": ("PeMS 现行插补算法的官方说明——只核到开发团队 2004/2007 年论文里的描述，"
                                          "官方下载页只给“Observed / imputed”标记，不给算法与插补比例"),
    "pems_official_missing_rate": "Caltrans PeMS 官方页面给出的缺失率或被插补的比例——官方页面没有这类数",
    "pems_version_of_benchmarks": "各基准数据集取自 PeMS 的哪个版本（PeMS 12 还是 14，速度算法不同）——各论文没写",
    "metr_la_origin": "METR-LA 是否出自 PeMS——论文只写 Jagadish et al. 2014 与“loop detectors in Los Angeles County”，没写 PeMS",
    "dcrnn_ha_time_of_day": "DCRNN 的 HA 是否取“同一时刻”——例子只写 last four Wednesdays，没明说同一时刻；权重也没写",
    "stgcn_ha_definition": "STGCN 的 HA 定义——正文与表都没给",
    "pems_split_rules_across_papers": "同一数据集不同论文的划分（ASTGCN 前 50 天 / STSGCN 6:2:2）——不同，成绩不可比",
    # ---- 交通工程
    "hcm_original_text": "HCM（2000/2010/2016/2022）原书文本——付费，本次没读；LOS 分界值取自 FHWA 2008 年手册对 HCM 2000 的转引",
    "hcm_later_editions_thresholds": "HCM 后续版本的信号交叉口 LOS 分界值是否与 2000 版一致——未核到",
    "webster_1958_original": "Webster 1958 年 RRL Technical Paper 30 原件——本次没读，公式形式取自 FHWA 手册转述",
    "saturation_ideal_conditions": "“理想饱和流率 1900 pc/h/ln”对应的理想条件的逐项说明——该手册这一节没列，未核到",
    "signal_timing_effect_numbers": "任何“绿波 / 自适应配时”能把延误降多少的数——只有各城市自报，不收；本章延误曲线由程序自己算",
    # ---- 可识别性
    "unique_h7_v7_cell": ("Unique in the Crowd 中 h=7 小时且 v=7 天线这一格——正文写 ε > .4，图注写 less than 40%，"
                          "两处对不上，未解决"),
    "unique_alpha_values": "Unique in the Crowd 公式里 α 的取值——在补充材料 Table S1，本次未取补充材料",
    "unique_country": "Unique in the Crowd 的国别——论文只写 a western country",
    "credit_card_publisher_version": "信用卡论文的出版社版正文——本次正文取自 Zenodo 副本，付印前须回出版社版逐字核",
    "us_87_percent_original": ("“美国 87% 的人凭 5 位邮编、性别、出生日期可唯一识别”的原始研究（Sweeney 2000）——本次只核到 Sweeney 2002 的转引；"
                               "后来别的研究给过不同的数，未核"),
    "k_anonymity_on_trajectories": "k-匿名在轨迹数据上的结论——Sweeney 论文没讨论轨迹，该结论由本章程序计算，不引任何机构",
    # ---- 法规
    "pipl_amendment_status": "个人信息保护法此后是否修订——本次取回的两个政府页面仍是 2021 年通过的文本，没有核到后续修订，但不排除",
    "gdpr_eurlex_text": "GDPR 的 EUR-Lex 页面原文——本次取不到（返回空页）；英文条文取自 legislation.gov.uk 的“as adopted”文本，并与 gdpr-info.eu 对照一致",
    "gdpr_application_date": "GDPR 的适用日期（2018-05-25）——本次没有从条文原文核这一条，不印",
    "gdpr_later_amendments": "GDPR 此后的修订或已提出的修订提案——未核，付印前须看 EUR-Lex 合并版",
    "law_enforcement_data": "任何执法统计、罚款案例、各地人脸识别部署数量——不属法规原文，未核到",
    "frt_other_articles": "人脸识别办法第五至九条、十一、十二、十四、十六至十八条——本次只收第四、十、十三、十五（首款首句）、十九条",
    # ---- 预警
    "cma_newer_version": "《气象灾害预警信号发布与传播办法》是否已被新版取代——未核到；各省可另设不同标准（第十六条第二款）",
    "cma_local_thresholds": "各省市自己的暴雨预警标准（如更短时间窗的门槛）——本次未收",
    "nws_advisory_wording": "NWS 对 advisory 的定义原话——NWS 词汇表与 NWS 某办公室页面措辞不同，且后者与 warning 逐字相同（见 NWS_ADVISORY_CONFLICT）",
    "nws_directive_text": "NWS 指令（NWSI 10-17xx 系列）中对 watch/warning/advisory 的定义——本次查了 10-1701、10-1703，没有这条定义",
    "tornado_far_pod_numbers": ("美国龙卷风警报逐年的 POD、FAR、提前量数值——只收 Brooks & Correia 的定性结论，不收数值：不同年份的“警报”口径随官方政策变过"),
    "resident_response_rate": ("居民对预警的响应率（尤其虚警之后的响应率）的官方统计或论文数——本次没有查到可收的原始值；细则 §2.27.2 口径(e) 要求报它，"
                               "所以这一条是缺口，须另行检索社会科学文献（如“false alarm effect”方向）再收"),
    "false_alarm_cost_numbers": "一次虚警的社会成本（停课停工的损失等）的官方数值——未核到",
    # ---- 农业
    "sensor_density_marginal_return": ("传感器密度对估产误差的边际收益——没有找到官方或论文给的统一口径与数值；本章由程序在合成数据上自己算，"
                                       "并写明是合成"),
    "nass_county_estimates_method": "NASS 县级产量估计的产生方法（样本量、模型）——本次官方方法学 PDF 取不到，未核到",
    "nass_objective_yield_sample_fields": "NASS Objective Yield 的样本田数——官方指南页没给",
    "nass_yield_definition": "NASS 对 yield 的逐字定义——两页指南都没有，未核到",
}

# ====================================================== 检查
_FORBIDDEN_KEY = re.compile(
    r"(下降|降低|减少|缩短|提升|提高|改善|缓解|成效|效果|优化|增益|节省|"
    r"reduc|decreas|declin|improv|enhanc|boost|uplift|lift_|_lift|gain_|_gain|saving|saved_|speedup|speed_up|"
    r"relief|mitigat|alleviat|effectiveness|outperform|better_than|pct_better|_down_pct|down_pct|"
    r"congestion_(down|cut|less)|delay_(cut|less|down))",
    re.I,
)

# 字符串值里的“自报效果”句式：拥堵/延误/通行时间 …… 下降/减少/缩短/改善 …… 百分之 X
_SELF_REPORT_VALUE = re.compile(
    r"(拥堵|延误|通行|旅行时间|行程时间|congestion|delay|travel time)[^。；;\n]{0,16}"
    r"(下降|降低|减少|缩短|提升|改善|缓解|decreas|reduc|improv|cut)[^。；;\n]{0,10}"
    r"\d+(\.\d+)?\s*(%|％|percent|百分之)",
    re.I,
)

_CHECKED_DICTS_NAMES = (
    "DCRNN_PAPER", "METR_LA", "PEMS_BAY", "METR_LA_DERIVED", "PEMS_BAY_PERIOD_CONFLICT", "DCRNN_SPLIT_CODE",
    "STSGCN_PAPER", "ASTGCN_PAPER", "PEMS_0348", "STGCN_PEMSD7", "CALTRANS_PEMS", "PEMS_IMPUTATION_BERKELEY",
    "IMPUTATION_BY_DATASET", "HA_DEFINITIONS", "DCRNN_TABLE1_MAE", "HCM_LOS_SIGNALIZED", "WEBSTER_CYCLE", "SATURATION_FLOW",
    "UNIQUE_IN_THE_CROWD", "UNIQUE_IN_THE_CROWD_CONFLICT", "CREDIT_CARD_UNICITY", "K_ANONYMITY", "LAW_RECORDS",
    "LAW_STRUCTURE_FACTS", "CMA_WARNING_RULES", "CMA_RAINSTORM", "CMA_HEAT", "NWS_DEFINITIONS", "NWS_ADVISORY_CONFLICT",
    "FORECAST_VERIFICATION", "TORNADO_WARNING_METRICS_PAPER", "USDA_NASS_SURVEYS", "CROPNET_DATASET",
)


def _walk_keys(obj, path=""):
    if isinstance(obj, dict):
        for k, v in obj.items():
            p = f"{path}.{k}" if path else str(k)
            yield p
            yield from _walk_keys(v, p)


def _walk_str_values(obj, path=""):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield from _walk_str_values(v, f"{path}.{k}" if path else str(k))
    elif isinstance(obj, (list, tuple)):
        for i, v in enumerate(obj):
            yield from _walk_str_values(v, f"{path}[{i}]")
    elif isinstance(obj, str):
        yield path, obj


def check() -> None:
    """最容易被引错的几条，用断言钉住。核不到的必须 is None；口径不全的不许 printable；冲突必须保持 resolved False。"""
    g = globals()
    # ---- 零、没有任何自报效果字段，也没有自报效果句式
    for name in _CHECKED_DICTS_NAMES:
        d = g[name]
        for key in _walk_keys(d):
            if _FORBIDDEN_KEY.search(key):      # 用 raise 而不是 assert：python -O 也拦得住
                raise ValueError(f"{name}.{key}：本章不收任何“拥堵下降/成效提升”一类的自报效果，也不收提升类字段")
        for path, s in _walk_str_values(d):
            if _SELF_REPORT_VALUE.search(s):
                raise ValueError(f"{name}.{path}：出现自报效果句式（拥堵/延误……下降 X%），本章不收")
    for key in NOT_PRINTED:
        if _FORBIDDEN_KEY.search(key):
            raise ValueError(f"NOT_PRINTED.{key}：键名带提升类字样")
    for must in ("vendor_self_reported_traffic_results", "cross_paper_error_comparison", "paper_abstract_self_claims",
                 "agency_office_self_report", "resident_response_rate", "sensor_density_marginal_return"):
        assert must in NOT_PRINTED, f"{must} 必须留在 NOT_PRINTED 里"
    assert all(isinstance(v, str) and v for v in NOT_PRINTED.values())

    # ---- 一、数据集：规模、口径、冲突
    assert METR_LA["sensors"] == 207 and PEMS_BAY["sensors"] == 325
    assert METR_LA["interval_minutes"] == PEMS_BAY["interval_minutes"] == 5
    assert METR_LA["observed_points"] == 6_519_002 and PEMS_BAY["observed_points"] == 16_937_179
    assert METR_LA["missing_rate_stated"] is None and PEMS_BAY["missing_rate_stated"] is None, "论文没给缺失率，不许补"
    assert METR_LA["source_is_pems_stated"] is None, "论文没说 METR-LA 出自 PeMS，不许替它说"
    assert DCRNN_PAPER["target_variable"] == "traffic speed" and STSGCN_PAPER["target_variable"] == "traffic flow", \
        "DCRNN 系预测速度，STSGCN 系预测流量，两类成绩不可比"
    assert 0.89 < METR_LA_DERIVED["observed_fraction_if_full_text_period"] < 0.90 and \
        not METR_LA_DERIVED["is_paper_stated_missing_rate"], "METR-LA 的 89.6% 是本书折算，不是论文给的缺失率"
    assert PEMS_BAY_PERIOD_CONFLICT["resolved"] is False and PEMS_BAY_PERIOD_CONFLICT["observed_exceeds_grid_by_dates"] is True, \
        "PEMS-BAY 论文里日期与点数自相矛盾：按日期算的满格点数比观测点数还少"
    assert PEMS_BAY_PERIOD_CONFLICT["grid_points_by_dates"] == 14_133_600 and \
        PEMS_BAY_PERIOD_CONFLICT["grid_points_if_jan_to_jun"] == 16_941_600
    assert 16_937_179 / PEMS_BAY_PERIOD_CONFLICT["grid_points_if_jan_to_jun"] > 0.999
    assert DCRNN_SPLIT_CODE["is_chronological"] and DCRNN_SPLIT_CODE["paper_text_says_chronological"] is None, \
        "“按时间切”这一层只来自官方代码，论文正文没写"
    assert DCRNN_PAPER["split_text_ratio"] == (70, 10, 20) and sum(DCRNN_PAPER["split_text_ratio"]) == 100
    assert sum(STSGCN_PAPER["split_ratio"]) == 10 and STSGCN_PAPER["has_ha_baseline"] is False
    assert PEMS_0348["pems04"]["sensors"] == 307 and PEMS_0348["pems08"]["sensors"] == 170 and \
        PEMS_0348["pems03"]["sensors"] == 358 and PEMS_0348["pems07"]["sensors"] == 883
    assert PEMS_0348["pems04"]["sensors_before_filter"] == 3848 and PEMS_0348["pems08"]["sensors_before_filter"] == 1979
    assert PEMS_0348["split_differs_between_papers"] and PEMS_0348["total_steps_stated"] is None and \
        PEMS_0348["missing_rate_stated"] is None
    for k in ("pems03", "pems07"):
        assert PEMS_0348[k]["imputed_by_authors"] is None and PEMS_0348[k]["missing_handling_stated"] is None, \
            f"{k}: STSGCN 没写缺失值处理，不许说它插补了也不许说没插补"
    assert STSGCN_PAPER["missing_handling_stated"] is None
    assert STGCN_PEMSD7["data_cleaning_rule_stated"] is None and STGCN_PEMSD7["ha_definition_stated"] is None
    # PeMS 官方
    assert CALTRANS_PEMS["has_observed_vs_imputed_flag"] and CALTRANS_PEMS["imputed_values_exist_in_official_5min_files"]
    assert CALTRANS_PEMS["official_missing_rate"] is None and CALTRANS_PEMS["official_imputation_algorithm_current"] is None
    assert CALTRANS_PEMS["version_of_benchmark_datasets"] is None
    assert CALTRANS_PEMS["raw_interval_seconds"] == 30 and CALTRANS_PEMS["aggregate_interval_minutes"] == 5
    assert PEMS_IMPUTATION_BERKELEY["describes_current_algorithm"] is None and \
        PEMS_IMPUTATION_BERKELEY["imputed_share_stated"] is None, "2004/2007 年论文的算法不能当现行算法，也没给插补比例"
    assert PEMS_IMPUTATION_BERKELEY["bad_values_are_also_imputed"]
    # 插补表：没有任何一个数据集被写成“明确未插补”
    for k, rec in IMPUTATION_BY_DATASET.items():
        if isinstance(rec, dict) and "imputed_by_authors" in rec:
            assert rec["imputed_by_authors"] in (True, None), f"{k}: 没有任何一份资料明说“未插补”，不许写 False"
    assert IMPUTATION_BY_DATASET["metr_la"]["imputed_by_authors"] is None and \
        IMPUTATION_BY_DATASET["pems_bay"]["imputed_by_authors"] is None
    assert IMPUTATION_BY_DATASET["pems04"]["imputed_by_authors"] is True and \
        IMPUTATION_BY_DATASET["pems08"]["imputed_by_authors"] is True and \
        IMPUTATION_BY_DATASET["pemsd7_m_l"]["imputed_by_authors"] is True
    assert IMPUTATION_BY_DATASET["public_files_keep_observed_flag"] is None

    # ---- 二、HA：定义不同；表内数仅限论文内部
    assert HA_DEFINITIONS["definitions_differ"] and not HA_DEFINITIONS["sufficient_to_compare_across_papers"]
    assert HA_DEFINITIONS["dcrnn"]["season"] == "1 week" and HA_DEFINITIONS["dcrnn"]["n_previous_seasons_in_example"] == 4
    assert HA_DEFINITIONS["dcrnn"]["same_time_of_day_stated"] is None and HA_DEFINITIONS["dcrnn"]["weights_stated"] is None
    assert HA_DEFINITIONS["astgcn"]["uses_recent_observations"] and HA_DEFINITIONS["astgcn"]["season"] is None
    assert HA_DEFINITIONS["astgcn"]["window_minutes_derived"] == 60
    assert HA_DEFINITIONS["stgcn"]["text"] is None
    assert DCRNN_TABLE1_MAE["within_paper_only"] and DCRNN_TABLE1_MAE["ha_is_constant_across_horizons"]
    for ds in ("metr_la", "pems_bay"):
        assert len(set(DCRNN_TABLE1_MAE[ds]["ha"].values())) == 1, f"{ds}: HA 在三个步长上的数相同（论文：invariant to horizon）"
        assert DCRNN_TABLE1_MAE[ds]["dcrnn"][15] < DCRNN_TABLE1_MAE[ds]["dcrnn"][30] < DCRNN_TABLE1_MAE[ds]["dcrnn"][60]

    # ---- 三、交通工程标准
    bounds = HCM_LOS_SIGNALIZED["thresholds"]
    assert list(bounds) == ["A", "B", "C", "D", "E", "F"]
    assert bounds["A"][0] is None and bounds["F"][1] is None
    for lo, hi in zip("ABCDE", "BCDEF"):
        assert bounds[lo][1] == bounds[hi][0], f"LOS {lo}/{hi} 的分界值要首尾相接"
    assert [bounds[k][1] for k in "ABCDE"] == [10, 20, 35, 55, 80]
    assert HCM_LOS_SIGNALIZED["hcm_original_text_read"] is None and HCM_LOS_SIGNALIZED["may_have_changed_since"]
    assert WEBSTER_CYCLE["coef_L"] == 1.5 and WEBSTER_CYCLE["const_s"] == 5.0 and WEBSTER_CYCLE["valid_only_if"] == "Y < 1"
    assert WEBSTER_CYCLE["original_read"] is None
    assert round(3600 / SATURATION_FLOW["example_headway_s"]) == SATURATION_FLOW["example_rate_veh_per_hour_per_lane"] == 1636
    lo, hi = SATURATION_FLOW["common_range_pc_per_hour_per_lane"]
    assert lo < SATURATION_FLOW["ideal_pc_per_hour_per_lane"] < hi and SATURATION_FLOW["ideal_is_typically_assumed"]
    assert SATURATION_FLOW["ideal_conditions_spelled_out"] is None

    # ---- 四、可识别性：**分辨率必须与数字一起收**
    u = UNIQUE_IN_THE_CROWD
    assert u["unique_share_p4_lower_bound"] == 0.95 and u["unique_share_p2_lower_bound"] == 0.50
    assert u["temporal_resolution_hours"] == 1 and u["spatial_resolution"], "脱离分辨率这个数没意义：必须同时带时间与空间分辨率"
    assert u["points_chosen"] and u["estimate_sample_size"] == 2500 and u["months"] == 15
    assert u["authors_say_likely_underestimates"] and u["single_country_single_operator"]
    assert u["alpha_value_stated_in_main_text"] is None and u["country_named"] is None
    assert abs(u["beta_intercept"] + u["beta_slope_per_point"] * 4 - 0.129) < 1e-9 and \
        abs(u["beta_intercept"] + u["beta_slope_per_point"] * 10 - 0.087) < 1e-9, "β = 0.157 − 0.007p"
    assert UNIQUE_IN_THE_CROWD_CONFLICT["resolved"] is False, "h=7、v=7 一格正文与图注对不上，未解决，不印"
    c = CREDIT_CARD_UNICITY
    assert c["unique_share_p4"] == 0.90 and c["temporal_resolution_days"] == 1 and c["spatial_resolution"] and c["country_named"] is None
    assert c["simply_anonymized"] and c["price_adds_unicity_pct"] == 22
    assert "k-1 individuals" in K_ANONYMITY["abstract_definition"] and "at least k occurrences" in K_ANONYMITY["definition_3"]
    assert K_ANONYMITY["assumes_holder_can_name_quasi_identifier"] and not K_ANONYMITY["paper_discusses_trajectories"]
    assert K_ANONYMITY["us_87pct_is_cited_not_remeasured"] and K_ANONYMITY["original_study_read"] is None

    # ---- 五、法规：必须有 checked_on、链接、条号、逐字原文，并注明此后可能已变
    iso = re.compile(r"^\d{4}-\d{2}-\d{2}$")
    for key, rec in LAW_RECORDS.items():
        for f in ("law", "article", "text", "checked_on", "url", "may_have_changed_since"):
            assert f in rec and rec[f], f"{key}: 法规条目缺 {f}"
        assert "in_force_from" in rec, f"{key}: 法规条目缺 in_force_from 字段"
        if key.startswith("gdpr_"):
            assert rec["in_force_from"] is None, f"{key}: GDPR 适用日本次未从条文核到，必须是 None，不许凭记忆填"
        else:
            assert rec["in_force_from"], f"{key}: 缺施行日"
        assert iso.match(rec["checked_on"]), f"{key}: checked_on 须为 YYYY-MM-DD"
        assert rec["checked_on"] == CHECKED_ON and rec["may_have_changed_since"] is True, f"{key}: 须标明核对日并注明此后可能已变"
        assert "." in rec["url"] or "/" in rec["url"]
    assert LAW_RECORDS["pipl_art_26"]["text"].startswith("在公共场所安装图像采集、个人身份识别设备") and \
        "取得个人单独同意的除外" in LAW_RECORDS["pipl_art_26"]["text"]
    assert "行踪轨迹" in LAW_RECORDS["pipl_art_28"]["text"] and "生物识别" in LAW_RECORDS["pipl_art_28"]["text"]
    assert "单独同意" in LAW_RECORDS["pipl_art_29"]["text"]
    assert "匿名化" in LAW_RECORDS["pipl_art_73_3_4"]["text"] and "不能复原" in LAW_RECORDS["pipl_art_73_3_4"]["text"]
    assert "10万人" in LAW_RECORDS["frt_art_15_first_para"]["text"] and "30个工作日" in LAW_RECORDS["frt_art_15_first_para"]["text"]
    assert "shall be prohibited" in LAW_RECORDS["gdpr_art_9_1"]["text"] and "biometric data for the purpose of uniquely identifying" in LAW_RECORDS["gdpr_art_9_1"]["text"]
    assert "facial images" in LAW_RECORDS["gdpr_art_4_14"]["text"]
    assert LAW_STRUCTURE_FACTS["pipl_28_lists_trajectory_as_sensitive"] and LAW_STRUCTURE_FACTS["frt_filing_threshold_persons"] == 100_000
    assert LAW_STRUCTURE_FACTS["frt_effective"] == "2025-06-01"

    # ---- 六、预警：定量门槛、冲突、定义
    assert CMA_WARNING_RULES["checked_on"] == CHECKED_ON and CMA_WARNING_RULES["may_have_changed_since"]
    assert CMA_WARNING_RULES["newer_version_checked"] is None and CMA_WARNING_RULES["local_standards_may_differ"]
    colors = ("blue", "yellow", "orange", "red")
    wins = [CMA_RAINSTORM[c]["window_h"] for c in colors]
    mms = [CMA_RAINSTORM[c]["mm"] for c in colors]
    assert wins == sorted(wins, reverse=True) and mms == sorted(mms), "暴雨：级别越高，时间窗越短或雨量越大"
    assert (wins, mms) == ([12, 6, 3, 3], [50, 50, 50, 100])
    for c in colors:
        assert f"{CMA_RAINSTORM[c]['mm']}毫米以上" in CMA_RAINSTORM[c]["text"] and f"{CMA_RAINSTORM[c]['window_h']}小时内" in CMA_RAINSTORM[c]["text"]
    assert CMA_RAINSTORM["levels_count"] == 4 and CMA_HEAT["levels_count"] == 3 and "blue" not in CMA_HEAT, "高温预警只有三级，没有蓝色"
    assert [CMA_HEAT[c]["tmax_c"] for c in ("yellow", "orange", "red")] == [35, 37, 40]
    assert NWS_DEFINITIONS["advisory"] is None and NWS_ADVISORY_CONFLICT["resolved"] is False, \
        "NWS advisory 两处措辞对不上，未解决，原话不印"
    assert "occurring, is imminent" in NWS_DEFINITIONS["warning"] and "still uncertain" in NWS_DEFINITIONS["watch"]
    fv = FORECAST_VERIFICATION
    assert fv["pod"].endswith("hits / (hits + misses)") and fv["far"].endswith("false alarms / (hits + false alarms)")
    assert fv["csi"].endswith("hits / (hits + misses + false alarms)") and fv["far_and_pofd_differ"]
    assert fv["official_numeric_values_collected"] is False
    t = TORNADO_WARNING_METRICS_PAPER
    assert t["threshold_change_trades_false_alarms_for_misses"] and t["annual_far_values_collected"] is False

    # ---- 七、农业
    ay, oy = USDA_NASS_SURVEYS["agricultural_yield"], USDA_NASS_SURVEYS["objective_yield"]
    assert ay["is_farmer_reported"] and oy["is_field_measured"] and ay["sample_size_range"] == (5_500, 27_000)
    assert oy["number_of_sample_fields_stated"] is None and USDA_NASS_SURVEYS["yield_definition_text"] is None
    assert CROPNET_DATASET["counties"] == 2291 and CROPNET_DATASET["years"] == (2017, 2022)
    assert CROPNET_DATASET["county_yield_label_generation_checked"] is None
    assert abs(CROPNET_DATASET["satellite_tile_km"] * 1000 / CROPNET_DATASET["satellite_tile_pixels"] - CROPNET_DATASET["satellite_spatial_resolution_m"]) < 1, \
        "9 km / 224 像素 ≈ 40 m，与论文写的“around 40 meters”自洽"

    # ---- 八、不印清单里的关键缺口必须在
    for key in ("pems_bay_end_date_and_missing_rate", "metr_la_missing_rate", "pems_current_imputation_algorithm",
                "dcrnn_ha_time_of_day", "stgcn_ha_definition", "unique_h7_v7_cell", "nws_advisory_wording",
                "hcm_original_text", "webster_1958_original", "gdpr_eurlex_text", "tornado_far_pod_numbers"):
        assert key in NOT_PRINTED, f"{key} 必须留在 NOT_PRINTED 里"


check()     # 与 rec_facts 同体例：被 import 时就自检

if __name__ == "__main__":
    check()
    print("ok")
