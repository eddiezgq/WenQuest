"""第 30 章（智慧城市与公共服务）正文里要印的公开数字与官方口径，一处定义、处处引用。

数据全部来自 `conventions/city_facts.py`（只收论文正文、官方数据集说明、官方法规与政府文件的原始值）。
这个程序几乎不做计算，只把数交给正文——正文里没有一个手打的数。

【正文哪些话要用这里的数】
  30.1 / 30.6 交通预测的公开数据集
    * METR-LA、PEMS-BAY（DCRNN 论文）：传感器数、起止日期、采样间隔、划分比例、观测点数（`dcrnn_*`、`metr_la_*`、`pems_bay_*`）；
    * PEMS03/04/07/08（STSGCN、ASTGCN）与 PeMSD7（STGCN）：传感器数、起止日期、缺失值怎么补（`pems0*_*`、`pemsd7_*`、`astgcn_*`）；
    * 加州交通局 PeMS 官方说明：探测器数、30 秒原始数据、5 分钟聚合、有“观测/插补”标志位（`caltrans_*`）；
    * “公开数据集上的成绩建立在插补过的数据上”（`imputation_*`）与“历史平均基线各论文定义不同”（`ha_*`）；
    * DCRNN 论文表 1 里同一张表内的 MAE（`dcrnn_mae_*`，只作同一论文内的对照）。
  30.2 信号灯
    * 服务水平的延误分界（`los_*`）、Webster 周期公式的系数（`webster_*`）、饱和流率（`sat_*`）。
  30.4 / 30.5 城市数据与隐私
    * 手机轨迹与信用卡的“再识别”研究（`uc_*`、`cc_*`），k-匿名的定义（`kanon_*`）；
    * 个保法、《人脸识别技术应用安全管理办法》、GDPR 的条文原文与日期（`law_*`、`lawfact_*`）。
  30.6 预警
    * 气象灾害预警信号的四级（`cma_*`）、暴雨预警四级门槛（`rain_*`）、高温预警三级门槛（`heat_*`）；
    * NWS 的 watch / warning 定义（`nws_*`）、POD / FAR / CSI / POFD 的定义（`fv_*`）、龙卷风预警长期指标论文的定性结论（`tor_*`）。
  30.7 智慧农业
    * NASS 的两类产量调查（`nass_*`）与 CropNet 数据集（`cropnet_*`）。

【算出来的只有三类，都标 `_calc`，能自查的写了 assert】
  1. 日期区间折天数（含首尾）、METR-LA 的“满格点数”与观测占比（只是折算，论文没给缺失率）；
  2. 同一论文内部的对照：PEMS08 前 50 天训练、后 12 天测试加起来必须等于它的总天数；
  3. 饱和流率 = 3600 ÷ 车头时距，自查论文例子里的 1636；历史平均基线的窗口 = 12 × 5 分钟。
  日期一律原样交给正文，**不算“距今多少天”**（会随时间变）。

【核不到、所以正文不印的数】在 `city_facts.NOT_PRINTED` 里，本程序运行时按名字逐条列出（含各数据集缺失率、
  PEMS 现行插补算法、HCM 原文、GDPR 施行日、龙卷风 POD/FAR 的具体数、任何“信号灯上了之后拥堵下降多少”）；
【两个来源打架的】`PEMS_BAY_PERIOD_CONFLICT`、`UNIQUE_IN_THE_CROWD_CONFLICT`、`NWS_ADVISORY_CONFLICT`，
  以及 DCRNN 表 1 与表 2 的 1 小时 RMSE 不一致：**冲突的值本程序一个都不导出**（PEMS-BAY 的起止日期/月数/观测点数、
  “h=7 且 v=7”那一格、advisory 的定义、两个 RMSE），只导出 `conflict_*` 布尔，正文据此写“两处记载不一致，本书不印”。
"""
from datetime import date

