"""第 29 章（智慧教育）正文里要印的公开数字与官方口径，一处定义、处处引用。

数据全部来自 `conventions/edu_facts.py`（只收论文正文、官方数据集说明/README、官方法规与政府文件的原始值）。
这个程序几乎不做计算，只把数交给正文——正文里没有一个手打的数。

【正文哪些话要用这里的数】
  29.2 知识追踪
    * 数据集“标注是怎么来的”：ASSISTments（用了提示就记错、连对 3 题算掌握、一题可带多个技能标签）、
      EdNet（作答由系统记录、技能标签由专家标，各层规模按层分别印）——变量 `assist_*`、`ednet_*`；
    * ASSISTments 2009–2010 的重复行：525,535 行里有 123,778 行重复、占 23.6%（`dup_*`），及三个问题的名目；
    * 贝叶斯知识追踪的四个参数与约束（`bkt_*`，是 van de Sande 2013 的复述，不是原论文）；
    * 深度知识追踪论文自报的评测口径（`dkt_*`）与后续复现的口径、原话（`xiong_*`、`khajah_*`、`pykt_*`）。
  29.3—29.5 学生数据与法规
    * 美国 FERPA（`ferpa_*`）、中国《个人信息保护法》第 28/29/31/73/74 条（`pipl_*`）、
      “人工智能+教育”行动计划（`moe_plan_*`）——每条都带核对日期，正文一律写“截至核对日，此后可能已变”。
  29.6 AI 写作检测
    * OpenAI 自己下线自己的检测器（`oai_*`）：自报 26% / 9%、下线日期与原话；
    * 梁等 2023 年对七个检测器的评测（`liang_*`）：只是 2023 年上半年的版本，不代表现在的工具。
  29.7 评分一致性
    * kappa 公式与定义、加权 kappa 的权重（`kappa_*`、`wkappa_*`）、A&P 的“黑魔法”一句、95%/5% 的例子。

【算出来的只有三类，都标 `_calc`，能自查的写了 assert】
  1. 重复行占比 = 重复行数 ÷ 总行数（与论文印的 23.6% 对一下）；
  2. 梁等论文里“全票判为 AI”“至少一个判为 AI”占 91 篇的比例（与论文印的对一下）；
  3. 95%/5% 例子的随机一致率 = 0.95² + 0.05²。
  日期一律原样交给正文，**不算“距今多少天”**（会随时间变）。

【核不到、所以正文不印的数】在 `edu_facts.NOT_PRINTED` 里，本程序运行时按名字逐条列出；
【两个来源打架的】在 `edu_facts.SOURCE_CONFLICTS` 里，**冲突的那个值本程序一个都不导出**，只导出 `conflict_*` 布尔，
  正文据此写“两处记载不一致，本书不印”。冲突涉及：ASSISTments 的学生数、行数、技能数，Xiong 的记录数，
  EdNet 的标题规模（KT1 与 KT4 的交互数不导出），Landis & Koch 分级表，Corbett & Anderson 的年份，Turnitin 的数。
  **唯一的例外**：`dup_rows_total`（525,535）与 `dup_rows`（123,778）——`SOURCE_CONFLICTS` 里 assistments_record_counts 一条的处理意见
  明确写“正文只印 525,535 行里有 123,778 行重复（23.6%）”，这是 Xiong 对自己拿到的那份原始文件的计数，不是跨来源比较；
  学生数 4,217/15,931、技能数 124/123、去重后行数 401,757/346,860/328,29x 一概不导出。
"""
from edu_facts import (ASSISTMENTS_2009_DUPLICATION, ASSISTMENTS_OFFICIAL, BKT, CHECKED_ON, DKT_PAPER,
                       EDNET, EDNET_INTERNAL_INCONSISTENCIES, FERPA, JUNYI, KAPPA, KT_REPLICATIONS,
                       LANDIS_KOCH_1977, LIANG_2023_DETECTORS, MOE_ACTION_PLAN_2026, MOE_GENAI_GUIDE_2025,
                       NOT_PRINTED, OPENAI_AI_CLASSIFIER, PIPL, SOURCE_CONFLICTS, TURNITIN, WEIGHTED_KAPPA,
                       check)
from bookout import out

check()          # 口径断言：错一处就不让构建过去


