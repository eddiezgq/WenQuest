"""第 26 章（医疗健康）要印的公开数字与官方口径，一处定义、处处引用。

出处逐条记在
`docs/教材/人工智能/参考/第26章_医疗AI原始数字资料_2026-12.md`（建卡 2026-12-19）。

纪律（从严，同第 23 章）：只收**官方法规与官方数据库、官方统计、论文正文**里的原始值；
新闻稿、厂商宣传、综述转述一律不算。每条都要有口径（统计到哪天、一台/一例怎么算、
谁测的、样本从哪来、定义是什么）；口径不全的，值可以留在这里但其口径字段必须写 `None`，
并进 `NOT_PRINTED`；核不到的字段写 `None`。

本章另有三条自己的纪律：
  1. **不收任何“人工智能诊断准确率超过医生”的比较**，也不收跨研究、跨数据集的准确率比较——
     数据集、人群、金标准都不同。
  2. **数据集标签是从放射报告里用文本工具抽出来的，不是逐张读片**——这是本章最要紧的口径，
     见 `LABEL_SOURCE`，`check()` 钉死。
  3. 监管清单**只收口径**；总台数只在能连“统计到哪天 + 收录标准”一起引时才收，
     且“一台怎么算”核不到，所以其计数单位字段是 `None`。

注意：本卡的英文“原话”由抓取工具读出，工具对单条引文有长度上限，个别长句被截断
（卡里已标）；**付印前须回原始页面逐字核**。
"""
from __future__ import annotations

# ===================================== 一、监管机构公开的 AI 医疗器械清单的口径（26.6 节）

FDA_AI_LIST = {
    "regulator": "U.S. FDA（CDRH 数字健康卓越中心）",
    "content_current_as_of": "2026-12-09",     # 页面元数据 modified 2026-12-09（2026-12-21 复核）；“Content current as of”字样本次抓取未见（页面被截断）
    # ---------------- 2026-12-21 重新核对 FDA 页面（WebFetch 取回，见 TERMINOLOGY_CONFLICT 的 history） ----------------
    # 页面确实已改称 “Super Intelligence / SI”：这是行政令 14434 的用词变更，不是页面抓取出错（见 SI_TERMINOLOGY_CHANGE）。
    # 下面的原话是 WebFetch 对页面的逐字取回（取回日 2026-12-20/21）；WebFetch 经小模型作答、有长度上限，
    # 所以长句分段取回后拼接；付印前仍应在真浏览器里再看一眼（卡里第 8 节的通用限制）。
    "page_title": "List of Super Intelligence-Enabled Medical Devices",          # 页面 H1
    "not_comprehensive_quote": "The list is not a comprehensive resource of SI-enabled medical devices.",
    # 收录标准：取回的是句子中段（以小写 “the list includes” 开头），句首未取到——所以只能当“片段”引
    "identified_by": ("the list includes SI-enabled medical devices that were identified primarily based on the use of "
                      "SI-related terms in the summary descriptions of their marketing authorization document and/or "
                      "the device's classification."),
    "identified_by_is_sentence_fragment": True,
    "term_set_source_quote": "The set of SI terms is based on the FDA Digital Health and Artificial Intelligence Glossary.",
    # 用词变更：页面上的原话
    "terminology_change_quote": ('Per Executive Order 14434, federal agencies are now using "Super Intelligence" (SI) in place of '
                                 '"Artificial Intelligence" (AI).'),
    "transition_notice_quote": "You may see both terms across FDA content during this transition.",
    "parenthetical_quote": "(SI, formerly known as artificial intelligence or AI)",
    "quotes_checked_on": "2026-12-21",
    "count_lower_bound": None,                 # 总台数：本次复核页面前 10 万字符里仍没有给总数的句子，不印
    "count_as_of": None,
    # 不依赖用词的结构性事实
    "comprehensive": False,                    # 页面自称 not a comprehensive resource
    "identified_by_keywords": True,            # 靠摘要里的（SI-related）关键词识别，不是逐个人工认定；也可能经器械分类识别
    "count_unit_defined": None,                # 计数单位（一台设备怎么算）官方未写
    "multiple_clearances_rule": None,
    "updated": "periodically",                 # "updated periodically"，无固定频率
    "row_columns": ("Date of Final Decision", "Submission Number", "Device", "Company",
                    "Panel (Lead)", "Primary Product Code"),
    "n_columns": 6,
    "row_key": "Submission Number",            # 表按提交号列行；提交号前缀 K / DEN / P
    "submission_prefixes": {"K": "510(k)", "DEN": "De Novo", "P": "PMA"},   # 前缀对应关系为本卡推断，页面未明说
    "sort_order": "reverse chronological order by Date of Final Decision",
    "has_pccp_column": False,                  # 表里没有 PCCP 列
    "foundation_models_tagged": False,         # 官方说“将探索”给基础模型产品打标签，现在没有
    "ref": ("FDA 官方页 /medical-devices/artificial-intelligence-enabled-medical-devices/"
            "list-artificial-intelligence-enabled-medical-devices（2026-12-19、2026-12-21 复核）"),
}