from city_facts import (ASTGCN_PAPER, CALTRANS_PEMS, CHECKED_ON, CMA_HEAT, CMA_RAINSTORM, CMA_WARNING_RULES,
                        CREDIT_CARD_UNICITY, CROPNET_DATASET, DCRNN_PAPER, DCRNN_SPLIT_CODE, DCRNN_TABLE1_MAE,
                        FORECAST_VERIFICATION, HA_DEFINITIONS, HCM_LOS_SIGNALIZED, IMPUTATION_BY_DATASET,
                        K_ANONYMITY, LAW_RECORDS, LAW_STRUCTURE_FACTS, METR_LA, NOT_PRINTED,
                        NWS_ADVISORY_CONFLICT, NWS_DEFINITIONS, PEMS_0348, PEMS_BAY, PEMS_BAY_PERIOD_CONFLICT,
                        PEMS_IMPUTATION_BERKELEY, SATURATION_FLOW, STGCN_PEMSD7, STSGCN_PAPER,
                        TORNADO_WARNING_METRICS_PAPER, UNIQUE_IN_THE_CROWD, UNIQUE_IN_THE_CROWD_CONFLICT,
                        USDA_NASS_SURVEYS, WEBSTER_CYCLE, check)
from bookout import out

check()          # 口径断言：错一处就不让构建过去


def take(prefix, src, *keys):
    """把 src[key] 以 `前缀_key` 的名字取出来；取到 None 直接报错（核不到的不许导出）。tuple 转 list。"""
    r = {}
    for k in keys:
        x = src[k]
        assert x is not None, f"{prefix}_{k}: 事实模块里是 None（核不到），不许导出"
        r[f"{prefix}_{k}"] = list(x) if isinstance(x, tuple) else x
    return r


def iso(t):
    return date(*t).isoformat()


def days_inclusive(a, b):
    return (date(*b) - date(*a)).days + 1


v = {"checked_on": CHECKED_ON}

# ============ 一、公开交通数据集
# ---------- DCRNN 论文（METR-LA、PEMS-BAY 共用的设置）
v.update(take("dcrnn", DCRNN_PAPER, "title", "venue", "arxiv", "target_variable", "interval_minutes", "missing_excluded_from_metrics"))
v["dcrnn_metrics"] = list(DCRNN_PAPER["metrics"])
v["dcrnn_split_train_pct"], v["dcrnn_split_val_pct"], v["dcrnn_split_test_pct"] = DCRNN_PAPER["split_text_ratio"]
assert sum(DCRNN_PAPER["split_text_ratio"]) == 100
v.update({
    "dcrnn_code_train": DCRNN_SPLIT_CODE["train"], "dcrnn_code_val": DCRNN_SPLIT_CODE["val"], "dcrnn_code_test": DCRNN_SPLIT_CODE["test"],
    "dcrnn_code_chronological": DCRNN_SPLIT_CODE["is_chronological"],
    "dcrnn_input_steps": DCRNN_SPLIT_CODE["input_steps"], "dcrnn_output_steps": DCRNN_SPLIT_CODE["output_steps"],
})
# 预测的步长：12 步 × 5 分钟 = 60 分钟（论文表 1 的 15/30/60 分钟三档）
v["dcrnn_horizon_minutes_calc"] = DCRNN_SPLIT_CODE["output_steps"] * DCRNN_PAPER["interval_minutes"]
assert v["dcrnn_horizon_minutes_calc"] == 60

# ---------- METR-LA
v.update(take("metr_la", METR_LA, "sensors", "period_text", "months_text", "observed_points", "interval_minutes",
              "source_stated_in_paper"))
v["metr_la_start"], v["metr_la_end"] = iso(METR_LA["period_start"]), iso(METR_LA["period_end"])
v["metr_la_days_calc"] = days_inclusive(METR_LA["period_start"], METR_LA["period_end"])
# 折算：若数据真的覆盖到文字写的整段日期，满格点数 = 传感器数 × 天数 × 288；观测占比 = 观测点数 ÷ 满格点数。
# **这是本书折算，不是论文给的缺失率**（论文没写缺失率、也没写实际是否覆盖到 6 月 30 日）
v["metr_la_grid_calc"] = METR_LA["sensors"] * v["metr_la_days_calc"] * 288
v["metr_la_observed_fraction_calc"] = METR_LA["observed_points"] / v["metr_la_grid_calc"]
assert v["metr_la_days_calc"] == 122 and 0.89 < v["metr_la_observed_fraction_calc"] < 0.90
v["metr_la_missing_rate_stated_by_paper"] = False      # 论文没给缺失率；正文不许把上面的折算说成缺失率