def take(prefix, src, *keys):
    """把 src[key] 以 `前缀_key` 的名字取出来；取到 None 直接报错（核不到的不许导出）。"""
    r = {}
    for k in keys:
        assert src[k] is not None, f"{prefix}_{k}: 事实模块里是 None（核不到），不许导出"
        r[f"{prefix}_{k}"] = src[k]
    return r


v = {"checked_on": CHECKED_ON}

# ---------- 29.2 ASSISTments 官方数据页（官方页本身不给任何条数）
SB = ASSISTMENTS_OFFICIAL["skill_builder_2009_2010"]
v.update({
    "assist_sb_year": SB["school_year"], "assist_mastery_n": SB["mastery_n_normally"],
    "assist_mastery_rule": SB["mastery_rule"], "assist_hint_marked_incorrect": SB["hint_use_marked_incorrect"],
    "assist_immediate_feedback": SB["immediate_feedback"],
    "assist_multi_skill_tags": SB["multiple_skill_tags_per_question_possible"],
    "assist_multi_skill_rows_in_original": SB["multi_skill_rows_in_original_file"],
    "assist_dup_acknowledged_by_owner": SB["duplicated_records_acknowledged_on_official_page"],
    "assist_corrected_file_exists": SB["corrected_file_exists"],
    "assist_corrected_one_row_per": SB["corrected_file_one_row_per"],
    "assist_action_level_available": SB["action_level_sequence_available"],
    "assist_tagging_statement_xiong": SB["tagging_statement_from_xiong2016"],
    "assist_1213_year": ASSISTMENTS_OFFICIAL["school_data_2012_13_with_affect"]["school_year"],
    "assist_1213_affect_is_detector_prediction":
        ASSISTMENTS_OFFICIAL["school_data_2012_13_with_affect"]["affect_columns_are_detector_predictions"],
    "assist_2015_skill_builders": ASSISTMENTS_OFFICIAL["skill_builder_2015"]["skill_builders_included"],
    "assist_2015_selection_rule": ASSISTMENTS_OFFICIAL["skill_builder_2015"]["selection_rule"],
})

# ---------- 29.2 ASSISTments 2009–2010 的重复行（Xiong 等 2016 §4.1.1）
D = ASSISTMENTS_2009_DUPLICATION
v.update({
    "dup_rows_total": D["rows_original_file"], "dup_rows": D["duplicate_rows"],
    "dup_share_pct_reported": D["duplicate_share_pct_reported"],
    "dup_differ_in": list(D["duplicates_differ_only_in"]),
    "dup_acknowledged_by_owner": D["acknowledged_by_data_owner"],
    "dup_multi_skill_repeats_sequences": D["multi_skill_tag_repeats_sequences"],
    "dup_xiong_split": D["xiong_split"],
    "dup_issues": list(D["three_issues"]), "dup_n_issues": len(D["three_issues"]),
})
# 自查：重复行 ÷ 总行数，保留一位小数应与论文印的 23.6 一致
v["dup_share_pct_calc"] = D["duplicate_rows"] / D["rows_original_file"] * 100
assert round(v["dup_share_pct_calc"], 1) == D["duplicate_share_pct_reported"]

# ---------- 29.2 EdNet（按层分别印；README 的“文件数”＝学生数）
# KT1 与 KT4 的交互数在论文内部有不一致，**不导出**（见 conflict_ednet_*）；学生数与起始日期各层一致，可印
LV = EDNET["levels"]
for k in ("KT1", "KT2", "KT3", "KT4"):
    n = k.lower()
    v[f"ednet_{n}_students"] = LV[k]["students"]
    v[f"ednet_{n}_since"] = LV[k]["since"]
    v[f"ednet_{n}_kind"] = LV[k]["kind"]
    v[f"ednet_{n}_period_paper"] = LV[k]["collecting_period_paper"]
v["ednet_kt2_interactions"] = LV["KT2"]["interactions"]
v["ednet_kt3_interactions"] = LV["KT3"]["interactions"]
v.update(take("ednet", EDNET, "platform", "questions", "lectures", "tags_kt1_kt2", "tags_kt3_kt4",
              "timestamps_shifted_for_security", "answer_recorded_by_system", "correct_answer_in_content_table",
              "skill_tags_expert_annotated", "tags_per_question_varies"))