# 本章第一号引用警告（2026-12-19 提出，2026-12-21 已解决，保留历史）：
# 2026-12-19 本书复核时，同一网址的两条取数途径用词对不上——网页抓取读到通篇 “SI / Super Intelligence”
# （并注明 formerly known as artificial intelligence or AI），搜索索引片段却通篇是 “AI / artificial intelligence”。
# 当时无法判断哪个是页面的原词，所以三句原话与总台数一律按“未核到”处理。
# 2026-12-21 解决：页面确实改了名。依据是——
#   (1) 行政令 14434《Inaugurating the Era of Super Intelligence》（2026-09-29 签署，2026-10-02 刊于联邦公报）第 3(a) 条
#       规定 “Super Intelligence” 与 “SI” 指 15 U.S.C. 9401(3) 所定义的 “artificial intelligence” 涵盖的技术与系统，
#       只是用词变更；（主会话一手核过联邦公报，本会话未重核，见 SI_TERMINOLOGY_CHANGE）
#   (2) FDA 自 2026-11-16 起照此执行，清单页标题现为 “List of Super Intelligence-Enabled Medical Devices”；（同上）
#   (3) 本会话重取 FDA 页面：H1、正文通篇用 SI，且页面自己写明 “Per Executive Order 14434 …”“You may see both terms …
#       during this transition”（FDA_AI_LIST 里的原话）。
# 那条“AI”读法的来源是搜索索引里的旧缓存片段（页面改名之前的版本）——这是解释，不是核到的事实，不用于任何正文。
TERMINOLOGY_CONFLICT = {
    "url": ("fda.gov/medical-devices/artificial-intelligence-enabled-medical-devices/"
            "list-artificial-intelligence-enabled-medical-devices"),
    "checked_on": "2026-12-19",
    "resolved_on": "2026-12-21",
    "reading_a": "SI / Super Intelligence（网页抓取；页面另注 formerly known as artificial intelligence or AI）",
    "reading_b": "AI / artificial intelligence（同一网址的搜索索引片段）",
    "resolved": True,
    "resolution": "页面确实改称 SI：依据行政令 14434 第 3(a) 条的用词变更；FDA 自 2026-11-16 起照此执行；页面自己写明改称与过渡期",
    "reading_b_is": "改名前的旧缓存片段（推断，不是核到的事实）",
    "why_it_was_a_conflict": "2026-12-19 只有两条互相矛盾的取数结果，无一手来源能判定，按“核不到就不印”处理",
    "history": ("2026-12-19 记为未解决，三句原话与总台数一律 None；2026-12-21 主会话核过行政令一手来源，本会话重取 FDA 页面，"
                "取回标题与五句原话；总台数仍未在页面前 10 万字符里找到，保持 None"),
    "not_resolved_part": "总台数与统计截止月：页面上仍未找到给总数的句子（不是用词问题），仍不印",
}

