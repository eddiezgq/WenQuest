"""第 26 章正文里要印的公开数字，一处定义、处处引用。

数据全部来自 `conventions/med_facts.py`（只收监管机构官方页与指南、官方定义文件、
论文正文里的原始值）。这个程序几乎不做计算，只把数交给正文——正文里没有一个手打的数字。

算出来的只有两类，而且都在同一份材料内部：
1. 同一份材料内部的对照（划分加总对总数、两处矛盾的差额、同一数据集里专家复核样本占的份额）；
2. 本书自己的折算，**一律用 `_calc` 结尾的变量名**，在注释里写清算法，能自查的写 assert。

**不算**：任何跨研究、跨数据集的比较（图像数、病人数、F1 谁高谁低一概不比）；
任何“AI 对医生”的比较；FDA 清单的任何分项占比。口径不全的数都在
`med_facts.NOT_PRINTED` 里，正文只说“不印”和“为什么不印”。
"""
from datetime import date

from med_facts import (CHESTXRAY14, CHEXPERT, DIAGNOSTIC_DEFS, FDA_AI_LIST, FDA_PATHWAYS,
                       LABEL_SOURCE, MIMIC_CXR, PCCP, SAMD, SI_TERMINOLOGY_CHANGE, STARD_2015, TERMINOLOGY_CONFLICT,
                       check)
from bookout import out

check()          # 口径断言：错一处就不让构建过去