v["ednet_correctness_derived_by_book"] = EDNET["correctness_derived_by_book"]       # 本书推断，不是官方原话
v["ednet_n_levels"] = len(LV)
v["ednet_headline_mixes_levels"] = EDNET_INTERNAL_INCONSISTENCIES["headline_mixes_levels"]

# ---------- 29.2 Junyi：官方说明没取到，一个数都不导出，只导出“没取到”这件事
v["junyi_official_obtained"] = JUNYI["official_description_obtained"]
assert v["junyi_official_obtained"] is False

# ---------- 29.2 贝叶斯知识追踪（van de Sande 2013 的复述）
R = BKT["restatement"]
v.update({
    "bkt_original": BKT["original_paper"], "bkt_restatement_source": R["source"],
    "bkt_p_l0": R["P_L0"], "bkt_p_g": R["P_G"], "bkt_p_s": R["P_S"], "bkt_p_t": R["P_T"],
    "bkt_pt_constant": R["P_T_constant_over_time"], "bkt_no_forgetting": R["no_forgetting"],
    "bkt_correct_formula": R["correct_prob_formula"], "bkt_param_constraint": R["valid_param_constraint"],
    "bkt_baker_constraint": list(R["stronger_constraint_baker2008_via_vds"]),
    "bkt_identifiability_problem": R["identifiability_problem_noted"],
    "bkt_original_text_obtained": BKT["original_text_obtained"],
})

# ---------- 29.2 深度知识追踪论文自报的评测口径（不导出任何 AUC 数值）
v.update(take("dkt", DKT_PAPER, "paper", "metric", "validation", "assistments_dataset_stated",
              "paper_table_calls_dkt", "readme_checked_on"))
v["dkt_baselines"] = list(DKT_PAPER["baselines_reported"])
v["dkt_auc_procedure_described"] = DKT_PAPER["auc_computation_described_in_paper"]
v["dkt_code_has_lstm"] = DKT_PAPER["released_code_has_lstm_as_of_readme_checked"]

# ---------- 29.2 后续复现与质疑：只导出口径与原话
X, K, P = KT_REPLICATIONS["xiong2016"], KT_REPLICATIONS["khajah2016"], KT_REPLICATIONS["pykt2022"]
v.update(take("xiong", X, "paper", "claim_quote", "cause_quote", "split", "lua_dkt_uses_regular_rnn_nodes"))
v.update(take("khajah", K, "paper", "assistments_split", "discarded_students_with_single_trial",
              "auc_pooled_over_all_trials", "per_skill_averaged_auc_is_a_different_procedure",
              "conclusion_quote", "footnote3_quote", "authors_attribute_part_of_reported_gap_to_auc_procedure"))
v.update(take("pykt", P, "paper", "split", "split_unit", "min_sequence_length", "reported_results_diverge_quote",
              "label_leakage_cause", "label_leakage_quote", "preprocessing_rarely_described_quote"))
for ds, val in P["avg_kcs_per_question"].items():            # 论文自己的“平均每题 KC 数”，同一论文内
    v[f"pykt_avg_kcs_{ds.lower()}"] = val

# ---------- 29.3 FERPA（美国联邦）：每条带 checked_on，此后可能已变
F = FERPA
v.update({
    "ferpa_checked_on": F["statute"]["checked_on"],
    "ferpa_statute_cite": F["statute"]["cite"], "ferpa_statute_edition": F["statute"]["edition"],
    "ferpa_education_records_text": F["statute"]["education_records_text"],
    "ferpa_99_3_cite": F["reg_education_records"]["cite"], "ferpa_99_3_text": F["reg_education_records"]["text"],
    "ferpa_pii_cite": F["reg_education_records"]["pii_cite"], "ferpa_pii_clause_f": F["reg_education_records"]["pii_clause_f"],
    "ferpa_ecfr_as_of": F["reg_education_records"]["ecfr_title34_up_to_date_as_of"],
    "ferpa_99_3_last_amended": F["reg_education_records"]["section_last_substantive_amendment"],
    "ferpa_official_cite": F["reg_school_official_exception"]["cite"],
    "ferpa_official_text_a": F["reg_school_official_exception"]["text_a"],
    "ferpa_official_text_b": F["reg_school_official_exception"]["text_b"],
    "ferpa_official_n_conditions": F["reg_school_official_exception"]["three_conditions"],
    "ferpa_deid_cite": F["reg_deidentified"]["cite"], "ferpa_deid_text": F["reg_deidentified"]["text"],
    "ferpa_consent_cite": F["reg_consent_default"]["cite"], "ferpa_consent_text": F["reg_consent_default"]["text"],
    "ferpa_eligible_cite": F["reg_eligible_student"]["cite"], "ferpa_eligible_text": F["reg_eligible_student"]["text"],
    "ferpa_scope_99_1_read": F["scope_99_1_read"],
})