# 行政令 14434 与 FDA、NIST 的改称（供正文说明“用词确实改了、只改名不改实质”）。
# 来源分两类：标 “主会话” 的是主会话一手核过联邦公报（govinfo.gov）与行政令第 3(a) 条，本会话没有重核；
# 标 “FDA 页面” 的是本会话从 FDA 页面取回的原话。
SI_TERMINOLOGY_CHANGE = {
    "eo_number": 14434,                        # FDA 页面原话 “Per Executive Order 14434”；主会话核对
    "eo_title": "Inaugurating the Era of Super Intelligence",
    "eo_signed": "2026-09-29",
    "federal_register_published": "2026-10-02",     # 主会话：刊于联邦公报 91 FR（govinfo.gov）
    "federal_register_volume": 91,
    "federal_register_page": None,             # 页码主会话没有交代，不填
    "eo_section_on_terms": "3(a)",
    "statutory_definition_cite": "15 U.S.C. 9401(3)",
    # 第 3(a) 条的内容（**转述，不是逐字原文**）：SI 指 9401(3) 所定义的 “artificial intelligence” 涵盖的技术与系统
    "section_3a_paraphrase": ("“Super Intelligence”与“SI”指 15 U.S.C. 9401(3) 所定义的“artificial intelligence”涵盖的那些技术与系统；"
                              "只是用词变更，不是技术或监管要求的变更；现行法律法规原文不动"),
    "is_wording_change_only": True,
    "statutes_and_regulations_text_unchanged": True,
    "fda_applies_from": "2026-11-16",          # 主会话：FDA 自此日起照此执行，清单页标题随之改名
    "fda_list_new_title": "List of Super Intelligence-Enabled Medical Devices",
    "nist_rmf_successor": "SI RMF 2.0（AI RMF 1.0 的后继草案）",
    "nist_rmf_successor_draft_date": "2026-12-09",      # 与 gov_facts.NIST_SI_RMF_2_DRAFT 一致
    "verified_by": "主会话一手核（联邦公报 govinfo.gov）；FDA 页面的原话由本会话 2026-12-21 取回",
    "eo_text_reverified_in_this_session": False,
}

# ===================================== 二、510(k) / De Novo / PCCP 的官方定义（26.6 节）

FDA_PATHWAYS = {
    "k510": {
        "quote": ("A 510(k) is a premarket submission made to FDA to demonstrate that the device "
                  "to be marketed is substantially equivalent"),          # 句子其后接 “to a legally marketed device …”
        "equivalence_quote": ("A claim of substantial equivalence does not mean the new and "
                              "predicate devices need to be identical."),
        "clears_quote": "This order “clears” the device for commercial distribution.",
        "needs_predicate": True,
        "cfr": "21 CFR 807 Subpart E",
        "statute": "FD&C Act section 513(i)(1)(A)",
        "ref": "FDA 官方页 fda.gov/medical-devices/premarket-submissions-selecting-and-preparing-correct-submission/premarket-notification-510k",
    },
    "de_novo": {
        "quote": ("provides a pathway for certain new types of devices to obtain marketing "
                  "authorization as class I or class II devices"),
        "no_predicate_quote": ("there is no legally marketed device upon which to base a "
                               "determination of substantial equivalence"),
        "risk_phrase": "of low to moderate risk",
        "becomes_predicate_quote": "shall be a predicate device for determining substantial equivalence",  # FD&C Act 513(f)(2)
        "needs_predicate": False,
        "cfr": "21 CFR Part 860 Subpart D",
        "final_rule": "86 FR 54826（2021-10-05）",
        "effective": "2022-01-03",
        "ref": "Federal Register 2021-21677（联邦公报网页版，自称非官方原型，付印前核 govinfo PDF）",
    },
    "pma": {
        "definition_quote": None,              # PMA 的官方定义原文本次未取到
        "ref": "未核到",
    },
}

PCCP = {
    "guidance_title": ("Marketing Submission Recommendations for a Predetermined Change Control Plan "
                       "for Artificial Intelligence-Enabled Device Software Functions"),
    "final_issued": "2024-12-04",              # "Document originally issued on December 4, 2024."
    "reissued": "2025-08-18",                  # "Document issued on August 18, 2025."
    "binding": False,                          # 指南为非强制的建议
    "definition_quote": ("The documentation describing what modifications will be made to a device "
                         "and how the modifications will be assessed."),          # Section IV.C
    "purpose_quote": ("the modifications can be implemented to the AI-DSF without triggering the "
                      "need for a new marketing submission"),                    # Section V
    "pathways_quote": "must be established through the PMA pathway, 510(k) pathway, or De Novo pathway",  # Section V.B
    "statute": "section 515C “Predetermined Change Control Plans for Devices”（FDORA 增设）",
    "planned_quote": ("identify the specific, planned modifications to the AI-DSF that the "
                      "manufacturer intends to implement"),                      # Section VI.A
    "retraining_quote": "identify any triggers for re-training",                 # Section VII.B(2)
    "continuous_learning_quote": "also known as “continuous learning”",          # Section III
    "n_core_components_checked": None,         # 指南各节的完整结构本次只读到 Section VII.B 之前，未核全
    "ref": "FDA 官方指南 fda.gov/media/166704/download（与指南索引页 …/marketing-submission-recommendations-predetermined-change-control-plan-artificial）",
}