# ---------- PEMS-BAY：起止日期、月数、观测点数三者在论文内部对不上 → 一个都不导出，只导出传感器数、间隔、来源与“有冲突”
v.update(take("pems_bay", PEMS_BAY, "sensors", "interval_minutes", "target_variable", "source_stated_in_paper"))
assert PEMS_BAY_PERIOD_CONFLICT["resolved"] is False
v["conflict_pems_bay_period"] = True

# ---------- STSGCN / ASTGCN 的 PEMS03/04/07/08
v.update(take("stsgcn", STSGCN_PAPER, "title", "venue", "split_text", "target_variable", "interval_minutes",
              "history_steps", "horizon_steps", "graph_rule", "has_ha_baseline"))
v["stsgcn_split_train"], v["stsgcn_split_val"], v["stsgcn_split_test"] = STSGCN_PAPER["split_ratio"]
v.update(take("astgcn", ASTGCN_PAPER, "title", "venue", "raw_interval_seconds", "interval_minutes",
              "pems_detectors_total_text", "detector_filter_min_gap_miles", "missing_filled_by",
              "points_per_detector_per_day"))
v["astgcn_measurements"] = list(ASTGCN_PAPER["measurements"])
for k in ("pems03", "pems04", "pems07", "pems08"):
    d = PEMS_0348[k]
    v[f"{k}_sensors"] = d["sensors"]
    v[f"{k}_period_text"] = d["period_text"]
    v[f"{k}_start"], v[f"{k}_end"] = iso(d["period_start"]), iso(d["period_end"])
    v[f"{k}_days_calc"] = days_inclusive(d["period_start"], d["period_end"])
    v[f"{k}_first_source"] = d["first_source"]
for k in ("pems04", "pems08"):
    d = PEMS_0348[k]
    v.update({f"{k}_sensors_before_filter": d["sensors_before_filter"], f"{k}_roads_before_filter": d["roads_before_filter"],
              f"{k}_region": d["region_text"], f"{k}_split_astgcn": d["split_in_astgcn"],
              f"{k}_missing_handling": d["missing_handling_stated"]})
# 自查：PEMS08 “前 50 天训练、后 12 天测试”，50 + 12 必须等于它的总天数；PEMS04 的测试天数由 总天数 − 50 折出
assert v["pems08_days_calc"] == 50 + 12
v["pems04_test_days_calc"] = v["pems04_days_calc"] - 50
v["pems08_train_days"], v["pems08_test_days"] = 50, 12     # 论文原文给的天数（split_astgcn 里的两个数）
assert "50" in PEMS_0348["pems08"]["split_in_astgcn"] and "12" in PEMS_0348["pems08"]["split_in_astgcn"]
v["pems_split_differs_between_papers"] = PEMS_0348["split_differs_between_papers"]
v["pems_target_differs_from_dcrnn_datasets"] = PEMS_0348["target_differs_from_dcrnn_datasets"]

# ---------- STGCN 的 PeMSD7
v.update(take("pemsd7", STGCN_PEMSD7, "stations_m", "stations_l", "district", "period_text", "weekdays_only",
              "interval_minutes", "raw_interval_seconds", "missing_filled_by", "has_ha_baseline", "target_variable"))

# ---------- 加州交通局 PeMS 官方说明
v.update(take("caltrans", CALTRANS_PEMS, "detectors_text", "inductive_loop_share_text", "raw_interval_seconds",
              "single_loop_measures_speed_directly", "aggregate_interval_minutes", "has_observed_vs_imputed_flag",
              "imputed_values_exist_in_official_5min_files", "flow_normalized_by_good_samples", "pems_requires_account",
              "pems14_reprocessed_history", "pems14_removed_conventional_highways", "checked_on"))