# ---------- 29.3 个人信息保护法（原文条文，核对日见 pipl_checked_on）
v.update({
    "pipl_law": PIPL["law"], "pipl_passed": PIPL["passed"], "pipl_effective": PIPL["effective"],
    "pipl_host": PIPL["host"], "pipl_checked_on": PIPL["checked_on"],
    "pipl_art_28_text": PIPL["art_28_sensitive"], "pipl_art_28_para2": PIPL["art_28_para2"],
    "pipl_art_29_text": PIPL["art_29_separate_consent"],
    "pipl_art_31_para1": PIPL["art_31_para1"], "pipl_art_31_para2": PIPL["art_31_para2"],
    "pipl_art_73_automated_decision": PIPL["art_73_automated_decision_def"],
    "pipl_age_threshold": PIPL["age_threshold"], "pipl_age_is_under": PIPL["age_threshold_is_under"],
    "pipl_n_articles_checked": len(PIPL["art_nums_checked"]),
})

# ---------- 29.3 教育部等五部门“人工智能+教育”行动计划
M = MOE_ACTION_PLAN_2026
v.update({
    "moe_plan_title": M["title"], "moe_plan_doc_no": M["doc_no"], "moe_plan_date": M["date"],
    "moe_plan_n_issuers": len(M["issued_by"]), "moe_plan_issuers": list(M["issued_by"]),
    "moe_plan_target_year": M["target_year"], "moe_plan_has_quantified_targets": M["contains_quantified_targets"],
    "moe_plan_checked_on": M["checked_on"], "moe_plan_host": M["host"],
    "moe_plan_item_7": M["item_7_grading"], "moe_plan_item_8": M["item_8_assessment"],
    "moe_plan_item_12": M["item_12_profiling"], "moe_plan_item_16": M["item_16_safety"],
    "moe_plan_item_16_eval": M["item_16_eval_standard"],
})
assert v["moe_plan_n_issuers"] == 5, "五部门联合印发"

# ---------- 29.6 OpenAI 自己下线自己的 AI 写作检测器（厂商自报，只当“连它自己都说不可靠”引）
O = OPENAI_AI_CLASSIFIER
v.update(take("oai", O, "title", "published", "checked_on", "self_reported_true_positive_pct",
              "self_reported_false_positive_pct", "evaluation_set", "web_app_threshold_tuned_for_low_fpr",
              "opening_admission", "primary_tool_warning", "short_text_warning", "short_text_threshold_chars",
              "confident_wrong_quote", "language_quote", "evasion_quote", "training_quote",
              "discontinued_quote", "discontinued_on", "discontinued_notice_is_added_to_original_post"))
v["oai_vendor_self_report"] = O["vendor_self_report"]

# ---------- 29.6 梁等 2023：七个检测器对非母语英语写作者（只是 2023 年上半年的版本）
L = LIANG_2023_DETECTORS
v.update(take("liang", L, "paper", "n_detectors", "toefl_essays", "toefl_source", "us_8th_grade_essays",
              "us_8th_grade_source", "average_false_positive_rate_toefl_pct", "unanimously_flagged_toefl_n",
              "unanimously_flagged_toefl_pct", "flagged_by_at_least_one_toefl_n", "flagged_by_at_least_one_toefl_pct",
              "us_8th_grade_quote", "caution_quote", "perplexity_explanation_quote", "small_single_source_corpus",
              "tools_evaluated_are_early_2023_versions"))
v["liang_unanimous_pct_calc"] = L["unanimously_flagged_toefl_n"] / L["toefl_essays"] * 100
v["liang_at_least_one_pct_calc"] = L["flagged_by_at_least_one_toefl_n"] / L["toefl_essays"] * 100
assert round(v["liang_unanimous_pct_calc"], 2) == L["unanimously_flagged_toefl_pct"]
assert round(v["liang_at_least_one_pct_calc"], 2) == L["flagged_by_at_least_one_toefl_pct"]