# ===================================== 三、SaMD 的官方定义（26.6 节）

SAMD = {
    "document": "IMDRF/SaMD WG/N10FINAL:2013",
    "date": "2013-12-09",
    "body": "IMDRF（国际医疗器械监管机构论坛）技术文件",
    "definition_quote": ("software intended to be used for one or more medical purposes that "
                         "perform these purposes without being part of a hardware medical device"),
    "n_notes": 7,
    "note1": "SaMD is a medical device and includes in-vitro diagnostic (IVD) medical device.",
    "note3_without_being_part_of": ("software not necessary for a hardware medical device to "
                                    "achieve its intended medical purpose;"),
    "note4": ("Software does not meet the definition of SaMD if its intended purpose is to drive "
              "a hardware medical device."),
    "note7": "Mobile apps that meet the definition above are considered SaMD.",
    "fda_definition_text": None,               # FDA 自己页面上的 SaMD 表述本次未核到
    "ref": "IMDRF 官方文件 imdrf.org/docs/imdrf/final/technical/imdrf-tech-131209-samd-key-definitions-140901.pdf §5.1 及其 Notes",
}

# ===================================== 四、公开胸片数据集（26.2、26.7 节）

# **本章最要紧的口径**：三个数据集的标签都是文本工具从放射报告里抽的，不是逐张人工读片。
LABEL_SOURCE = {
    "chexpert_from_reports": True,
    "mimic_cxr_from_reports": True,
    "chestxray14_from_reports": True,
    "per_image_manual_labels_for_training": False,   # 训练集标签没有逐张人工读片
    "method_is_text_extraction": True,
    "chexpert_quote": ("We developed an automated rule-based labeler to extract observations from "
                       "the free text radiology reports"),
    "chexpert_section_quote": ("The labeler extracts mentions from a list of observations from the "
                               "Impression section of radiology reports"),
    "chexpert_stages_quote": ("Our labeler is set up in three distinct stages: mention extraction, "
                              "mention classification, and mention aggregation."),
    "mimic_quote": "Images are provided with 14 labels derived from two natural language processing tools",
    "mimic_tools_quote": "Labels were derived using two open source labeler tools; NegBio and CheXpert",
    "mimic_chexpert_quote": "CheXpert is a rule based classifier which proceeds in three stages",
    "mimic_negbio_quote": "NegBio is an open-source rule based tool for negation and uncertain detection in radiology reports.",
    "cxr14_quote": ("text-mined eight disease image labels ... from the associated radiological "
                    "reports using natural language processing"),
    "cxr14_tools": ("DNorm", "MetaMap"),
    "cxr14_no_gold_quote": "Given the fact that no gold-standard labels exist for our dataset",
    "ref": "各数据集论文正文，见下面三个字典的 ref",
}

CHEXPERT = {
    "images": 224_316,                 # "224,316 chest radiographs of 65,240 patients"（摘要）
    "patients": 65_240,
    "observations": 14,                # 14 个观察项（抓取摘要；原句核全）
    "label_values": ("positive", "negative", "uncertain", "blank"),
    "labeler_reads": "Impression section",
    "hospital": "Stanford Hospital",
    "n_hospitals": 1,
    "period": ("2002-10", "2017-07"),  # "October 2002 and July 2017"，门诊与住院
    "retrospective": True,
    "age_sex_reported": False,         # 抓取的正文里未见年龄性别分布
    "devices_reported": None,          # 拍摄设备构成：未核到
    "val_studies": 200, "val_patients": 200, "val_readers": 3,
    "val_truth": "majority vote of the three board-certified radiologists' binarized annotations",
    "val_truth_quote": "The majority vote of these binarized annotations is used to define a strong ground truth",
    "test_studies": 500, "test_patients": 500, "test_readers_total": 8, "test_truth_readers": 5,
    "test_truth_quote": "The majority vote of 5 radiologist annotations serves as a strong ground truth",
    "test_sampling_quote": "The test set consists of 500 studies from 500 patients randomly sampled from the 1000 studies in the report test set.",
    "val_sampling_quote": "The validation set contains 200 studies from 200 patients randomly sampled from the full dataset",
    "public_test_set_is_expert_reviewed": True,
    "train_labels_expert_reviewed": False,   # 训练集的 22 万张没有专家逐张复核
    "paper": "arXiv:1901.07031（AAAI 2019）",
    "describes_version": "论文发表时的版本；现行下载版规模未核到",
    "ref": "J. Irvin et al., CheXpert, arXiv:1901.07031 摘要、Label Extraction、Data Collection、Validation Set、Test Set",
}