v = {
    # ---------- 监管清单的口径（26.6 节）
    "fda_list_asof": FDA_AI_LIST["content_current_as_of"],
    "fda_n_columns": FDA_AI_LIST["n_columns"],
    "fda_row_key": FDA_AI_LIST["row_key"],
    "fda_n_prefixes": len(FDA_AI_LIST["submission_prefixes"]),

    # ---------- 清单页的用词与原话（2026-12-21 核到；用词确实改了：行政令 14434 的用词变更，只改名不改实质）
    "fda_page_title": FDA_AI_LIST["page_title"],
    "fda_not_comprehensive_quote": FDA_AI_LIST["not_comprehensive_quote"],
    "fda_identified_by_quote": FDA_AI_LIST["identified_by"],           # 取回的是句子中段（片段），正文要写“片段”
    "fda_identified_by_is_fragment": FDA_AI_LIST["identified_by_is_sentence_fragment"],
    "fda_term_set_source_quote": FDA_AI_LIST["term_set_source_quote"],
    "fda_terminology_change_quote": FDA_AI_LIST["terminology_change_quote"],
    "fda_transition_quote": FDA_AI_LIST["transition_notice_quote"],
    "fda_quotes_checked_on": FDA_AI_LIST["quotes_checked_on"],
    "fda_terms_resolved_on": TERMINOLOGY_CONFLICT["resolved_on"],       # 2026-12-19 提出的用词冲突，这一天解决
    "fda_terms_conflict_raised_on": TERMINOLOGY_CONFLICT["checked_on"],

    # ---------- 行政令 14434 与改称（日期与条号；3(a) 条内容是转述，不是逐字原文）
    "si_eo_number": SI_TERMINOLOGY_CHANGE["eo_number"],
    "si_eo_title": SI_TERMINOLOGY_CHANGE["eo_title"],
    "si_eo_signed": SI_TERMINOLOGY_CHANGE["eo_signed"],
    "si_eo_fr_published": SI_TERMINOLOGY_CHANGE["federal_register_published"],
    "si_eo_fr_volume": SI_TERMINOLOGY_CHANGE["federal_register_volume"],
    "si_eo_section": SI_TERMINOLOGY_CHANGE["eo_section_on_terms"],
    "si_usc_cite": SI_TERMINOLOGY_CHANGE["statutory_definition_cite"],
    "si_is_wording_change_only": SI_TERMINOLOGY_CHANGE["is_wording_change_only"],
    "si_statutes_text_unchanged": SI_TERMINOLOGY_CHANGE["statutes_and_regulations_text_unchanged"],
    "si_fda_applies_from": SI_TERMINOLOGY_CHANGE["fda_applies_from"],
    "si_nist_successor": SI_TERMINOLOGY_CHANGE["nist_rmf_successor"],
    "si_nist_successor_draft_date": SI_TERMINOLOGY_CHANGE["nist_rmf_successor_draft_date"],

    # ---------- 三条通道与 PCCP（26.6 节）
    "k510_quote": FDA_PATHWAYS["k510"]["quote"],
    "k510_cfr": FDA_PATHWAYS["k510"]["cfr"],
    "denovo_quote": FDA_PATHWAYS["de_novo"]["quote"],
    "denovo_no_pred": FDA_PATHWAYS["de_novo"]["no_predicate_quote"],
    "denovo_cfr": FDA_PATHWAYS["de_novo"]["cfr"],
    "denovo_effective": FDA_PATHWAYS["de_novo"]["effective"],
    "pccp_final": PCCP["final_issued"],
    "pccp_reissued": PCCP["reissued"],
    "pccp_def": PCCP["definition_quote"],
    "pccp_purpose": PCCP["purpose_quote"],
    "pccp_retrain": PCCP["retraining_quote"],
    "pccp_statute": PCCP["statute"],

    # ---------- SaMD（26.6 节）
    "samd_doc": SAMD["document"],
    "samd_date": SAMD["date"],
    "samd_def": SAMD["definition_quote"],
    "samd_n_notes": SAMD["n_notes"],

    # ---------- 标签是怎么来的（26.2、26.7 节）——本章最要紧
    "label_chexpert_quote": LABEL_SOURCE["chexpert_quote"],
    "label_chexpert_section": LABEL_SOURCE["chexpert_section_quote"],
    "label_mimic_quote": LABEL_SOURCE["mimic_quote"],
    "label_cxr14_quote": LABEL_SOURCE["cxr14_quote"],
    "label_cxr14_no_gold": LABEL_SOURCE["cxr14_no_gold_quote"],

    # ---------- CheXpert
    "cx_images": CHEXPERT["images"],
    "cx_patients": CHEXPERT["patients"],
    "cx_obs": CHEXPERT["observations"],
    "cx_hospital": CHEXPERT["hospital"],
    "cx_start": CHEXPERT["period"][0],
    "cx_end": CHEXPERT["period"][1],
    "cx_val_studies": CHEXPERT["val_studies"],
    "cx_val_readers": CHEXPERT["val_readers"],
    "cx_test_studies": CHEXPERT["test_studies"],
    "cx_test_readers": CHEXPERT["test_readers_total"],
    "cx_truth_readers": CHEXPERT["test_truth_readers"],

    # ---------- MIMIC-CXR
    "mi_images": MIMIC_CXR["images"],
    "mi_studies": MIMIC_CXR["studies_nature"],
    "mi_studies_arxiv": MIMIC_CXR["studies_arxiv_abstract"],
    "mi_patients": MIMIC_CXR["patients"],
    "mi_labels": MIMIC_CXR["labels"],
    "mi_hospital": MIMIC_CXR["hospital"],
    "mi_start": MIMIC_CXR["period"][0],
    "mi_end": MIMIC_CXR["period"][1],
    "mi_train_images": MIMIC_CXR["train"]["images"],
    "mi_valid_images": MIMIC_CXR["valid"]["images"],
    "mi_test_images": MIMIC_CXR["test"]["images"],
    "mi_train_patients": MIMIC_CXR["train"]["patients"],
    "mi_valid_patients": MIMIC_CXR["valid"]["patients"],
    "mi_test_patients": MIMIC_CXR["test"]["patients"],
    "mi_checked_reports": MIMIC_CXR["labeler_check_reports"],
    "mi_phi_images": 6_900,      # 人工复核 6,900 张是查隐私信息，不是查诊断标签

    # ---------- ChestX-ray14（论文版本）
    "cr_images": CHESTXRAY14["images_paper"],
    "cr_patients": CHESTXRAY14["patients_paper"],
    "cr_y0": CHESTXRAY14["years"][0],
    "cr_y1": CHESTXRAY14["years"][1],
    "cr_labels_paper": CHESTXRAY14["labels_paper"],
    "cr_qc_reports": CHESTXRAY14["qc_reports"],
    "cr_qc_p": CHESTXRAY14["qc_precision"],
    "cr_qc_r": CHESTXRAY14["qc_recall"],
    "cr_qc_f1": CHESTXRAY14["qc_f1"],
    "cr_bbox_images": CHESTXRAY14["bbox_images"],
    "cr_bbox_instances": CHESTXRAY14["bbox_instances"],

    # ---------- 诊断指标定义（26.1 节）
    "def_sens": DIAGNOSTIC_DEFS["sensitivity"],
    "def_spec": DIAGNOSTIC_DEFS["specificity"],
    "def_ppv": DIAGNOSTIC_DEFS["ppv"],
    "def_npv": DIAGNOSTIC_DEFS["npv"],
    "ab_prev_quote": DIAGNOSTIC_DEFS["ab_prevalence_quote"],
    "ab_sens": DIAGNOSTIC_DEFS["ab_example"]["sens"],
    "ab_spec": DIAGNOSTIC_DEFS["ab_example"]["spec"],
    "ab_prev_study": DIAGNOSTIC_DEFS["ab_example"]["prev_study"],
    "ab_prev_alt": DIAGNOSTIC_DEFS["ab_example"]["prev_alt"],
    "ab_ppv_alt": DIAGNOSTIC_DEFS["ab_example"]["ppv_alt"],
    "ab_npv_alt": DIAGNOSTIC_DEFS["ab_example"]["npv_alt"],
    "stard_n_items": len(STARD_2015["items"]),
    "stard_item_acc": STARD_2015["items"]["24"],
}