# ---------- 29.7 一致性指标
v.update({
    "kappa_formula": KAPPA["formula"], "kappa_po_def": KAPPA["po_def"], "kappa_pe_def": KAPPA["pe_def_kappa"],
    "kappa_zero_means_chance": KAPPA["zero_means_chance_agreement"], "kappa_can_be_negative": KAPPA["can_be_negative"],
    "kappa_percent_agreement_flaw_quote": KAPPA["percent_agreement_flaw_quote"],
    "kappa_formula_source_1": KAPPA["formula_sources"][0], "kappa_formula_source_2": KAPPA["formula_sources"][1],
    "kappa_ex_p_statement": KAPPA["percent_agreement_example"]["p_statement"],
    "kappa_ex_p_inforequest": KAPPA["percent_agreement_example"]["p_inforequest"],
    "kappa_ex_chance_agreement_paper": KAPPA["percent_agreement_example"]["chance_agreement"],
    "kappa_ex_source": KAPPA["percent_agreement_example"]["source"],
})
# 自算：随机一致率 = 0.95² + 0.05²
v["kappa_ex_chance_agreement_calc"] = v["kappa_ex_p_statement"] ** 2 + v["kappa_ex_p_inforequest"] ** 2
assert abs(v["kappa_ex_chance_agreement_calc"] - v["kappa_ex_chance_agreement_paper"]) < 1e-9
v.update({
    "wkappa_cohen_1968": WEIGHTED_KAPPA["cohen_1968"], "wkappa_weights_free_choice": WEIGHTED_KAPPA["weights_are_a_free_choice"],
    "wkappa_form": WEIGHTED_KAPPA["form_disagreement"], "wkappa_linear": WEIGHTED_KAPPA["linear_weight"],
    "wkappa_quadratic": WEIGHTED_KAPPA["quadratic_weight"], "wkappa_weight_source": WEIGHTED_KAPPA["weight_source"],
    "wkappa_qwk_is_quadratic": WEIGHTED_KAPPA["qwk_is_quadratic_weighted_kappa"],
    "wkappa_limitations": list(WEIGHTED_KAPPA["qwk_limitations_listed_by_doewes"]),
    "wkappa_n_limitations": len(WEIGHTED_KAPPA["qwk_limitations_listed_by_doewes"]),
    "wkappa_doewes_conclusion_quote": WEIGHTED_KAPPA["doewes_conclusion_quote"],
    "wkappa_doewes_dataset": WEIGHTED_KAPPA["doewes_dataset"],
    "wkappa_depends_on_rating_scale": WEIGHTED_KAPPA["kappa_depends_on_rating_scale"],
    "lk_ap_black_art_quote": LANDIS_KOCH_1977["ap2008_black_art_quote"],
    "lk_ap_no_universal_threshold_quote": LANDIS_KOCH_1977["ap2008_no_universal_threshold_for_weighted_quote"],
    "lk_doewes_no_universal_value_quote": LANDIS_KOCH_1977["doewes_no_universal_value_quote"],
    "lk_paper": LANDIS_KOCH_1977["paper"],
})

# ---------- 来源冲突：只导出“有冲突”这件事，冲突的值一个都不导出
for name, flag in (("assistments_student_count", "assist_students"), ("assistments_record_counts", "assist_rows"),
                   ("assistments_skill_count", "assist_skills"), ("xiong_off_by_one", "xiong_records"),
                   ("ednet_headline", "ednet_headline"), ("landis_koch_table", "landis_koch_table"),
                   ("corbett_anderson_year", "bkt_year"), ("turnitin_numbers", "turnitin")):
    assert SOURCE_CONFLICTS[name]["resolved"] is False
    v[f"conflict_{flag}"] = True
v["conflict_ednet_kt1_kt4_interactions"] = True        # KT1：表 95,293,926 对正文 95,294,926；KT4：摘要 131,417,236 对正文 131,441,538
v["n_source_conflicts"] = len(SOURCE_CONFLICTS)
assert v["n_source_conflicts"] == 8

# 不许有 None：核不到的不导出
assert all(x is not None for x in v.values()), [k for k, x in v.items() if x is None]
# 不许夹带 AUC 数值或厂商/地方自报效果
assert not any("auc" in k and isinstance(x, (int, float)) and not isinstance(x, bool) for k, x in v.items())