MIMIC_CXR = {
    "images": 377_110,                 # Nature 摘要与 arXiv 一致
    "studies_nature": 227_835,         # Nature Sci Data 摘要 "227,835 imaging studies for 65,379 patients"
    "studies_arxiv_abstract": 227_827, # arXiv(JPG) 摘要写 227,827——与 Nature 及自家表 3 的加总不一致
    "patients": 65_379,
    "labels": 14,
    "label_tools": ("CheXpert", "NegBio"),
    "label_values": ("Positive", "Negative", "Uncertain", "Disagreement"),   # 两工具不一致记 Disagreement
    "hospital": "Beth Israel Deaconess Medical Center（急诊）",
    "n_hospitals": 1,
    "period": ("2011", "2016"),
    # 训练/验证/测试划分（arXiv 1901.07042 §4）
    "train": {"images": 368_960, "studies": 222_758, "patients": 64_586},
    "valid": {"images": 2_991, "studies": 1_808, "patients": 500},
    "test": {"images": 5_159, "studies": 3_269, "patients": 293},   # 该测试集**不公开发布**
    "test_publicly_released": False,
    "test_note_quote": "Note the enrichment of findings in the test set caused by the stratified sampling",
    # 对标签本身做过的人工核对：只有 687 份**报告**被一位放射科医生核过，不是逐张读片
    "labeler_check_reports": 687,
    "labeler_check_by": "a board certified radiologist with 8 years experience",
    "labeler_check_quote": "A total of 687 reports were reviewed by a board certified radiologist with 8 years experience (ML)",
    # 注意：6,900 张人工复核是查隐私信息（PHI），不是查诊断标签
    "manual_review_6900_is_for": "PHI（去标识），不是诊断标签",
    "age_sex_reported": False,
    "devices_reported": None,
    "paper_internal_mismatch": "训练集研究数表 2 题注 222,750 对表 3 的 222,758；摘要 227,827 对 §3 的 227,835",
    "ref": ("A. Johnson et al., MIMIC-CXR, Scientific Data 6:317（2019，nature.com/articles/s41597-019-0322-0）摘要；"
            "MIMIC-CXR-JPG, arXiv:1901.07042 摘要、§2—§5"),
}

CHESTXRAY14 = {
    # 论文版本（ChestX-ray8，CVPR 2017）。其后 NIH 发布的下载版有更多图像与 14 个标签，本次未核到
    "images_paper": 108_948,           # "108,948 frontal-view X-ray images of 32,717 ... unique patients"
    "patients_paper": 32_717,
    "years": (1992, 2015),
    "labels_paper": 8,                 # 论文里是 8 种常见胸部病理关键词 + Normal
    "images_release": None,            # 下载版规模：未核到
    "labels_release": None,
    "source": "NIH Clinical Center 的 PACS（据作者单位与致谢；正文未直接点医院名）",
    "n_hospitals": 1,
    # 文本挖掘质检：在 OpenI 子集（2,435 份报告）上对照
    "qc_reports": 2_435,
    "qc_precision": 0.90, "qc_recall": 0.91, "qc_f1": 0.90,    # Table 2 "Our Method" 合计行
    "qc_metamap_prf": (0.84, 0.88, 0.86),                       # 同表 MetaMap 合计行
    "qc_mass_recall_low": 0.40,        # 抓取摘要：个别病种召回低至 0.40（Mass）；付印前回表核
    "qc_gold_standard": False,         # 原话：no gold-standard labels exist for our dataset
    "bbox_images": 983, "bbox_instances": 1_600,   # 手工框：每种病理 200 个实例，仅用于定位评估
    "bbox_used_for_training": False,
    "pneumonia_rare_quote": "less than 1% X-rays labeled as Pneumonia",
    "age_sex_reported": False,         # 抓取的论文正文里未见
    "devices_reported": None,
    "paper": "arXiv:1705.02315（CVPR 2017）",
    "ref": "X. Wang et al., ChestX-ray8, arXiv:1705.02315 摘要、§2、§2.1、§2.2、Table 2、§2.4、§4",
}

# ===================================== 五、灵敏度 / 特异度 / 阳性预测值（26.1 节）