v["caltrans_other_detector_types"] = list(CALTRANS_PEMS["other_detector_types"])
v["caltrans_raw_fields"] = list(CALTRANS_PEMS["raw_fields"])
v.update(take("berkeley", PEMS_IMPUTATION_BERKELEY, "missing_causes", "goal", "bad_values_are_also_imputed",
              "neighborhood", "method"))
v["berkeley_missing_causes"] = list(PEMS_IMPUTATION_BERKELEY["missing_causes"])

# ---------- “公开数据集上的成绩建立在插补过的数据上”
IM = IMPUTATION_BY_DATASET
v.update({
    "imputation_pems_official_has_imputed": IM["caltrans_pems_official_5min"]["imputed_values_present"],
    "imputation_pems_official_flagged_per_lane": IM["caltrans_pems_official_5min"]["flagged_per_lane"],
    "imputation_pems_official_by": IM["caltrans_pems_official_5min"]["who_imputed"],
    "imputation_metr_la_missing_excluded_in_metrics": IM["metr_la"]["missing_excluded_in_metrics"],
    "imputation_pems_bay_missing_excluded_in_metrics": IM["pems_bay"]["missing_excluded_in_metrics"],
    "imputation_pems04_by_authors": IM["pems04"]["imputed_by_authors"], "imputation_pems04_method": IM["pems04"]["method"],
    "imputation_pems08_by_authors": IM["pems08"]["imputed_by_authors"], "imputation_pems08_method": IM["pems08"]["method"],
    "imputation_pemsd7_by_authors": IM["pemsd7_m_l"]["imputed_by_authors"], "imputation_pemsd7_method": IM["pemsd7_m_l"]["method"],
    "imputation_benchmark_scores_rest_on_filled_data": IM["inference_benchmark_scores_rest_on_filled_data"],
})

# ---------- 历史平均基线：各论文定义不同
HA = HA_DEFINITIONS
v.update({
    "ha_dcrnn_season": HA["dcrnn"]["season"], "ha_dcrnn_n_prev_seasons": HA["dcrnn"]["n_previous_seasons_in_example"],
    "ha_dcrnn_weighted": HA["dcrnn"]["weighted"], "ha_dcrnn_uses_recent": HA["dcrnn"]["uses_recent_observations"],
    "ha_dcrnn_horizon_invariant": HA["dcrnn"]["horizon_invariant"],
    "ha_astgcn_text": HA["astgcn"]["text"], "ha_astgcn_window_slices": HA["astgcn"]["window_slices"],
    "ha_astgcn_uses_recent": HA["astgcn"]["uses_recent_observations"],
    "ha_definitions_differ": HA["definitions_differ"], "ha_sufficient_to_compare": HA["sufficient_to_compare_across_papers"],
})
v["ha_astgcn_window_minutes_calc"] = HA["astgcn"]["window_slices"] * ASTGCN_PAPER["interval_minutes"]
assert v["ha_astgcn_window_minutes_calc"] == HA["astgcn"]["window_minutes_derived"] == 60

# ---------- DCRNN 表 1：MAE（同一论文、同一张表内；单位论文没写，本书不补）
T1 = DCRNN_TABLE1_MAE
assert T1["within_paper_only"] and T1["ha_is_constant_across_horizons"]
for ds in ("metr_la", "pems_bay"):
    for model in ("ha", "dcrnn"):
        for h in ("15", "30", "60"):
            v[f"dcrnn_mae_{ds}_{model}_{h}"] = T1[ds][model][int(h)]
v["dcrnn_mae_within_paper_only"] = True
v["dcrnn_mae_unit_stated"] = False
v["conflict_dcrnn_table1_table2_rmse_1h"] = True       # 表 1 与表 2 的 1 小时 RMSE 对不上：两个数都不导出