# ---------- 同一份材料内部的对照
# MIMIC-CXR：训练+验证+测试三份加总，应当等于总数；摘要里另一个研究数对不上
v["mi_split_images_calc"] = v["mi_train_images"] + v["mi_valid_images"] + v["mi_test_images"]
v["mi_split_patients_calc"] = v["mi_train_patients"] + v["mi_valid_patients"] + v["mi_test_patients"]
v["mi_split_studies_calc"] = (MIMIC_CXR["train"]["studies"] + MIMIC_CXR["valid"]["studies"]
                              + MIMIC_CXR["test"]["studies"])
assert v["mi_split_images_calc"] == v["mi_images"]
assert v["mi_split_patients_calc"] == v["mi_patients"]
assert v["mi_split_studies_calc"] == v["mi_studies"], "划分加总支持 Nature 的 227,835，不是 arXiv 摘要的 227,827"
v["mi_studies_gap_calc"] = v["mi_studies"] - v["mi_studies_arxiv"]       # 同一数据集两处写法差 8 项研究
assert v["mi_studies_gap_calc"] == 8

# 同一数据集内：专家复核过的样本占多大份额（算法：专家集病人数 ÷ 总病人数；
# 验证集与测试集分别抽样，病人可能有重叠，所以这是**上界**）
v["cx_expert_patients_calc"] = CHEXPERT["val_patients"] + CHEXPERT["test_patients"]
v["cx_expert_pct_calc"] = 100.0 * v["cx_expert_patients_calc"] / CHEXPERT["patients"]
assert v["cx_expert_pct_calc"] < 1.1

# 同一数据集内：对标签抽取器做过人工核对的报告占多少份（算法：687 ÷ 227,835；
# 这 687 份是随机还是分层抽的、抽自哪个集，本卡未核到，所以只当数量级看）
v["mi_checked_pct_calc"] = 100.0 * v["mi_checked_reports"] / v["mi_studies"]
assert v["mi_checked_pct_calc"] < 0.31

# 同一数据集内：有手工框的图占全集多少（算法：983 ÷ 108,948；论文版本）
v["cr_bbox_pct_calc"] = 100.0 * v["cr_bbox_images"] / v["cr_images"]
assert v["cr_bbox_pct_calc"] < 1.0

# 同一数据集内：平均每个病人多少张图（算法：图像数 ÷ 病人数）。
# 一个病人的多张图彼此相关——划分必须按病人分，不能按图像分（这是后面实验要用的口径）
v["cx_img_per_pat_calc"] = CHEXPERT["images"] / CHEXPERT["patients"]
v["mi_img_per_pat_calc"] = MIMIC_CXR["images"] / MIMIC_CXR["patients"]
v["cr_img_per_pat_calc"] = CHESTXRAY14["images_paper"] / CHESTXRAY14["patients_paper"]
# 不比较三者谁多谁少，只各自说明“一个病人不止一张”
assert min(v["cx_img_per_pat_calc"], v["mi_img_per_pat_calc"], v["cr_img_per_pat_calc"]) > 1.0

# PCCP 最终版 2024-12-04 到再次发布 2025-08-18 的间隔（算法：两个日期相减）
v["pccp_gap_days_calc"] = (date.fromisoformat(PCCP["reissued"])
                           - date.fromisoformat(PCCP["final_issued"])).days
assert v["pccp_gap_days_calc"] == 257