DIAGNOSTIC_DEFS = {
    # FDA 统计指南 (2007-03-13) §8 术语表
    "fda_guidance_date": "2007-03-13",
    "sensitivity": "the proportion of subjects with the target condition in whom the test is positive",
    "specificity": "the proportion of subjects without the target condition in whom the test is negative",
    "ppv": "the proportion of test positive patients who have the target condition",
    "npv": "the proportion of test negative patients who do not have the target condition",
    "fda_report_with_ci_quote": ("report measures of diagnostic accuracy ... and their two-sided 95 "
                                 "percent confidence intervals"),
    "fda_spectrum_quote": "subject to spectrum bias when the subjects included in the study do not include the complete spectrum",
    # **FDA 指南本身没写“PPV 随患病率变”**——这句话要引 Altman & Bland
    "fda_states_ppv_depends_on_prevalence": False,
    "ab_citation": "Altman DG, Bland JM. Diagnostic tests 2: predictive values. BMJ 1994;309:102",
    "ab_ppv_quote": "Positive predictive value is the proportion of patients with positive test results who are correctly diagnosed.",
    "ab_prevalence_quote": "The predictive values of a test in clinical practice depend critically on the prevalence of the abnormality",
    "ab_low_prev_quote": "If the prevalence of the disease is very low, the positive predictive value will not be close to 1",
    # Altman & Bland 的肝扫描例子（同一份材料内部）
    "ab_example": {"sens": 0.895, "spec": 0.628, "prev_study": 0.75, "prev_alt": 0.25,
                   "ppv_alt": 0.45, "npv_alt": 0.95},
    "ab_example_is_not_ai": True,       # 是肝扫描的教科书例子，与 AI 无关
}

STARD_2015 = {
    "citation": "Bossuyt PM et al. STARD 2015: an updated list of essential items for reporting diagnostic accuracy studies. BMJ 2015;351:h5527",
    "items": {
        "6": "Eligibility criteria",
        "8": "Where and when potentially eligible participants were identified (setting, location, and dates)",
        "9": "Whether participants formed a consecutive, random, or convenience series",
        "11": "Rationale for choosing the reference standard (if alternatives exist)",
        "12a": "Definition of and rationale for test positivity cut-offs or result categories of the index test",
        "13a": "Whether clinical information and reference standard results were available to the performers or readers of the index test",
        "13b": "Whether clinical information and index test results were available to the assessors of the reference standard",
        "20": "Baseline demographic and clinical characteristics of participants",
        "21a": "Distribution of severity of disease in those with the target condition",
        "21b": "Distribution of alternative diagnoses in those without the target condition",
        "24": "Estimates of diagnostic accuracy and their precision (such as 95% confidence intervals)",
    },
    "ref": "PMC4623764（STARD 2015 表 1 检查清单）",
}

# ===================================== 六、本章明确不印的数

NOT_PRINTED = {
    "ai_beats_doctor": ("任何“AI 诊断准确率超过医生”的说法与比较——数据集、人群、金标准都不同；"
                        "本章纪律第 1 条"),
    "cross_dataset_accuracy": "跨研究、跨数据集的准确率、AUC 排名——人群、设备、标签来源不同，不可比",
    "fda_device_count_as_devices": ("FDA 清单“台数”当“有多少种 AI 医疗器械”印——"
                                    "计数单位（一台怎么算、同一产品多次许可算几条）官方页未写"),
    "fda_count_by_specialty": "按科室（如放射科占多少）的分项台数——本次未取到完整表，不印任何比例",
    "fda_list_as_complete": "把清单当作“全部 AI 医疗器械”——官方自称 not a comprehensive resource",
    "fda_total_count_with_asof": ("FDA 清单页给的总台数与统计截止月——2026-12-21 复核仍未在页面前 10 万字符里找到给总数的句子；"
                                  "改称问题已解决，但这一项不是用词问题，仍不印"),
    "fda_pccp_authorized_count": "已获 PCCP 授权的产品数——清单里没有 PCCP 列，未核到",
    "pma_definition": "PMA 的官方定义原文——本次未取到",
    "fda_samd_definition": "FDA 自己页面上的 SaMD 表述——本次未取到，只有 IMDRF 原文",
    "chexpert_age_sex_devices": "CheXpert 的年龄、性别分布与拍摄设备构成——抓取的正文未见，未核到",
    "mimic_age_sex_devices": "MIMIC-CXR 的年龄、性别分布与拍摄设备构成——未核到",
    "cxr14_age_sex_devices": "ChestX-ray14 的年龄、性别分布与拍摄设备构成——未核到",
    "dataset_current_release_scale": ("三个数据集**现行下载版**的图像数、病人数、标签数——本卡只有论文版本；"
                                      "ChestX-ray14 下载版（14 个标签）尤其未核到"),
    "dataset_label_accuracy_as_image_accuracy": ("把标签抽取工具在报告上的 F1/精确率，当成“对图像的标注准确率”印——"
                                                  "那是对文字的评价，不是对图像的评价"),
    "dataset_ranking": "三个数据集之间“谁大谁好”的排序",
    "mimic_test_set": "MIMIC-CXR 的 5,159 张测试集上的任何成绩——该测试集不公开发布",
    "prevalence_by_dataset": "各数据集里各病种的阳性比例直接当“患病率”印——是就诊人群里被报告提到的比例，不是人群患病率",
    "chexpert_labeler_f1": "CheXpert 标注器在报告测试集上的逐项 F1——抓取摘要只有个别值，未核全",
}