# ============ 二、信号灯
LOS = HCM_LOS_SIGNALIZED["thresholds"]
v["los_unit"] = HCM_LOS_SIGNALIZED["unit"]
for lv, (lo, hi) in LOS.items():
    if lo is not None:
        v[f"los_{lv.lower()}_min_exclusive"] = lo
    if hi is not None:
        v[f"los_{lv.lower()}_max"] = hi
    v[f"los_{lv.lower()}_text"] = HCM_LOS_SIGNALIZED[f"{lv.lower()}_text"]
v.update({
    "los_delay_measure": HCM_LOS_SIGNALIZED["delay_measure"],
    "los_volume_weighted_average": HCM_LOS_SIGNALIZED["intersection_delay_is_volume_weighted_average"],
    "los_source_manual_edition": HCM_LOS_SIGNALIZED["source_manual_edition"], "los_ref": HCM_LOS_SIGNALIZED["ref"],
    "los_checked_on": HCM_LOS_SIGNALIZED["checked_on"],
})
assert LOS["A"][1] == LOS["B"][0] and LOS["E"][1] == LOS["F"][0] == 80, "相邻等级的分界必须首尾相接"
v.update(take("webster", WEBSTER_CYCLE, "formula", "coef_L", "const_s", "C_unit", "L_unit", "Y_definition",
              "valid_only_if", "intent", "focus_on_undersaturated_flow", "original_ref", "ref", "checked_on"))
v.update(take("sat", SATURATION_FLOW, "definition", "example_headway_s", "example_rate_veh_per_hour_per_lane",
              "ideal_pc_per_hour_per_lane", "ideal_is_typically_assumed", "ref", "checked_on"))
v["sat_common_range_min"], v["sat_common_range_max"] = SATURATION_FLOW["common_range_pc_per_hour_per_lane"]
v["sat_example_calc"] = 3600 / SATURATION_FLOW["example_headway_s"]        # 饱和流率 = 3600 ÷ 车头时距
assert round(v["sat_example_calc"]) == SATURATION_FLOW["example_rate_veh_per_hour_per_lane"] == 1636

# ============ 三、轨迹与隐私
U = UNIQUE_IN_THE_CROWD
v.update(take("uc", U, "paper", "ref", "checked_on", "users_text", "months", "collection_period", "data_kind",
              "temporal_resolution_hours", "spatial_resolution", "antennas_text", "inhabitants_per_antenna_text",
              "interactions_per_user_per_month", "points_chosen", "points_known_to_attacker_are_exact",
              "estimate_sample_size", "unique_share_p4_lower_bound", "unique_share_p2_lower_bound",
              "max_points_for_all_heavy_users", "heavy_user_threshold_per_month", "coarsened_p4_h5_v5_lower_bound",
              "coarsened_p4_h15_only_lower_bound", "coarsened_p4_v15_only_lower_bound", "beta_formula",
              "beta_intercept", "beta_slope_per_point", "halving_resolution_cost_p4_pct",
              "halving_resolution_cost_p10_pct", "authors_say_likely_underestimates", "single_country_single_operator"))
v["uc_antenna_area_km2_min"], v["uc_antenna_area_km2_max"] = U["antenna_area_km2_range"]
assert UNIQUE_IN_THE_CROWD_CONFLICT["resolved"] is False
v["conflict_uc_h7_v7"] = True
C = CREDIT_CARD_UNICITY
v.update(take("cc", C, "paper", "doi", "ref", "checked_on", "users_text", "months", "shops", "country_text",
              "temporal_resolution_days", "spatial_resolution", "simply_anonymized", "unique_share_p4",
              "price_adds_unicity_pct", "coarsened_h15_v350_price_p4_upper_bound",
              "coarsened_h15_v350_price_p10_lower_bound", "women_odds_ratio_vs_men_text"))
K = K_ANONYMITY
v.update(take("kanon", K, "paper", "ref", "checked_on", "abstract_definition", "definition_3", "defined_on",
              "assumes_holder_can_name_quasi_identifier", "us_population_unique_by_zip_gender_dob_text",
              "us_87pct_is_cited_not_remeasured", "paper_discusses_trajectories"))