# Altman & Bland 的肝扫描例子：由灵敏度、特异度、患病率自己算 PPV 与 NPV，核对原文给的 0.45 与 0.95
# 算法（贝叶斯，每单位人群）：
#   TP = prev·sens；FN = prev·(1-sens)；TN = (1-prev)·spec；FP = (1-prev)·(1-spec)
#   PPV = TP/(TP+FP)；NPV = TN/(TN+FN)
_prev, _se, _sp = v["ab_prev_alt"], v["ab_sens"], v["ab_spec"]
_tp, _fn = _prev * _se, _prev * (1 - _se)
_tn, _fp = (1 - _prev) * _sp, (1 - _prev) * (1 - _sp)
v["ab_ppv_calc"] = _tp / (_tp + _fp)
v["ab_npv_calc"] = _tn / (_tn + _fn)
assert abs(v["ab_ppv_calc"] - v["ab_ppv_alt"]) < 0.01, "原文 0.45"
assert abs(v["ab_npv_calc"] - v["ab_npv_alt"]) < 0.01, "原文 0.95"
# 同一份例子里患病率从 0.75 到 0.25，灵敏度特异度没变，PPV 变了多少
_prev0 = v["ab_prev_study"]
_ppv0 = (_prev0 * _se) / (_prev0 * _se + (1 - _prev0) * (1 - _sp))
v["ab_ppv_study_calc"] = _ppv0
assert v["ab_ppv_study_calc"] > v["ab_ppv_calc"], "同一个检测，患病率降低，阳性预测值下降"

print(f"监管清单：页面内容截至 {v['fda_list_asof']}；页面标题现为“{v['fda_page_title']}”——用词确实改了："
      f"行政令 {v['si_eo_number']}（{v['si_eo_signed']} 签署，{v['si_eo_fr_published']} 刊于联邦公报）第 {v['si_eo_section']} 条，"
      f"只改名不改实质，FDA 自 {v['si_fda_applies_from']} 起照此执行；{v['fda_terms_conflict_raised_on']} 提出的用词冲突已于 "
      f"{v['fda_terms_resolved_on']} 解决；识别靠摘要里的关键词（句子片段）、官方自称不完整、计数单位官方未写；"
      f"总台数仍未核到、不印；表有 {v['fda_n_columns']} 列、以提交号为行")
print(f"  通道：510(k) 要有对比器械（{v['k510_cfr']}），De Novo 没有（{v['denovo_cfr']}，"
      f"{v['denovo_effective']} 起施行）；PCCP 指南 {v['pccp_final']} 定稿、{v['pccp_reissued']} 再发布")
print(f"  SaMD：{v['samd_doc']}（{v['samd_date']}），{v['samd_n_notes']} 条 Notes")
print(f"**标签怎么来的**：三个数据集的标签都是工具从放射报告里抽的，不是逐张读片；"
      f"ChestX-ray14 作者自己写“{v['label_cxr14_no_gold']}”")
print(f"CheXpert：{v['cx_images']:,} 张 / {v['cx_patients']:,} 人，{v['cx_hospital']} 一家，"
      f"{v['cx_start']} 到 {v['cx_end']}；专家集只有验证 {v['cx_val_studies']} 例 + 测试 "
      f"{v['cx_test_studies']} 例（病人不超过全体的 {v['cx_expert_pct_calc']:.2f}%，本书折算）")
print(f"MIMIC-CXR：{v['mi_images']:,} 张 / {v['mi_patients']:,} 人；研究数 {v['mi_studies']:,}"
      f"（摘要另一处写 {v['mi_studies_arxiv']:,}，差 {v['mi_studies_gap_calc']}，划分加总支持前者）；"
      f"人工核过标签抽取的只有 {v['mi_checked_reports']} 份报告（约 {v['mi_checked_pct_calc']:.2f}%）；"
      f"6,900 张人工复核查的是隐私信息")
print(f"ChestX-ray14（论文版）：{v['cr_images']:,} 张 / {v['cr_patients']:,} 人，{v['cr_y0']}—{v['cr_y1']}；"
      f"手工框 {v['cr_bbox_images']} 张（{v['cr_bbox_pct_calc']:.2f}%）；下载版规模未核到")
print(f"阳性预测值：Altman & Bland 例子灵敏度 {v['ab_sens']}、特异度 {v['ab_spec']}，"
      f"患病率 {v['ab_prev_study']} 时 PPV 约 {v['ab_ppv_study_calc']:.2f}，"
      f"降到 {v['ab_prev_alt']} 时 PPV 约 {v['ab_ppv_calc']:.2f}（原文 {v['ab_ppv_alt']}）")

out(**v)