def check() -> None:
    """最容易被引错的几条，用断言钉住。核不到的必须 is None；口径不全的，其口径字段必须 is None。"""
    # ---- 一、FDA 清单：台数没有计数单位定义，不得当“设备种数”；清单自称不完整
    assert FDA_AI_LIST["count_lower_bound"] is None and FDA_AI_LIST["count_as_of"] is None, \
        "总台数本书复核时在页面上没找到，不印"
    assert FDA_AI_LIST["count_unit_defined"] is None and \
        FDA_AI_LIST["multiple_clearances_rule"] is None, \
        "“一台怎么算、同一产品多次许可算几条”官方页未写——不许补"
    assert FDA_AI_LIST["comprehensive"] is False, "官方自称 not a comprehensive resource"
    assert FDA_AI_LIST["row_key"] == "Submission Number" and not FDA_AI_LIST["has_pccp_column"]
    assert FDA_AI_LIST["n_columns"] == len(FDA_AI_LIST["row_columns"]) == 6
    assert FDA_AI_LIST["submission_prefixes"] == {"K": "510(k)", "DEN": "De Novo", "P": "PMA"}
    assert not FDA_AI_LIST["foundation_models_tagged"]
    # 用词冲突已于 2026-12-21 解决（页面确实改称 SI；见 TERMINOLOGY_CONFLICT、SI_TERMINOLOGY_CHANGE）
    tc, si = TERMINOLOGY_CONFLICT, SI_TERMINOLOGY_CHANGE
    assert tc["resolved"] is True and tc["resolved_on"] == "2026-12-21" and tc["checked_on"] == "2026-12-19", \
        "冲突已解决；保留 2026-12-19 的提出日期与 2026-12-21 的解决日期"
    assert tc["history"] and tc["why_it_was_a_conflict"] and tc["resolution"] and tc["not_resolved_part"]
    f = FDA_AI_LIST
    assert f["page_title"] == "List of Super Intelligence-Enabled Medical Devices" == si["fda_list_new_title"]
    assert "not a comprehensive resource" in f["not_comprehensive_quote"] and "SI-enabled" in f["not_comprehensive_quote"]
    assert "SI-related terms in the summary descriptions" in f["identified_by"] and f["identified_by_is_sentence_fragment"] is True, \
        "收录标准那句取回的是句子中段，只能当片段引"
    assert "FDA Digital Health and Artificial Intelligence Glossary" in f["term_set_source_quote"]
    assert "Executive Order 14434" in f["terminology_change_quote"] and "in place of" in f["terminology_change_quote"]
    assert "during this transition" in f["transition_notice_quote"] and f["quotes_checked_on"] == "2026-12-21"
    # 行政令事实：日期顺序与号码
    assert si["eo_number"] == 14434 and si["eo_signed"] < si["federal_register_published"] < si["fda_applies_from"]
    assert si["is_wording_change_only"] and si["statutes_and_regulations_text_unchanged"]
    assert si["federal_register_page"] is None and si["eo_text_reverified_in_this_session"] is False, \
        "联邦公报页码主会话没给；行政令原文本会话没有重核——不许补"
    assert si["nist_rmf_successor_draft_date"] == "2026-12-09"
    # 仍核不到的部分：总台数
    assert "fda_total_count_with_asof" in NOT_PRINTED

    # ---- 二、510(k) / De Novo / PCCP
    assert FDA_PATHWAYS["k510"]["needs_predicate"] and not FDA_PATHWAYS["de_novo"]["needs_predicate"], \
        "510(k) 要有对比器械（predicate）；De Novo 是没有 predicate 的新类型"
    assert FDA_PATHWAYS["pma"]["definition_quote"] is None, "PMA 定义原文未核到，不许补"
    assert PCCP["binding"] is False, "PCCP 指南是非强制的建议"
    assert PCCP["reissued"] > PCCP["final_issued"], "最终版 2024-12-04，2025-08-18 重新发布"
    assert "without triggering the need for a new marketing submission" in PCCP["purpose_quote"]
    assert "retraining" in PCCP["retraining_quote"].replace("re-training", "retraining")
    assert PCCP["n_core_components_checked"] is None, "指南全部组成部分只读到一部分，未核全"

    # ---- 三、SaMD
    assert SAMD["n_notes"] == 7 and SAMD["fda_definition_text"] is None
    assert "without being part of a hardware medical device" in SAMD["definition_quote"]

    # ---- 四、数据集：**标签来源**必须存在，且写明是文本抽取、不是逐张读片
    assert LABEL_SOURCE["method_is_text_extraction"], "标签是从报告里用文本工具抽的"
    assert LABEL_SOURCE["chexpert_from_reports"] and LABEL_SOURCE["mimic_cxr_from_reports"] \
        and LABEL_SOURCE["chestxray14_from_reports"], "三个数据集的标签都来自报告"
    assert not LABEL_SOURCE["per_image_manual_labels_for_training"], "训练集标签没有逐张人工读片"
    assert "free text radiology reports" in LABEL_SOURCE["chexpert_quote"]
    assert "natural language processing" in LABEL_SOURCE["mimic_quote"]
    assert "natural language processing" in LABEL_SOURCE["cxr14_quote"]
    assert not CHEXPERT["train_labels_expert_reviewed"] and CHEXPERT["public_test_set_is_expert_reviewed"]
    assert CHEXPERT["val_readers"] == 3 and CHEXPERT["test_truth_readers"] == 5 \
        and CHEXPERT["test_readers_total"] == 8
    assert not CHESTXRAY14["qc_gold_standard"], "ChestX-ray14 作者自己写：没有金标准标签"
    assert CHESTXRAY14["images_release"] is None and CHESTXRAY14["labels_release"] is None
    assert CHESTXRAY14["labels_paper"] == 8, "论文版是 8 种；14 个标签的是后来的下载版，本次未核到"

    # MIMIC-CXR：划分加总应与总数自洽（用来识别摘要里 227,827 的矛盾）
    m = MIMIC_CXR
    assert sum(m[k]["images"] for k in ("train", "valid", "test")) == m["images"]
    assert sum(m[k]["patients"] for k in ("train", "valid", "test")) == m["patients"]
    assert sum(m[k]["studies"] for k in ("train", "valid", "test")) == m["studies_nature"]
    assert m["studies_arxiv_abstract"] != m["studies_nature"], "两处研究数不一致，正文必须用能被划分加总验证的 227,835"
    assert not m["test_publicly_released"]
    assert m["labeler_check_reports"] == 687 and "PHI" in m["manual_review_6900_is_for"], \
        "6,900 张人工复核查的是隐私信息，不是诊断标签；对标签做过人工核对的只有 687 份报告"

    # 人群与设备构成：年龄性别、设备都没核到，不得出现数值
    for d in (CHEXPERT, MIMIC_CXR, CHESTXRAY14):
        assert d["age_sex_reported"] is False and d["devices_reported"] is None
        assert d["n_hospitals"] == 1, "三个数据集都是单一机构来源"

    # ---- 五、诊断指标定义
    assert DIAGNOSTIC_DEFS["fda_states_ppv_depends_on_prevalence"] is False, \
        "FDA 指南没写“PPV 随患病率变”，这句要引 Altman & Bland，不得记到 FDA 头上"
    ex = DIAGNOSTIC_DEFS["ab_example"]
    assert abs(ex["prev_study"] - 0.75) < 1e-9 and ex["ppv_alt"] < 0.5 and ex["npv_alt"] == 0.95
    assert STARD_2015["items"]["24"].startswith("Estimates of diagnostic accuracy and their precision")

    # ---- 六、没有“超过医生”一类的比较字段
    assert "ai_beats_doctor" in NOT_PRINTED and "cross_dataset_accuracy" in NOT_PRINTED


check()