# ---------- 法规与条文（每条带 checked_on、此后可能已变）
for key, rec in LAW_RECORDS.items():
    assert rec["may_have_changed_since"] is True and rec["checked_on"] == CHECKED_ON
    v[f"law_{key}_cite"] = rec["article"]
    v[f"law_{key}_text"] = rec["text"]
    v[f"law_{key}_law"] = rec["law"]
    v[f"law_{key}_adopted"] = rec["adopted"]
    if rec["in_force_from"] is not None:          # GDPR 的施行日未核到（NOT_PRINTED.gdpr_application_date）
        v[f"law_{key}_in_force"] = rec["in_force_from"]
v["law_checked_on"] = CHECKED_ON
for k, x in LAW_STRUCTURE_FACTS.items():
    v[f"lawfact_{k}"] = x
v["lawfact_n_records"] = len(LAW_RECORDS)

# ============ 四、预警
W = CMA_WARNING_RULES
v.update({"cma_law": W["law"], "cma_signed": W["signed"], "cma_in_force": W["in_force_from"], "cma_ref": W["ref"],
          "cma_checked_on": W["checked_on"], "cma_local_standards_may_differ": W["local_standards_may_differ"],
          "cma_n_levels": len(W["levels"])})
for lv, (word, color) in W["levels"].items():
    v[f"cma_level_{lv.lower()}_word"], v[f"cma_level_{lv.lower()}_color"] = word, color
for color, d in CMA_RAINSTORM.items():
    if isinstance(d, dict):
        v[f"rain_{color}_window_h"], v[f"rain_{color}_mm"], v[f"rain_{color}_text"] = d["window_h"], d["mm"], d["text"]
v["rain_criteria_are_forecast_or_already_reached"] = CMA_RAINSTORM["criteria_are_forecast_or_already_reached"]
v["rain_levels_count"] = CMA_RAINSTORM["levels_count"]
for color, d in CMA_HEAT.items():
    if isinstance(d, dict):
        v[f"heat_{color}_tmax_c"], v[f"heat_{color}_text"] = d["tmax_c"], d["text"]
        if "days" in d:
            v[f"heat_{color}_days"] = d["days"]
        if "window_h" in d:
            v[f"heat_{color}_window_h"] = d["window_h"]
v["heat_levels_count"] = CMA_HEAT["levels_count"]
# 自查：暴雨四级的数量与等级表一致；红色的雨量门槛是蓝色的 2 倍（同一份办法内部，不是外部比较）
assert v["rain_levels_count"] == v["cma_n_levels"] == 4 and v["rain_red_mm"] == 2 * v["rain_blue_mm"]
assert v["rain_blue_window_h"] > v["rain_yellow_window_h"] > v["rain_orange_window_h"] == v["rain_red_window_h"], \
    "蓝黄橙的统计时段依次缩短：12 → 6 → 3 小时，红色仍是 3 小时"

# NWS：watch / warning 可印；advisory 两处措辞冲突 → 不导出原话
v.update({"nws_source": NWS_DEFINITIONS["source"], "nws_checked_on": NWS_DEFINITIONS["checked_on"],
          "nws_watch": NWS_DEFINITIONS["watch"], "nws_warning": NWS_DEFINITIONS["warning"],
          "nws_watch_warning_cross_checked": NWS_DEFINITIONS["watch_warning_cross_checked_with_wfo_page"]})
assert NWS_DEFINITIONS["advisory"] is None and NWS_ADVISORY_CONFLICT["resolved"] is False
v["conflict_nws_advisory"] = True

FV = FORECAST_VERIFICATION
v.update(take("fv", FV, "source", "checked_on", "pod", "far", "csi", "pofd", "far_question", "pod_question",
              "success_ratio_is_one_minus_far", "far_and_pofd_differ", "pod_can_be_inflated_by_issuing_more_warnings",
              "far_sensitive_to_event_frequency"))
TP = TORNADO_WARNING_METRICS_PAPER
v.update(take("tor", TP, "paper", "ref", "threshold_change_trades_false_alarms_for_misses", "metrics_must_be_read_together",
              "pod_and_far_moved_together_in_2012", "authors_attribute_to_threshold_not_quality"))