# ---------- 摘要（构建日志里看一眼；正文不依赖这些 print）
print(f"核对日 {v['checked_on']}；共导出 {len(v)} 个值")
print(f"ASSISTments 2009–2010：官方页不给条数；一题答对以“没用提示”为前提（用提示记错）、连对 {v['assist_mastery_n']} 题算掌握；"
      f"Xiong 2016 数出 {v['dup_rows_total']:,} 行里有 {v['dup_rows']:,} 行重复（{v['dup_share_pct_reported']}%，自算 {v['dup_share_pct_calc']:.2f}%），"
      f"数据方在官网承认；学生数/行数/技能数各来源不一致，本章不印")
print(f"EdNet：Santa；KT1 {v['ednet_kt1_students']:,} 人（自 {v['ednet_kt1_since']}）、KT2 {v['ednet_kt2_students']:,}（{v['ednet_kt2_interactions']:,} 次）、"
      f"KT3 {v['ednet_kt3_students']:,}（{v['ednet_kt3_interactions']:,} 次）、KT4 {v['ednet_kt4_students']:,}；{v['ednet_questions']:,} 题、{v['ednet_lectures']:,} 讲；"
      f"技能标签由专家标（过程没写）；标题规模混层、KT1/KT4 交互数不印")
print(f"知识追踪口径：DKT 论文用 {v['dkt_metric']}、{v['dkt_validation']}，没有描述 AUC 怎么算；复现各家划分与 AUC 算法不同，本章不比较任何 AUC")
print(f"法规：FERPA {v['ferpa_statute_cite']}（{v['ferpa_statute_edition']}）、{v['ferpa_99_3_cite']}；个保法 {v['pipl_passed']} 通过、{v['pipl_effective']} 施行，"
      f"不满 {v['pipl_age_threshold']} 周岁；{v['moe_plan_title']}（{v['moe_plan_doc_no']}，{v['moe_plan_date']}，{v['moe_plan_n_issuers']} 部门，无量化指标）；均核对于 {v['ferpa_checked_on']}")
print(f"AI 写作检测：OpenAI 自报 {v['oai_self_reported_true_positive_pct']}% 识别 / {v['oai_self_reported_false_positive_pct']}% 误判，"
      f"{v['oai_discontinued_on']} 下线；梁等 2023：{v['liang_n_detectors']} 个检测器、"
      f"{v['liang_toefl_essays']} 篇 TOEFL 作文平均误判 {v['liang_average_false_positive_rate_toefl_pct']}%，"
      f"{v['liang_unanimously_flagged_toefl_n']} 篇（{v['liang_unanimous_pct_calc']:.2f}%）七个全判为 AI，{v['liang_flagged_by_at_least_one_toefl_n']} 篇（{v['liang_at_least_one_pct_calc']:.2f}%）至少一个判为 AI")
print(f"一致性：{v['kappa_formula']}；95%/5% 的例子随机一致率 {v['kappa_ex_chance_agreement_calc']:.3f}；加权 kappa 列了 {v['wkappa_n_limitations']} 条局限")

print("\n—— 本章不印的数（edu_facts.NOT_PRINTED，按名字）——")
for name in NOT_PRINTED:
    print(f"  · {name}")
print("\n—— 来源冲突（edu_facts.SOURCE_CONFLICTS，只导出 conflict_* 标志，值一个不导）——")
for name, c in SOURCE_CONFLICTS.items():
    print(f"  · {name}：{c['what']}")
print(f"  · （另）EdNet KT1/KT4 交互数的内部不一致，见 EDNET_INTERNAL_INCONSISTENCIES")
print("\n—— 本章不印的另外几项（模块里标了不可印）——")
print(f"  · MOE_GENAI_GUIDE_2025（转载站文字，printable={MOE_GENAI_GUIDE_2025['printable']}）")
print(f"  · TURNITIN（逐字原话未取到，printable={TURNITIN['printable']}）")
print(f"  · JUNYI（官方说明未取到）")

print("\n—— 导出的全部值（名字 = 值，长文本截断到 60 字，仅供人核对）——")
for k, x in v.items():
    s = repr(x)
    print(f"  {k:48s} {s if len(s) <= 62 else s[:60] + '…'}")

out(**v)