v["tor_period_start"], v["tor_period_end"] = TP["period_covered"]

# ============ 五、智慧农业
for kind in ("agricultural_yield", "objective_yield"):
    for k, x in USDA_NASS_SURVEYS[kind].items():
        if x is None:
            continue
        v[f"nass_{kind}_{k}"] = list(x) if isinstance(x, tuple) else x
v["nass_ref"] = USDA_NASS_SURVEYS["ref"]
v["nass_agricultural_yield_sample_size_min"], v["nass_agricultural_yield_sample_size_max"] = \
    USDA_NASS_SURVEYS["agricultural_yield"]["sample_size_range"]
del v["nass_agricultural_yield_sample_size_range"]
v.update(take("cropnet", CROPNET_DATASET, "paper", "ref", "counties", "yield_label_source", "satellite_spatial_resolution_m",
              "satellite_tile_km", "satellite_tile_pixels", "satellite_revisit_days_in_dataset", "weather_grid_km",
              "total_size_gb", "label_is_ground_truth_text"))
v["cropnet_years"] = list(CROPNET_DATASET["years"])
v["cropnet_year_first"], v["cropnet_year_last"] = CROPNET_DATASET["years"]
v["cropnet_crops"] = list(CROPNET_DATASET["crops"])
v["cropnet_n_crops"] = len(CROPNET_DATASET["crops"])
v["cropnet_yield_unit_cotton"] = CROPNET_DATASET["yield_unit"]["cotton"]
v["cropnet_yield_unit_others"] = CROPNET_DATASET["yield_unit"]["others"]
# 自查：瓦片边长 ÷ 瓦片像素数 = 每像素边长（米），对照论文写的 40 米（本书折算，名为 _calc；不是论文的数）
v["cropnet_pixel_m_calc"] = CROPNET_DATASET["satellite_tile_km"] * 1000 / CROPNET_DATASET["satellite_tile_pixels"]
assert abs(v["cropnet_pixel_m_calc"] - CROPNET_DATASET["satellite_spatial_resolution_m"]) < 1, "9 km ÷ 224 像素 ≈ 40.2 米，论文写 40 米"

# 不许有 None：核不到的不导出
assert all(x is not None for x in v.values()), [k for k, x in v.items() if x is None]

# ---------- 摘要（构建日志里看一眼；正文不依赖这些 print）
print(f"核对日 {v['checked_on']}；共导出 {len(v)} 个值")
print(f"METR-LA：{v['metr_la_sensors']} 个传感器、{v['metr_la_start']} 到 {v['metr_la_end']}（{v['metr_la_days_calc']} 天）、"
      f"{v['metr_la_observed_points']:,} 个观测点，若覆盖整段则占满格 {v['metr_la_grid_calc']:,} 点的 {v['metr_la_observed_fraction_calc']:.3f}"
      f"（本书折算，论文没给缺失率）；PEMS-BAY：{v['pems_bay_sensors']} 个传感器，**起止日期与点数论文自相矛盾，不印**")
print(f"划分：DCRNN 论文 训练/验证/测试 = {v['dcrnn_split_train_pct']}/{v['dcrnn_split_val_pct']}/{v['dcrnn_split_test_pct']}（代码按时间顺序切）；"
      f"STSGCN {v['stsgcn_split_train']}:{v['stsgcn_split_val']}:{v['stsgcn_split_test']}；ASTGCN 前 {v['pems08_train_days']} 天训练"
      f"（PEMS08 共 {v['pems08_days_calc']} 天）——同一数据集各篇划分不同，成绩不可比")
print(f"PEMS03/04/07/08 传感器数：{v['pems03_sensors']}/{v['pems04_sensors']}/{v['pems07_sensors']}/{v['pems08_sensors']}；"
      f"PeMSD7：M {v['pemsd7_stations_m']}、L {v['pemsd7_stations_l']} 站，仅工作日")
print(f"PeMS 官方：探测器“{v['caltrans_detectors_text']}”、{v['caltrans_raw_interval_seconds']} 秒原始、{v['caltrans_aggregate_interval_minutes']} 分钟聚合，"
      f"官方 5 分钟文件里就有插补值（带标志位）；论文里各自再插补或排除；历史平均各篇定义不同（DCRNN 按周、ASTGCN 取最近 {v['ha_astgcn_window_slices']} 个时间片）")
print(f"信号灯：服务水平按控制延误（秒/车）A≤{v['los_a_max']}、B≤{v['los_b_max']}、C≤{v['los_c_max']}、D≤{v['los_d_max']}、E≤{v['los_e_max']}、F>{v['los_f_min_exclusive']}；"
      f"Webster：{v['webster_formula']}（{v['webster_valid_only_if']}）；饱和流率 3600÷{v['sat_example_headway_s']} = {v['sat_example_calc']:.0f}（例）")
print(f"隐私：手机轨迹 {v['uc_users_text']}、{v['uc_months']} 个月，4 个点唯一识别比例不低于 {v['uc_unique_share_p4_lower_bound']:.0%}；"
      f"信用卡 {v['cc_users_text']}、{v['cc_months']} 个月 {v['cc_shops']:,} 家店，4 个点 {v['cc_unique_share_p4']:.0%}；“h=7 且 v=7”那一格论文自相矛盾，不印")
print(f"法规：{v['lawfact_n_records']} 条条文（个保法第 26/28/29/30/13/34/55/73 条、人脸识别办法 {v['lawfact_frt_effective']} 施行、GDPR 4(14)/9），"
      f"核对于 {v['law_checked_on']}，此后可能已变")
print(f"预警：气象灾害预警 {v['cma_n_levels']} 级（{v['cma_signed']} 签发）；暴雨 蓝 {v['rain_blue_window_h']}h/{v['rain_blue_mm']}mm、黄 {v['rain_yellow_window_h']}h/{v['rain_yellow_mm']}mm、"
      f"橙 {v['rain_orange_window_h']}h/{v['rain_orange_mm']}mm、红 {v['rain_red_window_h']}h/{v['rain_red_mm']}mm；高温 黄 {v['heat_yellow_tmax_c']}℃×{v['heat_yellow_days']} 天、"
      f"橙 {v['heat_orange_tmax_c']}℃、红 {v['heat_red_tmax_c']}℃；NWS advisory 两处措辞冲突，不印")
print(f"农业：CropNet {v['cropnet_counties']} 个县、{v['cropnet_year_first']}—{v['cropnet_year_last']}、{v['cropnet_n_crops']} 种作物、{v['cropnet_total_size_gb']} GB；"
      f"NASS 农户报告产量调查样本 {v['nass_agricultural_yield_sample_size_min']:,}—{v['nass_agricultural_yield_sample_size_max']:,}（每月，5—11 月）")

print("\n—— 本章不印的数（city_facts.NOT_PRINTED，按名字）——")
for name in NOT_PRINTED:
    print(f"  · {name}")
print("\n—— 来源冲突（只导出 conflict_* 标志，值一个不导）——")
print(f"  · PEMS_BAY_PERIOD_CONFLICT：PEMS-BAY 的起止日期、月数与观测点数论文内部对不上")
print(f"  · UNIQUE_IN_THE_CROWD_CONFLICT：“h = 7 且 v = 7”那一格，正文与图注说法相反")
print(f"  · NWS_ADVISORY_CONFLICT：advisory 的定义两处 NWS 页面措辞不同")
print(f"  · （另）DCRNN 表 1 与表 2 的 1 小时 RMSE 不一致（{DCRNN_TABLE1_MAE['table1_table2_rmse_1h_mismatch']}），两个都不导出")

print("\n—— 导出的全部值（名字 = 值，长文本截断到 60 字，仅供人核对）——")
for k, x in v.items():
    s = repr(x)
    print(f"  {k:48s} {s if len(s) <= 62 else s[:60] + '…'}")

out(**v)

