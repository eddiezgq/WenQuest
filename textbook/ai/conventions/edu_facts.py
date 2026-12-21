"""第 29 章（智慧教育）要印的公开数字与官方口径，一处定义、处处引用。

出处逐条记在
`docs/教材/人工智能/参考/第29章_智慧教育AI原始数字资料_2026-12.md`（建卡 2026-12-21，第 200 轮第 1 步）。

纪律与第 17—28 章同，本章从严：只收**论文正文、官方数据集说明/README、官方法规与政府文件**给出的原始值；
厂商博客、新闻报道、二手综述里转述的数字一律不算。每条都要有口径（数据怎么采的、统计期、定义、单位）；
口径不全的，值可以留在这里但必须在 `NOT_PRINTED` 登记缺口；核不到的字段写 `None`，绝不猜、不用“大约”填空。

本章另有四条自己的纪律（`check()` 逐条钉住）：
  1. **不收任何厂商/学校/地方项目的自报效果**（“用了某系统成绩提升 X 分”“某工具准确率 99%”）：
     `check()` 扫描本模块所有字典的键，凡带“提升/增益/超过教师”一类字样的键直接 raise；
  2. **不比较不同论文的 AUC / 指标数值**（数据集版本、预处理、划分、AUC 算法都不同，跨论文不可比），
     各论文的数值本模块一概不存，只存各自的**口径**（指标名、划分方式、数据清洗）；
  3. **法规条目必须有 `checked_on`（核对日期）与原文链接**，并注明“此后可能已变”；
  4. **两个来源打架又定不了的，记在 `SOURCE_CONFLICTS`、标 `resolved: False`、正文不印**
     （写法照 `med_facts.py` 的 `TERMINOLOGY_CONFLICT`）。

本章最要紧的两条口径：
  * **“标注是怎么来的”**（第一节）：公开教育数据集里的“答对/答错”多半是系统按规则自动记的
    （ASSISTments：用了提示就记错），“知识点标签”是内容作者/专家标的，不是从学生脑子里测出来的；
    而且 ASSISTments 2009–2010 那份最有名的数据**有过 23.6% 的重复行**，早期知识追踪论文就是在它上面报的数；
  * **AI 写作检测的官方说明**（第四节）：OpenAI 自己下线了自己的检测器，原因写在官方页面上。

重要：本模块没有任何一条“某系统让成绩提升多少”的数字，也没有任何一条“某工具检测准确率多少”的厂商宣传数字。
"""
from __future__ import annotations

import re

CHECKED_ON = "2026-12-21"          # 本卡所有网页/法规的核对日期；此后可能已变

# ============================================================ 一、公开教育数据集（29.2、29.5 节）
# ---- 1.1 ASSISTments：官方数据页（assistmentsdata Google Sites）**本身不给任何条数**；条数只能来自论文。
ASSISTMENTS_OFFICIAL = {
    "skill_builder_2009_2010": {
        "page": "sites.google.com/site/assistmentsdata/home/2009-2010-assistment-data/skill-builder-data-2009-2010",
        "checked_on": CHECKED_ON,
        "school_year": "2009-2010",                           # 主页面: "gathered in the school year 2009~2010"
        # 主页面: "a student is considered to have mastered a skill when meeting a certain criterion (normally set to
        #   3 questions answered correctly in a row), and no more questions will be given after mastery."
        "mastery_rule": "normally 3 correct in a row, then no more questions",
        "mastery_n_normally": 3,
        # 子页面: "If a student uses the tutoring (\"Hint\" or \"Break this Problem Into Steps\"), the question will be marked incorrect;"
        "hint_use_marked_incorrect": True,
        # 子页面: "Students will know immediately if they answered the question correctly;"
        "immediate_feedback": True,
        # 子页面: "Questions are based on one specific skill, a question can have multiple skill taggings."
        "multiple_skill_tags_per_question_possible": True,
        # 主页面: "different skills for the same data record are in different rows"（原始版）
        #   子页面“修正版”: "the two skills are collapsed into the format skill1_skill2 and represented in a single row"
        "multi_skill_rows_in_original_file": True,
        # 子页面 Update 原文（逐字）:
        #   "Update: Duplicated data records have been detected in the data sets that located at above links. A corrected
        #    version can be found here: This file contains one row per student-problem (i.e. if student S answers problem P
        #    which has two skills, the two skills are collapsed into the format skill1_skill2 and represented in a single row)"
        "duplicated_records_acknowledged_on_official_page": True,
        "corrected_file_exists": True,
        "corrected_file_one_row_per": "student-problem",
        "update_date_on_page": None,                          # 页面没有写更新日期
        # 主页面: "These data sets include the number of hints and number of attempts but do not contain action level data"
        "action_level_sequence_available": False,
        "counts_on_official_page": None,                      # 官方页**没有**行数/学生数/题数/技能数
        "who_assigns_skill_tags": None,                       # 官方页没说是谁标的（Xiong 2016 只说“content creator”）
        "tagging_statement_from_xiong2016": "Depending on the design of the content creator, a problem set may have multiple skill tags",
        "mastery_is_hidden_label": False,
    },
    "school_data_2012_13_with_affect": {
        "page": "sites.google.com/site/assistmentsdata/datasets/2012-13-school-data-with-affect",
        "checked_on": CHECKED_ON,
        "school_year": "2012-2013",                           # "ASSISTments data for the school year 2012~2013 with affect predictions"
        # 页面: "Average_confidence(FRUSTRATED) Predicted Frustration of student for the problem" ——
        #   情绪列是**检测器预测值**，不是人工标注的真值
        "affect_columns_are_detector_predictions": True,
        "counts_on_official_page": None,
        "page_text_gives_gigabyte_note": "When you download this file and unzip it will take 3 gig of ram",   # 页面原话；仅示规模，非条数
    },
    "skill_builder_2015": {
        "page": "sites.google.com/site/assistmentsdata/datasets/2015-assistments-skill-builder-data",
        "checked_on": CHECKED_ON,
        # 页面: "This is the ASSISTment data gathered in the year of 2015. This data set only contains student responses on
        #   100 skill builders with the highest number of student responses."
        "skill_builders_included": 100,
        "selection_rule": "the 100 skill builders with the highest number of student responses",
        "counts_on_official_page": None,
        "correctness_definition_on_page": None,               # 页面没定义“答对”
    },
}

# ---- 1.2 重复行问题（本章要讲的那件事）：Xiong et al. 2016 的原文口径
#   Xiong, Zhao, Van Inwegen, Beck, “Going Deeper with Deep Knowledge Tracing”, EDM 2016, pp. 545–550
#   官方文本: educationaldatamining.org/EDM2016/proceedings/paper_133.pdf
ASSISTMENTS_2009_DUPLICATION = {
    "paper": "Xiong et al., Going Deeper with Deep Knowledge Tracing, EDM 2016 (paper_133)",
    # §4.1: "This dataset contains 525,535 rows of student responses; there are 4,217 student ID's and 124 skills."
    "rows_original_file": 525_535, "student_ids": 4_217, "skills": 124,
    # §4.1.1: "We counted there are 123,778 rows of duplications out of 525,535 in the data set (23.6%)."
    "duplicate_rows": 123_778, "duplicate_share_pct_reported": 23.6,
    # §4.1.1: "These duplicated rows have the same information but only differ on the “opportunity” and
    #   “opportunity_original”" ；“It is impossible to have more than one ‘opportunity’ count for a single order id.”
    "duplicates_differ_only_in": ("opportunity", "opportunity_original"),
    # §4.1.1: "The existence of duplicated data is an avoidable oversight and ASSISTments team has acknowledged this error on their website."
    "acknowledged_by_data_owner": True,
    # §4.1.2: "There are 73,466 rows of records of scaffolding problems."（脚手架题与主问题混在一起）
    "scaffolding_rows": 73_466,
    # Table 6 / Table 7：三种整理方式（(a) 只去重；(b) 再去脚手架；(c) 再把多技能合并成联合技能）
    "variants": {
        "09-10 (a)": {"duplicated_rows": False, "scaffolding": True,  "joint_skills": False, "records": 401_757, "students": 4_217, "skills": 124},
        "09-10 (b)": {"duplicated_rows": False, "scaffolding": False, "joint_skills": False, "records": 328_292, "students": 4_217, "skills": 124},
        "09-10 (c)": {"duplicated_rows": False, "scaffolding": False, "joint_skills": True,  "records": 275_459, "students": 4_217, "skills": 146},
    },
    # §4.1.3（口径）: 一个问题被打了两个技能标签时，“the sequence of action logs from one student working on one assignment
    #   was now repeated once per skill”——对序列模型（RNN）意味着同一串作答被重复喂入
    "multi_skill_tag_repeats_sequences": True,
    # §5: "Experiments on every data set have been 5-fold student level cross-validated and all parameters are learned from training data."
    "xiong_split": "5-fold, student level",
    # 摘要: "we uncovered three aspects of the ASSISTments 2009-2010 data set that, when accounted for, drastically reduce
    #   the effectiveness of the DKT algorithm. ... 1). an error in reporting the data (wherein rows of data were randomly
    #   duplicated). 2). an inconsistency of skill tagging, and 3). the use of information ignored by PFA and BKT."
    "three_issues": ("duplicated rows", "scaffolding mixed with main problems", "repeated sequences from multi-skill tagging"),
    "ref": "Xiong et al. 2016, 摘要、§4.1、§4.1.1–§4.1.3、Table 6–8；ASSISTments 官方页 Update 段",
}

# ---- 1.3 各来源给的 ASSISTments 2009–2010 规模（**不一致，见 SOURCE_CONFLICTS**）
ASSISTMENTS_2009_COUNTS_BY_SOURCE = {
    "piech2015_table1": {                    # DKT 论文 Table 1 “Assistments”
        "students": 15_931, "exercise_tags": 124, "answers_k": 526,                 # “526 K”
        "note": "DKT 论文自称 ‘Assistments 2009-2010 public benchmark dataset’；条数 526K 与 Xiong 的 525,535 行基本吻合，学生数 15,931 与其余所有来源的 4,217 不符",
    },
    "xiong2016_raw_file": {"rows": 525_535, "students": 4_217, "skills": 124, "includes_duplicates": True},
    "xiong2016_after_dedup": {"rows": 401_757, "students": 4_217, "skills": 124, "includes_duplicates": False},
    "ednet_paper_table1": {"logs": 346_860, "students": 4_217, "questions": 26_688, "tags": 123},     # Choi et al. 2019 Table 1 “ASSISTments 2009”
    "pykt_table1_original": {"interactions": 346_860, "sequences": 4_217, "questions": 26_688, "kcs": 123},   # Liu et al. 2022 Table 1
    "official_page": None,                   # 官方页不给条数
}

# ---- 1.4 EdNet（Riiid / Santa，韩国 TOEIC 备考的自学平台）
#   Choi et al., “EdNet: A Large-Scale Hierarchical Dataset in Education”, arXiv:1912.03072；官方 README github.com/riiid/ednet
EDNET = {
    "platform": "Santa (multi-platform AI tutoring service for TOEIC Listening & Reading, South Korea)",
    "license_paper": "Creative Commons Attribution-NonCommercial",     # 论文原句被截断，后半句未取全
    # 逐层规模（论文 Table 1；README 的“文件数”＝学生数，因为 “The whole dataset is divided by students: {user_id}.csv”）
    "levels": {
        "KT1": {"students": 784_309, "interactions": 95_293_926, "since": "2017-04-18", "kind": "question-response pairs",
                "readme_files": 784_309, "collecting_period_paper": "2y 7m"},
        "KT2": {"students": 297_444, "interactions": 56_360_602, "since": "2018-08-27", "kind": "question-solving actions (enter / respond / submit)",
                "readme_files": 297_444, "collecting_period_paper": "1y 3m"},
        "KT3": {"students": 297_915, "interactions": 89_270_654, "since": "2018-08-27", "kind": "KT2 + reading explanations / watching lectures",
                "readme_files": 297_915, "collecting_period_paper": "1y 3m"},
        "KT4": {"students": 297_915, "interactions": 131_441_538, "since": "2018-08-27", "kind": "complete action list (incl. erase_choice, play/pause, pay, refund, ...)",
                "readme_files": 297_915, "collecting_period_paper": "1y 3m"},
    },
    "questions": 13_169, "lectures": 1_021,               # 论文 §2.1 / README
    "tags_note": "论文正文: ‘13,169 problems and 1,021 lectures tagged with 293 types of skills’；Table 1: KT1/KT2 为 188 个 tag、KT3/KT4 为 293 个",
    "tags_kt1_kt2": 188, "tags_kt3_kt4": 293,
    "timestamps_shifted_for_security": True,               # README: “The timestamps are different from the real values, which are modified (shifted by fixed values) due to security issues.”
    # ---- 标注是怎么来的
    # README: “`user_answer` is the answer that the student submitted, recorded as a character between `a` and `d` inclusively.”
    "answer_recorded_by_system": True,
    # README（Questions 表）: “`correct_answer` is the correct answer of each question recorded as a character between `a` and `d` inclusively.”
    "correct_answer_in_content_table": True,
    # README: “`tags` are the expert-annotated tags for each question.”
    "skill_tags_expert_annotated": True,
    "expert_annotation_process_described": None,           # 谁标、几人、一致性如何：README 与论文都没说
    "correctness_rule_stated_in_readme": None,             # README 没有显式写“答对＝user_answer 等于 correct_answer”；本书据两张表推出
    "correctness_derived_by_book": "user_answer == correct_answer（本书推断，非官方原话）",
    "tags_per_question_varies": True,                      # README 示例：一题可带多个 tag，如 “179;53;183;184”
    "ref": "Choi et al. 2019 摘要、§1、§2.1、§2.2、Table 1；README（github.com/riiid/ednet，2026-12-21 取）",
}

# 论文自己前后不一的几处（同一篇论文里的矛盾，不许挑一个当“官方数”）
EDNET_INTERNAL_INCONSISTENCIES = {
    "interactions_abstract_vs_body": {"abstract": 131_417_236, "body_table_readme": 131_441_538},         # 摘要 vs 引言/§2.1/Table 1(KT4)/README
    "kt1_interactions_text_vs_table": {"text_and_readme": 95_294_926, "table1": 95_293_926},               # §2.1 “consumed 95,294,926 times” vs Table 1 KT1 logs
    # 标题数字 “131,441,538 interactions from 784,309 students” 把 KT4 的交互数（该层只有 297,915 名学生）
    # 与 KT1 的学生数（784,309）并在了一句话里——分母口径混用
    "headline_mixes_levels": True,
    "headline_pair": (131_441_538, 784_309),
    "resolved": False,
}

# ---- 1.5 Junyi Academy（台湾）：官方说明本次**没取到**
JUNYI = {
    "official_description_obtained": False,                # DataShop 页面与 Kaggle 官方页本次均取不到
    "tried": ("pslcdatashop.web.cmu.edu DatasetInfo/Project（连接被代理拒绝）",
              "kaggle.com junyiacademy 数据集页（返回的是脚本渲染的空壳）"),
    "version_name": None, "interactions": None, "students": None, "exercises": None,
    "collection_period": None, "knowledge_map_authors": None, "label_source": None,
    # 以下只是 EdNet 论文 Table 1 / §3.4 对它的转述——**别人写的二手数据**，不印
    "secondary_via_ednet_paper": {"students": 247_606, "exercises": 722, "logs": 25_925_922, "period": "2y 2m",
                                  "topics": 40, "areas": 7,
                                  "note": "EdNet 论文 §3.4：‘Junyi Academy is an e-learning platform in Taiwan that provides 722 mathematics questions’；"
                                          "‘It also provides question information data, such as knowledge map, prerequisites, expert-annotated time limit’"},
    "secondary_is_printable": False,
}

# ============================================================ 二、知识追踪的评测口径（29.2 节）
# ---- 2.1 BKT：原始论文（Corbett & Anderson）全文付费，本次取不到；以下是 JEDM 论文对四个参数的复述
BKT = {
    "original_paper": "Corbett & Anderson, “Knowledge tracing: Modeling the acquisition of procedural knowledge”, "
                      "User Modeling and User-Adapted Interaction 4: 253–278",
    # Springer 页面: “Published: December 1994 ... Volume 4 , pages 253–278 ( 1994 )”；常被引成 1995 —— 见 SOURCE_CONFLICTS
    "springer_page_year": 1994, "commonly_cited_year": 1995,
    "original_text_obtained": False,
    "guess_definition_verbatim_from_original": None,       # 原文逐字定义：未取到
    "slip_definition_verbatim_from_original": None,
    "mastery_threshold_in_original": None,                 # “P(L)≥0.95 判掌握”之类：未核到原文
    # 以下取自 van de Sande, “Properties of the Bayesian Knowledge Tracing Model”, JEDM 5(2), Aug 2013, §2（复述并注明
    #   “[Corbett and Anderson 1995]”）——**是复述，不是原始论文原文**
    "restatement": {
        "source": "van de Sande 2013, JEDM Vol. 5 No. 2, §2 “Markov chain form”",
        "P_L0": "is the initial probability that the student knows a particular skill.",
        "P_G": "is probability of guessing correctly, if the student doesn’t know the skill.",
        "P_S": "is probability of making a slip, if student does know the skill.",
        "P_T": "is probability of learning the skill if the student does not know the skill.",
        "P_T_constant_over_time": True,                    # “Note that P (T ) is assumed to be constant over time.”
        # eq.(1): P(L_j) = P(L_{j-1}) + P(T)(1 - P(L_{j-1}))
        # eq.(2): P(C_j) = P(G)(1 - P(L_j)) + (1 - P(S)) P(L_j)
        "no_forgetting": True,                             # eq.(1) 里没有从“会”回到“不会”的项
        "correct_prob_formula": "P(C_j) = P(G)(1 - P(L_j)) + (1 - P(S)) P(L_j)",
        # eq.(15): P(G) + P(S) < 1；“If we instead choose parameters consistent with negative learning, P(S)+P(G) > 1,
        #   we find that the behavior of P(L_j|O_j) becomes inverted”
        "valid_param_constraint": "P(G) + P(S) < 1",
        # Baker, Corbett, Aleven 2008 另加更强的 P(S) < 1/2 与 P(G) < 1/2（van de Sande 转述）
        "stronger_constraint_baker2008_via_vds": ("P(S) < 1/2", "P(G) < 1/2"),
        # 摘要: “this explains the ‘Identifiability Problem’ first noted by Beck and Chang [2007]”
        "identifiability_problem_noted": True,
    },
}

# ---- 2.2 DKT 论文自报的评测口径（不存任何 AUC 数值）
DKT_PAPER = {
    "paper": "Piech et al., “Deep Knowledge Tracing”, NeurIPS 2015, arXiv:1506.05908",
    "metric": "AUC",                                       # §5: “On each dataset we measure area under the curve (AUC).”
    # §5: “For the non-simulated data we evaluate our results using 5-fold cross validation and in all cases hyper-parameters
    #   are learned on training data.”
    "validation": "5-fold cross validation (non-simulated data)",
    "folds_split_by_student_stated_in_paper": None,        # 论文正文**没写**按学生还是按题切；Khajah 2016 说用的是作者发布的 train/test 划分
    "auc_computation_described_in_paper": False,           # Khajah et al. 2016: “Piech et al. [22] do not describe the procedure they use to compute AUC for DKT”
    "baselines_reported": ("marginal", "BKT", "BKT* (best reported from literature)", "DKT"),
    "assistments_dataset_stated": "Assistments 2009-2010 public benchmark dataset",
    "assistments_students_table1": 15_931,                 # 与 Xiong 等的 4,217 不符，见 SOURCE_CONFLICTS
    "paper_table_calls_dkt": "LSTM Deep Knowledge Tracing",          # Table 1 注: “DKT is the result of using LSTM Deep Knowledge Tracing.”
    # 官方仓库 README: “At the moment the code doesn't include LSTM model, only RNN (I will upload LSTM when I get a chance).”
    "released_code_has_lstm_as_of_readme_checked": False,
    "readme_checked_on": CHECKED_ON,
    "ref": "arXiv:1506.05908 §2.1、§5、Table 1；github.com/chrispiech/DeepKnowledgeTracing README",
}

# ---- 2.3 后续复现与质疑：只收各论文的**口径与原话**，不收、不比较各论文的 AUC 数值
KT_REPLICATIONS = {
    "xiong2016": {
        "paper": "Xiong et al., Going Deeper with Deep Knowledge Tracing, EDM 2016",
        "claim_quote": ("We determine that the DKT findings don't hold an overall edge when compared to the PFA model, "
                        "when applied to properly prepared datasets that are limited to main (i.e. non-scaffolding) questions."),
        "cause_quote": ("we believe we discovered three issues that have unintentionally inflated the performance of Lua DKT"),
        "split": "5-fold student level cross-validation",
        "compares_across_own_experiments_only": True,
        "lua_dkt_uses_regular_rnn_nodes": True,            # §5: “Lua DKT implementation which we can access uses regular RNN nodes; TensorFlow DKT uses LSTM nodes.”
    },
    "khajah2016": {
        "paper": "Khajah, Lindsey, Mozer, How Deep is Knowledge Tracing?, EDM 2016, arXiv:1604.02416",
        "assistments_split": "single train/test split, identical to the split provided by Piech et al.",
        "discarded_students_with_single_trial": True,      # “following Piech et al., we discarded all students who had only a single trial of data”
        "auc_pooled_over_all_trials": True,                # “AUC is computed by obtaining a prediction on the test set for each trial, across all skills”
        "per_skill_averaged_auc_is_a_different_procedure": True,
        # 摘要: “when BKT is extended to allow it more flexibility in modeling statistical regularities ... BKT achieves a level
        #   of performance indistinguishable from that of DKT.”
        "conclusion_quote": ("knowledge tracing may be a domain that does not require ‘depth’; shallow models like BKT can perform just as well "
                             "and offer us greater interpretability and explanatory power."),
        "footnote3_quote": ("the Piech procedure weighs all trials equally, whereas the Pardos and Heffernan procedure weighs all skills equally."),
        # §3.3 另有作者自己估的“报告差距里有多大比例来自 AUC 算法不一致”——这是拿两篇论文的 AUC 相减得来的跨论文数，
        # 本模块不存（见 NOT_PRINTED["khajah_share_of_gap"]）；这里只存“算法不一致被作者指出过”这一层
        "authors_attribute_part_of_reported_gap_to_auc_procedure": True,
    },
    "pykt2022": {
        "paper": "Liu et al., PyKT: A Python Library to Benchmark Deep Learning based Knowledge Tracing Models, arXiv:2206.11460v5",
        "split": "20% of students (their interaction sequences) randomly withheld as test set; the rest 80% students randomly split into 5 folds (4 train, 1 validation)",
        "split_unit": "student",
        "min_sequence_length": 3,
        # §3.3: “the reported AUC scores of DKT and AKT on ASSISTments2009 range from 0.73 to 0.821 [20, 45] and from 0.747 to 0.835 [10, 38] respectively.”
        "reported_results_diverge_quote": ("Even with many public KT datasets, due to the lack of agreed upon training and evaluation procedures, "
                                           "the published DLKT results surprisingly diverge."),
        # §3.1: “Unfortunately, this will cause the leakage of the ground truth since consecutive KCs like k_t and k_t+1 may be associated with the same questions,
        #   which is referred to as the label leakage problem. Such dependent predictions will artificially boost prediction performance”
        "label_leakage_cause": "one-by-one evaluation on the expanded KC-response sequence of a multi-KC question",
        "label_leakage_quote": ("Observation 2. One-by-one evaluation on expanded KC sequences causes label leakage problem that leads to performance inflation."),
        "avg_kcs_per_question": {"ASSISTments2009": 1.1970, "Algebra2005": 1.3634, "Bridge2006": 1.0136, "NIPS34": 1.0148},
        # §4.1: “the mean values of ΔGain is 8.38% and 13.09% respectively”（AS2009、AL2005；单位原文写 %，是否百分点未核）
        "leak_inflation_mean_as2009_pct": 8.38, "leak_inflation_mean_al2005_pct": 13.09,
        "leak_inflation_unit_checked": None,
        "preprocessing_rarely_described_quote": ("such steps are rarely described in existing publications and many open-sourced packages do not include data scripts"),
    },
}

# ============================================================ 三、学生数据相关法规（原文；checked_on 必填）
FERPA = {
    "statute": {
        "cite": "20 U.S.C. § 1232g(a)(4)(A)",
        "url": "https://www.govinfo.gov/content/pkg/USCODE-2023-title20/html/USCODE-2023-title20-chap31-subchapIII-part4-sec1232g.htm",
        "edition": "United States Code, 2023 Edition",
        "checked_on": CHECKED_ON, "may_have_changed_since": True,
        # 逐字:
        "education_records_text": ("For the purposes of this section, the term \"education records\" means, except as may be provided otherwise in "
                                   "subparagraph (B), those records, files, documents, and other materials which— (i) contain information directly "
                                   "related to a student; and (ii) are maintained by an educational agency or institution or by a person acting for "
                                   "such agency or institution."),
    },
    "reg_education_records": {
        "cite": "34 CFR § 99.3 “Education records”",
        "url": "https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-A/section-99.3",
        "api_text_url": "https://www.ecfr.gov/api/versioner/v1/full/2026-12-17/title-34.xml?part=99&section=99.3",
        "checked_on": CHECKED_ON, "may_have_changed_since": True,
        "ecfr_title34_up_to_date_as_of": "2026-12-17",     # eCFR titles API 返回
        "section_last_substantive_amendment": "2016-12-08",   # eCFR versions API 对 99.3 与 99.31 都返回 2016-12-08
        "text": ("The term means those records that are: (1) Directly related to a student; and (2) Maintained by an educational agency or "
                 "institution or by a party acting for the agency or institution."),
        "pii_clause_f": ("Other information that, alone or in combination, is linked or linkable to a specific student that would allow a "
                         "reasonable person in the school community, who does not have personal knowledge of the relevant circumstances, "
                         "to identify the student with reasonable certainty"),
        "pii_cite": "34 CFR § 99.3 “Personally Identifiable Information” (f)",
    },
    "reg_school_official_exception": {
        "cite": "34 CFR § 99.31(a)(1)(i)(A)-(B)",
        "url": "https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-D/section-99.31",
        "checked_on": CHECKED_ON, "may_have_changed_since": True,
        "text_a": ("The disclosure is to other school officials, including teachers, within the agency or institution whom the agency or "
                   "institution has determined to have legitimate educational interests."),
        "text_b": ("A contractor, consultant, volunteer, or other party to whom an agency or institution has outsourced institutional services "
                   "or functions may be considered a school official under this paragraph provided that the outside party— ( 1 ) Performs an "
                   "institutional service or function for which the agency or institution would otherwise use employees; ( 2 ) Is under the "
                   "direct control of the agency or institution with respect to the use and maintenance of education records; and ( 3 ) Is "
                   "subject to the requirements of § 99.33(a) governing the use and redisclosure of personally identifiable information "
                   "from education records."),
        "three_conditions": 3,
    },
    "reg_deidentified": {
        "cite": "34 CFR § 99.31(b)(1)",
        "url": "https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-D/section-99.31",
        "checked_on": CHECKED_ON, "may_have_changed_since": True,
        "text": ("An educational agency or institution, or a party that has received education records or information from education records "
                 "under this part, may release the records or information without the consent required by § 99.30 after the removal of all "
                 "personally identifiable information provided that the educational agency or institution or other party has made a reasonable "
                 "determination that a student's identity is not personally identifiable, whether through single or multiple releases, and "
                 "taking into account other reasonably available information."),
    },
    "reg_consent_default": {
        "cite": "34 CFR § 99.30(a)",
        "url": "https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-D/section-99.30",
        "checked_on": CHECKED_ON, "may_have_changed_since": True,
        "text": ("The parent or eligible student shall provide a signed and dated written consent before an educational agency or institution "
                 "discloses personally identifiable information from the student's education records, except as provided in § 99.31."),
    },
    "reg_eligible_student": {
        "cite": "34 CFR § 99.3 “Eligible student”",
        "url": "https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-A/section-99.3",
        "checked_on": CHECKED_ON, "may_have_changed_since": True,
        "text": "Eligible student means a student who has reached 18 years of age or is attending an institution of postsecondary education.",
    },
    # FERPA 只管“接受联邦教育部经费的教育机构”这一层，范围问题（§99.1）本次没读，不下断言
    "scope_99_1_read": False,
}

PIPL = {
    "law": "中华人民共和国个人信息保护法",
    "passed": "2021-08-20", "effective": "2021-11-01",          # 页面: “自2021年11月1日起施行”（第七十四条）
    "url": "http://www.npc.gov.cn/npc/c2/c30834/202108/t20210820_313088.html",
    "host": "中国人大网（全国人大官网）",
    "checked_on": CHECKED_ON, "may_have_changed_since": True,
    "amended_since_2021_checked": None,                          # 页面上没有修订说明，但本次没有专门查修订，不下断言
    "art_28_sensitive": ("敏感个人信息是一旦泄露或者非法使用，容易导致自然人的人格尊严受到侵害或者人身、财产安全受到危害的个人信息，"
                         "包括生物识别、宗教信仰、特定身份、医疗健康、金融账户、行踪轨迹等信息，以及不满十四周岁未成年人的个人信息。"),
    "art_28_para2": "只有在具有特定的目的和充分的必要性，并采取严格保护措施的情形下，个人信息处理者方可处理敏感个人信息。",
    "art_29_separate_consent": "处理敏感个人信息应当取得个人的单独同意；法律、行政法规规定处理敏感个人信息应当取得书面同意的，从其规定。",
    "art_31_para1": "个人信息处理者处理不满十四周岁未成年人个人信息的，应当取得未成年人的父母或者其他监护人的同意。",
    "art_31_para2": "个人信息处理者处理不满十四周岁未成年人个人信息的，应当制定专门的个人信息处理规则。",
    "art_73_automated_decision_def": "自动化决策，是指通过计算机程序自动分析、评估个人的行为习惯、兴趣爱好或者经济、健康、信用状况等，并进行决策的活动。",
    "age_threshold": 14,
    "age_threshold_is_under": True,                              # “不满十四周岁”＝未满 14 周岁
    "art_nums_checked": (28, 29, 31, 73, 74),
}

# 教育主管部门文件
MOE_ACTION_PLAN_2026 = {
    "title": "“人工智能+教育”行动计划",
    "issued_by": ("教育部", "国家发展改革委", "工业和信息化部", "科技部", "国家数据局"),
    "doc_no": "教科信〔2026〕1号", "date": "2026-04-02",
    "url": "https://www.gov.cn/zhengce/zhengceku/202604/content_7065138.htm",
    "host": "中国政府网·国务院政策文件库（页面标注来源：教育部网站）",
    "checked_on": CHECKED_ON, "may_have_changed_since": True,
    "target_year": 2030,
    # 逐字: “到2030年，人工智能与教育深度融合格局基本形成，……”（目标陈述，不含任何量化指标）
    "contains_quantified_targets": False,
    # （七）逐字: “辅助教师开展作业管理，推进智能批改、答疑和辅导。”
    "item_7_grading": "辅助教师开展作业管理，推进智能批改、答疑和辅导。",
    # （八）逐字: “推动智能命题、智能组卷、智能监考、智能评卷等应用。”
    "item_8_assessment": "推动智能命题、智能组卷、智能监考、智能评卷等应用。",
    # （十二）逐字: “推动智能终端应用，通过大数据分析构建学生用户画像，以学生为中心配置学习资源，支撑规模教育下的个性学习。”
    "item_12_profiling": "推动智能终端应用，通过大数据分析构建学生用户画像，以学生为中心配置学习资源，支撑规模教育下的个性学习。",
    # （十六）逐字: “……强化人工智能进校园管理，明确智能产品、终端的应用规范。健全人工智能评估备案、技术监测、风险预警、应急响应机制，
    #   有效防范利用人工智能伪造诈骗、学术造假、应试内卷、泄露隐私等问题。”
    "item_16_safety": ("强化人工智能进校园管理，明确智能产品、终端的应用规范。健全人工智能评估备案、技术监测、风险预警、应急响应机制，"
                       "有效防范利用人工智能伪造诈骗、学术造假、应试内卷、泄露隐私等问题。"),
    "item_16_eval_standard": "建立人工智能教育应用的安全测评标准，一体保障模型算法、数据资源、基础设施、应用系统等安全，确保技术应用符合教育规律。",
}

MOE_GENAI_GUIDE_2025 = {
    "title": "中小学生成式人工智能使用指南(2025年版)",
    "date_on_reprint": "2025-05-12",
    "reprint_url": "https://www.eol.cn/zhengce/wenjian/202505/t20250512_2667831.shtml",
    "reprint_host": "中国教育在线（转载站，非教育部官网）",
    "reprint_author_line": "教育部基础教育教学指导委员会",
    "official_host_text_obtained": None,                         # 教育部官网原文本次未取到
    "issuer_confirmed_on_official_site": None,
    "checked_on": CHECKED_ON, "may_have_changed_since": True,
    "printable": False,                                          # 转载站文字，付印前须回官网逐字核
    # 转载文本中的逐字句（付印前须核）:
    "primary_school_rule": "小学阶段禁止学生独自使用开放式内容生成功能，教师可在课内适当使用辅助教学",
    "privacy_premise": "在中小学应用场景中，应以保障个人隐私和数据安全为前提，通过规范化使用充分发挥生成式人工智能的潜能。",
    "teacher_rule_sensitive_data": "严禁将个人信息、考试试题等敏感数据输入AI工具，防止数据泄露与隐私侵害",
    "evaluation_rule": "强化人工审核与批判性判断，杜绝直接使用AI输出作为评价结论",
    "teacher_rule_no_direct_ai_evaluation": "应避免直接使用AI生成内容评价学生",
    "bias_clause": "同时避免算法偏见对弱势群体的误判",
}

# ============================================================ 四、AI 写作检测（29.6 节；本章最要紧的一条）
# 官方页面直接取回（curl，非摘要工具）；页面文字提取时粗体标记前后会多出空格，已规整
OPENAI_AI_CLASSIFIER = {
    "page": "https://openai.com/index/new-ai-classifier-for-indicating-ai-written-text/",
    "title": "New AI classifier for indicating AI-written text",
    "published": "2023-01-31",                                   # 页面日期 “January 31, 2023”
    "checked_on": CHECKED_ON, "may_have_changed_since": True,
    "vendor_self_report": True,
    "printable_as_performance_claim": False,                     # 这是厂商自报；只能作“连它自己都说不可靠”的引用
    # 逐字: “In our evaluations on a “challenge set” of English texts, our classifier correctly identifies 26% of AI-written text
    #   (true positives) as “likely AI-written,” while incorrectly labeling human-written text as AI-written 9% of the time (false positives).”
    "self_reported_true_positive_pct": 26,
    "self_reported_false_positive_pct": 9,
    "evaluation_set": "a “challenge set” of English texts",
    "challenge_set_composition_described": None,                # 页面没说挑战集有多大、怎么挑
    "threshold_for_those_rates_stated": None,                   # 26%/9% 对应哪个阈值：页面没说（另有一句 web app 调了阈值）
    # 逐字: “For our web app, we adjust the confidence threshold to keep the false positive rate low; in other words, we only mark
    #   text as likely AI-written if the classifier is very confident.”
    "web_app_threshold_tuned_for_low_fpr": True,
    "opening_admission": "Our classifier is not fully reliable.",
    "primary_tool_warning": "It should not be used as a primary decision-making tool, but instead as a complement to other methods of determining the source of a piece of text.",
    "short_text_warning": "The classifier is very unreliable on short texts (below 1,000 characters).",
    "short_text_threshold_chars": 1000,
    "confident_wrong_quote": "Sometimes human-written text will be incorrectly but confidently labeled as AI-written by our classifier.",
    "language_quote": "We recommend using the classifier only for English text. It performs significantly worse in other languages and it is unreliable on code.",
    "evasion_quote": "AI-written text can be edited to evade the classifier.",
    "training_quote": "Our classifier is a language model fine-tuned on a dataset of pairs of human-written text and AI-written text on the same topic.",
    # 逐字: “As of July 20, 2023, the AI classifier is no longer available due to its low rate of accuracy.”
    "discontinued_quote": "As of July 20, 2023, the AI classifier is no longer available due to its low rate of accuracy.",
    "discontinued_on": "2023-07-20",
    "discontinued_notice_is_added_to_original_post": True,        # 该句位于页面顶部，是后加的更新说明；原文发布日仍是 2023-01-31
    "ref": "OpenAI 官方页面（2026-12-21 直接取回全文）",
}

TURNITIN = {
    # 官方页 guides.turnitin.com / turnitin.com 博客直连返回 403；摘要工具给出的是**转述**（标着 Paraphrase），
    # 不是逐字原文。**逐字原话本次一律未取到**，下面全部按“未核到”处理。
    "verbatim_obtained": False,
    "document_level_fpr_statement_verbatim": None,
    "sentence_level_fpr_statement_verbatim": None,
    "display_threshold_statement_verbatim": None,
    "evaluation_set_description_verbatim": None,
    "checked_on": CHECKED_ON, "may_have_changed_since": True,
    "vendor_self_report": True,
    "printable": False,
    # 线索（摘要工具读到的转述，**未经逐字核对，不得印、不得引为原话**）：
    "unverified_leads": (
        "博客 ‘Understanding the false positive rate for sentences of our AI writing detection capability’（2023-06-14，Annie Chechitelli）："
        "句子级假阳性约 4%；文档级在 AI 文字占 20% 及以上时低于 1%（转述级）",
        "官方 FAQ 页（页面标注更新日期 2026-12-14，转述级）：低于 20% 的分数不显示，1%–19% 以星号标记（转述级）",
    ),
    "urls_tried": ("guides.turnitin.com/hc/en-us/articles/28477544839821-Turnitin-s-AI-writing-detection-capabilities",
                   "turnitin.com/blog/understanding-the-false-positive-rate-for-sentences-of-our-ai-writing-detection-capability"),
}

LIANG_2023_DETECTORS = {
    "paper": "Liang, Yuksekgonul, Mao, Wu, Zou, “GPT detectors are biased against non-native English writers”, arXiv:2304.02819v3 (10 Jul 2023)；"
             "正文自注已发表于 Cell Press Patterns",
    "checked_on": CHECKED_ON, "may_have_changed_since": True,
    "n_detectors": 7,
    "toefl_essays": 91, "toefl_source": "a Chinese educational forum (year<=2020)",
    "us_8th_grade_essays": 88, "us_8th_grade_source": "Hewlett Foundation’s Automated Student Assessment Prize (ASAP) dataset",
    "average_false_positive_rate_toefl_pct": 61.22,           # 逐字: “(average false positive rate: 61.22%)”
    "unanimously_flagged_toefl_n": 18, "unanimously_flagged_toefl_pct": 19.78,
    "flagged_by_at_least_one_toefl_n": 89, "flagged_by_at_least_one_toefl_pct": 97.80,
    "us_8th_grade_quote": "The detectors demonstrated near-perfect accuracy for US 8-th grade essays.",   # 原文没给数值
    "us_8th_grade_numeric_rate": None,
    "caution_quote": ("we strongly caution against the use of GPT detectors in evaluative or educational settings, particularly when assessing "
                      "the work of non-native English speakers."),
    "perplexity_explanation_quote": "This suggests that GPT detectors may penalize non-native writers with limited linguistic expressions.",
    "detector_names_recorded": None,                          # 本次没抄七个检测器的名称与版本
    "small_single_source_corpus": True,                       # 91 篇来自一个论坛；是否考场条件未说明
    "toefl_exam_conditions_stated": None,
    "tools_evaluated_are_early_2023_versions": True,          # 评测在 2023 年上半年；之后的工具与版本未覆盖
    "printable_as_current_tool_rate": False,
}

# ============================================================ 五、评分一致性指标的定义（29.7 节）
KAPPA = {
    "cohen_1960": {
        "paper": "Cohen, “A Coefficient of Agreement for Nominal Scales”, Educational and Psychological Measurement 20(1): 37–46, 1960",
        "original_text_obtained": False,                      # SAGE 付费，本次取不到
        "definition_verbatim_from_original": None,
    },
    # 以下两处论文正文给出同一个公式，一致；都是转述 Cohen
    "formula": "kappa = (Po - Pe) / (1 - Pe)",
    "formula_sources": ("Artstein & Poesio 2008, Computational Linguistics 34(4): 555–596, §2.4（S, π, κ 同一公式，区别在 Ae 的算法）",
                        "Doewes, Kurdhi, Saxena 2023, EDM 2023, §2.1 eq.(1)"),
    "po_def": "observed agreement: proportion of items on which the two coders/raters agree",       # A&P §2.4: “the proportion of items on which the two coders agree”
    "pe_def_kappa": "expected agreement computed from each rater's own marginal distribution",     # A&P: κ “interprets expected disagreement as the amount expected by chance from a distinct probability distribution for each coder”
    "zero_means_chance_agreement": True,                      # A&P: “with the value 0 signifying chance agreement”
    "can_be_negative": True,
    "percent_agreement_flaw_quote": ("a seemingly high observed agreement of 90% is actually worse than expected by chance."),      # A&P §2.3，95%/5% 类别例子
    "percent_agreement_example": {"p_statement": 0.95, "p_inforequest": 0.05, "chance_agreement": 0.905,
                                  "source": "Artstein & Poesio 2008 §2.3 (引 Di Eugenio & Glass 2004 例 3)"},
}
KAPPA["percent_agreement_example"]["chance_agreement_calc"] = 0.95 * 0.95 + 0.05 * 0.05    # = 0.905

WEIGHTED_KAPPA = {
    "cohen_1968": "Cohen, Weighted kappa: nominal scale agreement with provision for scaled disagreement or partial credit, Psychological Bulletin 70: 213–220, 1968",
    "cohen_1968_original_obtained": False,
    # A&P §2.6.2: “each pair of categories is associated with a weight d ... Cohen ... does not place any general constraints on the weights”
    "weights_are_a_free_choice": True,
    "form_disagreement": "kappa_w = 1 - Do/De with Do, De the weighted observed and expected disagreement",     # A&P: “The value of the weighted coefficients is given by the formula 1 − Do/De”
    # Doewes et al. 2023 §2.2（agreement 权重，w_ii = 1）
    "linear_weight": "w_ij = 1 - |i-j|/(n-1)",
    "quadratic_weight": "w_ij = 1 - ((i-j)/(n-1))^2",
    "weight_source": "Doewes et al. 2023, EDM, §2.2 eq.(2)(3)",
    "qwk_is_quadratic_weighted_kappa": True,
    # 摘要: “These limitations include its sensitivity to the rating scale, the potential for the so-called “kappa paradox” to occur,
    #   the impact of prevalence, the impact of the position of agreements in the diagonal agreement matrix, and its limitation in handling a large number of raters.”
    "qwk_limitations_listed_by_doewes": ("sensitivity to the rating scale", "kappa paradox", "impact of prevalence",
                                          "impact of the position of agreements in the diagonal agreement matrix",
                                          "handling a large number of raters"),
    "doewes_conclusion_quote": "relying solely on QWK as the evaluation metric for AES performance may not be sufficient.",
    "doewes_dataset": "ASAP (Kaggle, Hewlett Foundation), eight prompts",
    # §3（Doewes 转引 Williamson et al.）: “the quadratic weighted kappa (QWK) between automated and human scoring must be at least .70
    #   (rounded normally) in order to be considered acceptable.”
    "acceptance_criterion_qwk_min": 0.70,
    "acceptance_criterion_source_is_secondary": True,         # Doewes 转引 Williamson et al. 2012；原文本次未取
    "acceptance_criterion_original_obtained": None,
    "acceptance_criterion_printable": False,
    "kappa_depends_on_rating_scale": True,
}

# Landis & Koch 1977 的分级表：原文（Biometrics 33: 159–174，JSTOR 付费）**取不到**；
# 三处转述的标签与分界**彼此不一致**，见 SOURCE_CONFLICTS["landis_koch_table"]
LANDIS_KOCH_1977 = {
    "paper": "Landis & Koch, “The measurement of observer agreement for categorical data”, Biometrics 33(1): 159–174, 1977",
    "original_text_obtained": False,
    "table_verbatim_from_original": None,
    "authors_remark_that_cutoffs_are_arbitrary_verbatim": None,        # 作者自称分界主观/武断的原话：未取到
    "authors_remark_can_be_assumed": False,                            # 不得凭印象写“作者自己说是主观的”
    "reproductions": {
        # A&P Fig.1（已对着 PDF 原图核过）：刻度 0.0/0.2/…/1.0；Poor 在 0.0 左侧（即 <0），Slight 0.0–0.2，……，Perfect 0.8–1.0
        "artstein_poesio_2008_fig1": {"bins": ("<0.0", "0.0-0.2", "0.2-0.4", "0.4-0.6", "0.6-0.8", "0.8-1.0"),
                                      "labels": ("Poor", "Slight", "Fair", "Moderate", "Substantial", "Perfect")},
        "doewes_2023_table1": {"bins": ("<0", "0.01-0.20", "0.21-0.40", "0.41-0.60", "0.61-0.80", "0.81-1.00"),
                               "labels": ("Less than chance agreement", "Slight", "Fair", "Moderate", "Substantial", "Almost perfect")},
        "cbu_statswiki": {"bins": ("0.00", "0.01-0.20", "0.21-0.40", "0.41-0.60", "0.61-0.80", "0.81-1.00"),
                          "labels": ("Poor", "Slight", "Fair", "Moderate", "Substantial", "Almost Perfect"),
                          "kind": "大学统计 wiki，非论文"},
    },
    # 能当作“权威调查”引的、关于这类分级怎么看的两句话（它们是 A&P 自己的话，不是 Landis & Koch 的话）：
    "ap2008_black_art_quote": ("deciding what counts as an adequate level of agreement for a specific purpose is still little more than a black art"),
    "ap2008_no_universal_threshold_for_weighted_quote": ("once we start using weighted measures we cannot anymore interpret the value of α using traditional rules of thumb "
                                                          "such as those proposed by Krippendorff or by Landis and Koch."),
    "doewes_no_universal_value_quote": ("it is not possible to establish a single, universally accepted value for the statistic known as kappa."),
    "printable_table": False,
}

# ============================================================ 来源冲突：两个来源打架又定不了的（resolved=False，正文不印）
# 写法照 med_facts.py 的 TERMINOLOGY_CONFLICT；每条都是 resolved False。
SOURCE_CONFLICTS = {
    "assistments_student_count": {
        "what": "ASSISTments 2009–2010 skill builder 的学生数",
        "reading_a": "15,931（DKT 论文 Table 1）",
        "reading_b": "4,217（Xiong 2016、EdNet 论文 Table 1、PyKT Table 1 三处一致）",
        "checked_on": CHECKED_ON, "resolved": False,
        "what_to_do": "正文只印 4,217 并写明“多篇后续论文一致”，不印 15,931；或两个都不印。不得替 DKT 论文解释“为什么是 15,931”",
    },
    "assistments_record_counts": {
        "what": "同一份 2009–2010 skill builder 数据到底有多少行",
        "reading_a": "525,535 行含重复（Xiong）／ DKT 表 ‘526 K answers’",
        "reading_b": "401,757（Xiong 去重）／ 328,292（再去脚手架）／ 346,860（EdNet 与 PyKT 的 Table 1）",
        "checked_on": CHECKED_ON, "resolved": False,
        "what_to_do": "346,860 与 Xiong 的三种整理结果都对不上；它是否就是官方“修正版（one row per student-problem）”未核到。"
                      "正文只印“525,535 行里有 123,778 行重复（23.6%）”，不印 346,860 的来历",
    },
    "assistments_skill_count": {
        "what": "ASSISTments 2009–2010 技能数",
        "reading_a": "124（DKT、Xiong）",
        "reading_b": "123（EdNet 论文 Table 1、PyKT Table 1）",
        "checked_on": CHECKED_ON, "resolved": False,
        "what_to_do": "差 1 的原因未核到（可能是空标签的算法）；正文不印技能数，或写“约 124 个标签（各来源差 1）”",
    },
    "xiong_off_by_one": {
        "what": "Xiong 2016 自己的记录数",
        "reading_a": "401,757 − 73,466（脚手架行）= 328,291",
        "reading_b": "Table 6/7 印的是 328,292",
        "checked_on": CHECKED_ON, "resolved": False,
        "what_to_do": "差 1，原因未核到；本章不印 328,292，只印 123,778/525,535",
    },
    "ednet_headline": {
        "what": "EdNet 的标题规模",
        "reading_a": "摘要 131,417,236 次交互；引言/§2.1/Table 1(KT4)/README 为 131,441,538 次",
        "reading_b": "“131,441,538 interactions from 784,309 students”：784,309 是 KT1 的学生数，KT4 实际只有 297,915 名学生",
        "checked_on": CHECKED_ON, "resolved": False,
        "what_to_do": "正文只按层（KT1–KT4）分别印“该层的学生数与交互数”，不印“1.3 亿条来自 78 万学生”这种混层说法；"
                      "KT1 的 95,293,926 与正文 95,294,926 也差 1000，不印总数",
    },
    "landis_koch_table": {
        "what": "Landis & Koch 1977 的一致性分级表",
        "reading_a": "A&P 2008 Fig.1（对原图核过）：最低档 “Poor”（0.0 以下）、最高档 “Perfect”（0.8–1.0）",
        "reading_b": "Doewes 2023 Table 1：最低档 “<0 Less than chance agreement”、最高档 “0.81–1.00 Almost perfect agreement”；"
                     "CBU wiki：最低档 “0.00 Poor”（0.01 起才是 Slight）、最高档 “Almost Perfect”",
        "checked_on": CHECKED_ON, "resolved": False,
        "what_to_do": "原文（JSTOR 付费）取不到，三处转述的最低档标签/边界与最高档标签（Perfect 对 Almost perfect）不一致；中间四档标签与边界三处基本一致。正文**不印这张表**，"
                      "只印“常见的 kappa 强弱分级是约定俗成、转引自 Landis & Koch，且不同转述标签不同”，并改引 A&P 的 ‘black art’ 一句",
    },
    "corbett_anderson_year": {
        "what": "Corbett & Anderson 知识追踪论文的年份",
        "reading_a": "Springer 页面：Published December 1994，Volume 4，pages 253–278 (1994)",
        "reading_b": "文献中通行写作 1995（van de Sande 2013 等）",
        "checked_on": CHECKED_ON, "resolved": False,
        "what_to_do": "引用写“UMUAI 4: 253–278”，年份按 Springer 页面的 1994 并括注“常被引作 1995”；不在正文里展开这个差异",
    },
    "turnitin_numbers": {
        "what": "Turnitin 官方假阳性口径",
        "reading_a": "摘要工具对官方 FAQ 页的转述：文档级低于 1%（AI 文字占 20% 以上时）",
        "reading_b": "摘要工具对 2023-06-14 官方博客的转述：句子级约 4%",
        "checked_on": CHECKED_ON, "resolved": False,
        "what_to_do": "两条都是转述，逐字原文未取到、且不同口径（文档级/句子级）并存；付印前必须在真浏览器里打开官方页逐字核；核准前正文不印任何 Turnitin 数字",
    },
}

# ============================================================ 本章明确不印 / 未核到
# 每项: {"reason": 为什么不印, "field": 对应字段在本模块的路径（元组）；该字段必须是 None，纯政策类没有字段则写 None}
NOT_PRINTED = {
    "khajah_share_of_gap": {
        "reason": "Khajah 等估计“DKT 论文报告的 BKT 与 DKT 之差里有 31.6% 来自 BKT 的 AUC 算法有偏”：这个比例是拿 Piech 论文的 BKT 数与自己复现的 BKT 数相减得来的，"
                  "属于跨论文数值，本章不印；只印“AUC 合并算还是按技能平均算会差”这一层口径",
        "field": None},
    "cross_paper_auc": {
        "reason": "不同论文的 AUC（DKT 0.86、各复现 0.7–0.8 区间、Khajah 的 BKT 变体等）一律不比较：数据集版本、去重与否、"
                  "是否含脚手架题、划分方式、AUC 是按全部作答合并算还是按技能平均，各论文都不同；本模块一个 AUC 数值都不存",
        "field": None},
    "vendor_self_reported_effects": {
        "reason": "任何厂商、学校、地方项目的自报效果（“成绩提升”“准确率 99%”“教师工作量下降”）——口径不可核，一概不收",
        "field": None},
    "assistments_counts_on_official_page": {
        "reason": "官方数据页不给行数/学生数/题数；条数只能来自论文，且各论文不一致",
        "field": ("ASSISTMENTS_OFFICIAL", "skill_builder_2009_2010", "counts_on_official_page")},
    "assistments_skill_tag_authorship": {
        "reason": "官方页没说知识点标签是谁标的；只有 Xiong 一句 ‘content creator’",
        "field": ("ASSISTMENTS_OFFICIAL", "skill_builder_2009_2010", "who_assigns_skill_tags")},
    "assistments_2015_correctness_definition": {
        "reason": "2015 skill builder 官方页没定义“答对”",
        "field": ("ASSISTMENTS_OFFICIAL", "skill_builder_2015", "correctness_definition_on_page")},
    "assistments_corrected_file_update_date": {
        "reason": "官方页的“修正版”更新说明没写日期",
        "field": ("ASSISTMENTS_OFFICIAL", "skill_builder_2009_2010", "update_date_on_page")},
    "assistments_corrected_vs_346860": {
        "reason": "346,860 是否就是官方修正版的行数：未核到（与 Xiong 三种整理结果都对不上）",
        "field": None},
    "ednet_expert_annotation_process": {
        "reason": "EdNet 的 tag 是 ‘expert-annotated’，但谁标、几人、一致性如何，README 与论文都没说",
        "field": ("EDNET", "expert_annotation_process_described")},
    "ednet_correctness_rule": {
        "reason": "README 没有显式写“答对＝作答等于正确答案”；本书据两张表推出，不得写成官方原话",
        "field": ("EDNET", "correctness_rule_stated_in_readme")},
    "ednet_headline_scale": {
        "reason": "EdNet 的标题规模（1.3 亿条/78 万学生）混了 KT1 与 KT4 的口径，摘要与正文还差 24,302 条；只按层印",
        "field": None},
    "junyi_everything": {
        "reason": "Junyi Academy 的官方说明（DataShop/官方 Kaggle 页）本次没取到：版本、交互条数、学生数、题目数、时间段、标注来源全部未核到；"
                  "EdNet 论文里的转述不是原始来源，不印",
        "field": ("JUNYI", "interactions")},
    "junyi_label_source": {
        "reason": "Junyi 知识图谱/先修关系是谁建的：官方说明未取到",
        "field": ("JUNYI", "knowledge_map_authors")},
    "bkt_original_text": {
        "reason": "Corbett & Anderson 原始论文全文付费、本次取不到：guess/slip 的逐字原文未核到；只有 van de Sande 2013 的复述",
        "field": ("BKT", "guess_definition_verbatim_from_original")},
    "bkt_slip_original_text": {
        "reason": "同上，slip 的逐字原文未核到",
        "field": ("BKT", "slip_definition_verbatim_from_original")},
    "bkt_mastery_threshold": {
        "reason": "“P(L) 达到 0.95 判掌握”之类的阈值：原始论文未取到，不印",
        "field": ("BKT", "mastery_threshold_in_original")},
    "dkt_split_unit_in_paper": {
        "reason": "DKT 论文正文只写 5-fold cross validation，没写按学生还是按题切；Khajah 说他们用的是作者发布的 train/test 划分；"
                  "所以“DKT 是按学生划分的”不得写成论文原话",
        "field": ("DKT_PAPER", "folds_split_by_student_stated_in_paper")},
    "pykt_leak_inflation_unit": {
        "reason": "PyKT 的 8.38% / 13.09% 单位是 AUC 百分点还是相对百分比，论文没写清；本章自己用合成数据演示泄漏，不印这两个数",
        "field": ("KT_REPLICATIONS", "pykt2022", "leak_inflation_unit_checked")},
    "pipl_amendments": {
        "reason": "个人信息保护法 2021 年通过以来是否修订：本次没有专门查，页面上没有修订说明，不下“从未修订”的断言",
        "field": ("PIPL", "amended_since_2021_checked")},
    "moe_genai_guide_official_text": {
        "reason": "《中小学生成式人工智能使用指南(2025年版)》教育部官网原文本次未取到，只有中国教育在线转载；付印前须回官网核发文主体与逐字",
        "field": ("MOE_GENAI_GUIDE_2025", "official_host_text_obtained")},
    "moe_circular_on_ai_education": {
        "reason": "教育部办公厅《关于加强中小学人工智能教育的通知》（2025 年版指南文中提及）的官方原文：未取到",
        "field": None},
    "ferpa_scope": {
        "reason": "FERPA 适用范围（34 CFR §99.1：哪些机构受约束）本次没读，不下“所有学校都适用”的断言",
        "field": None},
    "openai_challenge_set": {
        "reason": "OpenAI 页面没说“挑战集”多大、怎么挑，也没说 26%/9% 对应哪个阈值；这两个数只能原样引用并注明“厂商自报、口径不全”",
        "field": ("OPENAI_AI_CLASSIFIER", "challenge_set_composition_described")},
    "openai_threshold": {
        "reason": "26%/9% 对应的置信阈值：页面没说",
        "field": ("OPENAI_AI_CLASSIFIER", "threshold_for_those_rates_stated")},
    "turnitin_document_level": {
        "reason": "Turnitin 文档级假阳性官方原话：直连返回 403，只有摘要工具的转述，逐字原文未取到",
        "field": ("TURNITIN", "document_level_fpr_statement_verbatim")},
    "turnitin_sentence_level": {
        "reason": "Turnitin 句子级假阳性官方原话：同上",
        "field": ("TURNITIN", "sentence_level_fpr_statement_verbatim")},
    "turnitin_display_threshold": {
        "reason": "Turnitin 报告里低于 20% 不显示分数等规则的官方原话：同上",
        "field": ("TURNITIN", "display_threshold_statement_verbatim")},
    "turnitin_eval_set": {
        "reason": "Turnitin 假阳性率是在什么数据集上测的：官方原话未取到",
        "field": ("TURNITIN", "evaluation_set_description_verbatim")},
    "liang_us_8th_numeric": {
        "reason": "Liang 等对美国八年级作文只写 ‘near-perfect accuracy’，没给数值；不补数",
        "field": ("LIANG_2023_DETECTORS", "us_8th_grade_numeric_rate")},
    "liang_detector_names": {
        "reason": "Liang 等评测的七个检测器的名称与版本：本次没抄；且评测在 2023 年上半年，不能当作今天工具的假阳性率",
        "field": ("LIANG_2023_DETECTORS", "detector_names_recorded")},
    "liang_exam_conditions": {
        "reason": "Liang 的 91 篇托福作文是否在考场条件下写成：论文没说",
        "field": ("LIANG_2023_DETECTORS", "toefl_exam_conditions_stated")},
    "cohen_1960_text": {
        "reason": "Cohen 1960 原文（SAGE 付费）本次取不到；公式取自 Artstein & Poesio 2008 与 Doewes 2023 两处论文正文，两处一致",
        "field": ("KAPPA", "cohen_1960", "definition_verbatim_from_original")},
    "landis_koch_table_original": {
        "reason": "Landis & Koch 1977 分级表原文取不到，三处转述标签/分界不一致（SOURCE_CONFLICTS）；正文不印这张表",
        "field": ("LANDIS_KOCH_1977", "table_verbatim_from_original")},
    "landis_koch_arbitrary_remark": {
        "reason": "“作者自己说这些分界是主观的”的原话：原文取不到，没核到；A&P 的 ‘black art’ 是 A&P 的话，不是 Landis & Koch 的话",
        "field": ("LANDIS_KOCH_1977", "authors_remark_that_cutoffs_are_arbitrary_verbatim")},
    "qwk_070_original": {
        "reason": "“人机 QWK 至少 0.70 才可接受”：只有 Doewes 转引 Williamson 等的一句，原始出处未取到；不印为标准",
        "field": ("WEIGHTED_KAPPA", "acceptance_criterion_original_obtained")},
    "doewes_qwk_values_across_papers": {
        "reason": "各 AES 论文报告的 QWK 数值（数据集、提示、评分量表各不相同）不比较；本模块不存任何 AES 系统的 QWK 数值",
        "field": None},
    "human_ai_drift_literature": {
        "reason": "“同一份答卷两次评分的漂移”（程序 6 的第三个数）的文献数值：未查，本章用自己的程序在合成/公开数据上测",
        "field": None},
}

# ============================================================ 校验
# 键里出现这些字样一律视为在收“提升/超过教师”类数字（扫描的是键，不是值）
_FORBIDDEN_KEY = re.compile(
    r"(提升|增益|超过教师|超越教师|优于教师|胜过教师|成绩提高|效果显著|"
    r"outperform|beats?_teacher|vs_teacher|than_teacher|improv|uplift|boost|(?<![a-z])lift|"
    r"learning_gain|score_gain|gain_pct|(?<![a-z])gain(?![a-z])|effect_size|efficacy|vendor_accuracy|accuracy_claim|"
    r"time_saved|workload_reduc|retention_rate|dropout_reduc)", re.I)

_FACT_DICTS = {
    "ASSISTMENTS_OFFICIAL": ASSISTMENTS_OFFICIAL, "ASSISTMENTS_2009_DUPLICATION": ASSISTMENTS_2009_DUPLICATION,
    "ASSISTMENTS_2009_COUNTS_BY_SOURCE": ASSISTMENTS_2009_COUNTS_BY_SOURCE, "EDNET": EDNET,
    "EDNET_INTERNAL_INCONSISTENCIES": EDNET_INTERNAL_INCONSISTENCIES, "JUNYI": JUNYI,
    "BKT": BKT, "DKT_PAPER": DKT_PAPER, "KT_REPLICATIONS": KT_REPLICATIONS,
    "FERPA": FERPA, "PIPL": PIPL, "MOE_ACTION_PLAN_2026": MOE_ACTION_PLAN_2026, "MOE_GENAI_GUIDE_2025": MOE_GENAI_GUIDE_2025,
    "OPENAI_AI_CLASSIFIER": OPENAI_AI_CLASSIFIER, "TURNITIN": TURNITIN, "LIANG_2023_DETECTORS": LIANG_2023_DETECTORS,
    "KAPPA": KAPPA, "WEIGHTED_KAPPA": WEIGHTED_KAPPA, "LANDIS_KOCH_1977": LANDIS_KOCH_1977,
    "SOURCE_CONFLICTS": SOURCE_CONFLICTS, "NOT_PRINTED": NOT_PRINTED,
}


def _walk_keys(obj, path=""):
    if isinstance(obj, dict):
        for k, v in obj.items():
            p = f"{path}.{k}" if path else str(k)
            yield p, str(k)
            yield from _walk_keys(v, p)


def _get(path):
    cur = globals()[path[0]]
    for p in path[1:]:
        cur = cur[p]
    return cur


def check() -> None:
    """最容易被引错的几条，用断言钉住。核不到的必须 is None；法规必须有 checked_on；自报效果类键直接 raise。"""
    # ---- 零、没有任何“提升/增益/超过教师”类键；也没有 AUC 数值字段
    for name, d in _FACT_DICTS.items():
        for full, key in _walk_keys(d):
            if _FORBIDDEN_KEY.search(key):
                raise ValueError(f"{name}.{full}：本章不收任何厂商/学校/地方项目的自报效果（提升、增益、超过教师……）")
    # ---- 零·二、AUC 数值字段：键里带 auc 且值是数字（非布尔）的一律拒绝——本模块只存口径、不存 AUC 数值
    def _numeric_auc(obj, path=""):
        if isinstance(obj, dict):
            for k, v in obj.items():
                p = f"{path}.{k}" if path else str(k)
                if "auc" in str(k).lower() and isinstance(v, (int, float)) and not isinstance(v, bool):
                    raise ValueError(f"{p}：本章不存任何 AUC 数值（跨论文不可比），只存口径")
                _numeric_auc(v, p)
    for name, d in _FACT_DICTS.items():
        _numeric_auc(d, name)

    # ---- 一、NOT_PRINTED：登记的字段必须真是 None（核不到就不许有值）
    for k, rec in NOT_PRINTED.items():
        assert set(rec) == {"reason", "field"} and rec["reason"], f"{k}: NOT_PRINTED 条目必须有 reason 与 field"
        if rec["field"] is not None:
            assert _get(rec["field"]) is None, f"{k}: NOT_PRINTED 登记的字段 {rec['field']} 必须是 None，不许用记忆填"
    for must in ("cross_paper_auc", "vendor_self_reported_effects", "junyi_everything", "bkt_original_text",
                 "turnitin_document_level", "landis_koch_table_original", "ednet_headline_scale"):
        assert must in NOT_PRINTED, f"{must} 必须留在 NOT_PRINTED 里"

    # ---- 二、ASSISTments：官方页不给条数；重复行问题自洽
    sb = ASSISTMENTS_OFFICIAL["skill_builder_2009_2010"]
    assert sb["duplicated_records_acknowledged_on_official_page"] and sb["corrected_file_exists"]
    assert sb["hint_use_marked_incorrect"] and sb["mastery_n_normally"] == 3
    assert sb["counts_on_official_page"] is None and sb["who_assigns_skill_tags"] is None
    assert ASSISTMENTS_OFFICIAL["skill_builder_2015"]["skill_builders_included"] == 100
    assert ASSISTMENTS_OFFICIAL["school_data_2012_13_with_affect"]["affect_columns_are_detector_predictions"], \
        "2012–13 的情绪列是检测器预测值，不是人工标注真值"
    dup = ASSISTMENTS_2009_DUPLICATION
    assert dup["rows_original_file"] - dup["duplicate_rows"] == dup["variants"]["09-10 (a)"]["records"] == 401_757, "去重后的行数必须自洽"
    assert round(dup["duplicate_rows"] / dup["rows_original_file"] * 100, 1) == dup["duplicate_share_pct_reported"] == 23.6
    # Xiong 的 (a)→(b) 少了 73,466 行脚手架，但表上印的是 328,292，差 1：记在 SOURCE_CONFLICTS，不许默默改
    assert dup["variants"]["09-10 (a)"]["records"] - dup["scaffolding_rows"] == 328_291 != dup["variants"]["09-10 (b)"]["records"] == 328_292
    assert not SOURCE_CONFLICTS["xiong_off_by_one"]["resolved"]
    assert dup["xiong_split"] == "5-fold, student level" and dup["multi_skill_tag_repeats_sequences"]
    assert ASSISTMENTS_2009_COUNTS_BY_SOURCE["official_page"] is None
    # 学生数 15,931 对 4,217：冲突没解决之前正文不印 15,931
    cnt = ASSISTMENTS_2009_COUNTS_BY_SOURCE
    assert cnt["piech2015_table1"]["students"] != cnt["xiong2016_raw_file"]["students"] == cnt["ednet_paper_table1"]["students"] \
        == cnt["pykt_table1_original"]["sequences"] == 4_217
    assert cnt["ednet_paper_table1"]["logs"] == cnt["pykt_table1_original"]["interactions"] == 346_860
    assert cnt["ednet_paper_table1"]["tags"] == cnt["pykt_table1_original"]["kcs"] == 123 != cnt["xiong2016_raw_file"]["skills"] == 124

    # ---- 三、EdNet：按层自洽；标题数字混层；标签来源
    lv = EDNET["levels"]
    for k, r in lv.items():
        assert r["students"] == r["readme_files"], f"{k}: README 文件数＝学生数（按学生分文件）"
    assert lv["KT3"]["interactions"] > lv["KT2"]["interactions"], "KT3 ⊃ KT2（多了读讲解/看视频）"
    assert lv["KT4"]["interactions"] > lv["KT3"]["interactions"] and lv["KT3"]["students"] == lv["KT4"]["students"]
    assert lv["KT1"]["students"] > lv["KT4"]["students"], "KT1 学生数远多于 KT4（KT2–4 从 2018-08 才开始记完整行为）"
    inc = EDNET_INTERNAL_INCONSISTENCIES
    assert inc["headline_mixes_levels"] and not inc["resolved"]
    assert inc["headline_pair"] == (lv["KT4"]["interactions"], lv["KT1"]["students"]), "标题那一对数字正是 KT4 交互数 + KT1 学生数"
    assert inc["interactions_abstract_vs_body"]["abstract"] != inc["interactions_abstract_vs_body"]["body_table_readme"] == lv["KT4"]["interactions"]
    assert inc["kt1_interactions_text_vs_table"]["table1"] == lv["KT1"]["interactions"] != inc["kt1_interactions_text_vs_table"]["text_and_readme"]
    assert EDNET["answer_recorded_by_system"] and EDNET["skill_tags_expert_annotated"]
    assert EDNET["expert_annotation_process_described"] is None and EDNET["correctness_rule_stated_in_readme"] is None
    assert EDNET["tags_kt1_kt2"] != EDNET["tags_kt3_kt4"]
    # Junyi：官方没取到 → 全 None，二手数据不许印
    assert not JUNYI["official_description_obtained"] and not JUNYI["secondary_is_printable"]
    for f in ("version_name", "interactions", "students", "exercises", "collection_period", "knowledge_map_authors", "label_source"):
        assert JUNYI[f] is None, f"JUNYI.{f}: 官方说明未取到，必须 None"

    # ---- 四、知识追踪口径
    assert not BKT["original_text_obtained"] and BKT["guess_definition_verbatim_from_original"] is None
    assert BKT["springer_page_year"] != BKT["commonly_cited_year"] and not SOURCE_CONFLICTS["corbett_anderson_year"]["resolved"]
    assert BKT["restatement"]["valid_param_constraint"] == "P(G) + P(S) < 1" and BKT["restatement"]["no_forgetting"]
    assert DKT_PAPER["metric"] == "AUC" and not DKT_PAPER["auc_computation_described_in_paper"]
    assert DKT_PAPER["folds_split_by_student_stated_in_paper"] is None
    assert DKT_PAPER["assistments_students_table1"] != cnt["xiong2016_raw_file"]["students"]
    assert not DKT_PAPER["released_code_has_lstm_as_of_readme_checked"]
    kr = KT_REPLICATIONS
    assert kr["xiong2016"]["split"] == "5-fold student level cross-validation" and kr["pykt2022"]["split_unit"] == "student"
    assert kr["khajah2016"]["auc_pooled_over_all_trials"] and kr["khajah2016"]["authors_attribute_part_of_reported_gap_to_auc_procedure"]
    assert "khajah_share_of_gap" in NOT_PRINTED
    assert kr["pykt2022"]["leak_inflation_unit_checked"] is None
    assert kr["pykt2022"]["avg_kcs_per_question"]["ASSISTments2009"] > kr["pykt2022"]["avg_kcs_per_question"]["NIPS34"], \
        "泄漏越严重的数据集，平均每题 KC 数越多（PyKT 自己的解释）"

    # ---- 五、法规：checked_on 必填、此后可能已变、有原文链接
    regs = [("FERPA." + k, v) for k, v in FERPA.items() if isinstance(v, dict)]
    regs += [("PIPL", PIPL), ("MOE_ACTION_PLAN_2026", MOE_ACTION_PLAN_2026), ("MOE_GENAI_GUIDE_2025", MOE_GENAI_GUIDE_2025)]
    for name, r in regs:
        assert r.get("checked_on") == CHECKED_ON or re.fullmatch(r"20\d\d-\d\d-\d\d", r.get("checked_on", "")), f"{name}: 法规必须有 checked_on"
        assert r.get("may_have_changed_since") is True, f"{name}: 必须注明此后可能已变"
        assert r.get("url") or r.get("reprint_url"), f"{name}: 必须有原文链接"
    assert PIPL["art_nums_checked"] == (28, 29, 31, 73, 74) and PIPL["effective"] == "2021-11-01"
    assert "不满十四周岁" in PIPL["art_31_para1"] and "父母或者其他监护人的同意" in PIPL["art_31_para1"]
    assert "不满十四周岁未成年人的个人信息" in PIPL["art_28_sensitive"], "第二十八条把不满十四周岁未成年人个人信息列为敏感个人信息"
    assert PIPL["age_threshold"] == 14 and PIPL["amended_since_2021_checked"] is None
    assert "legitimate educational interests" in FERPA["reg_school_official_exception"]["text_a"]
    assert FERPA["reg_school_official_exception"]["three_conditions"] == 3
    assert "directly related to a student" in FERPA["statute"]["education_records_text"].lower() or \
        "directly related to a student" in FERPA["statute"]["education_records_text"]
    assert FERPA["scope_99_1_read"] is False
    assert MOE_ACTION_PLAN_2026["doc_no"] == "教科信〔2026〕1号" and not MOE_ACTION_PLAN_2026["contains_quantified_targets"]
    assert "泄露隐私" in MOE_ACTION_PLAN_2026["item_16_safety"]
    assert MOE_GENAI_GUIDE_2025["printable"] is False and MOE_GENAI_GUIDE_2025["official_host_text_obtained"] is None

    # ---- 六、AI 写作检测：厂商自报只能当“连它自己都说不可靠”引；Turnitin 逐字原话全部未核到
    oc = OPENAI_AI_CLASSIFIER
    assert oc["vendor_self_report"] and not oc["printable_as_performance_claim"]
    assert oc["self_reported_true_positive_pct"] == 26 and oc["self_reported_false_positive_pct"] == 9
    assert oc["discontinued_on"] == "2023-07-20" and "low rate of accuracy" in oc["discontinued_quote"]
    assert oc["discontinued_notice_is_added_to_original_post"] and oc["published"] < oc["discontinued_on"]
    assert oc["challenge_set_composition_described"] is None and oc["threshold_for_those_rates_stated"] is None
    assert oc["short_text_threshold_chars"] == 1000
    tn = TURNITIN
    assert not tn["verbatim_obtained"] and not tn["printable"] and tn["vendor_self_report"]
    for f in ("document_level_fpr_statement_verbatim", "sentence_level_fpr_statement_verbatim",
              "display_threshold_statement_verbatim", "evaluation_set_description_verbatim"):
        assert tn[f] is None, f"TURNITIN.{f}: 逐字原话未取到，必须 None"
    assert not SOURCE_CONFLICTS["turnitin_numbers"]["resolved"]
    lg = LIANG_2023_DETECTORS
    assert lg["toefl_essays"] == 91 and lg["us_8th_grade_essays"] == 88 and lg["n_detectors"] == 7
    assert round(lg["unanimously_flagged_toefl_n"] / lg["toefl_essays"] * 100, 2) == lg["unanimously_flagged_toefl_pct"] == 19.78
    assert round(lg["flagged_by_at_least_one_toefl_n"] / lg["toefl_essays"] * 100, 2) == lg["flagged_by_at_least_one_toefl_pct"] == 97.80
    assert lg["small_single_source_corpus"] and not lg["printable_as_current_tool_rate"] and lg["us_8th_grade_numeric_rate"] is None

    # ---- 七、一致性指标
    assert KAPPA["formula"] == "kappa = (Po - Pe) / (1 - Pe)" and KAPPA["zero_means_chance_agreement"] and KAPPA["can_be_negative"]
    assert KAPPA["cohen_1960"]["definition_verbatim_from_original"] is None and not KAPPA["cohen_1960"]["original_text_obtained"]
    ex = KAPPA["percent_agreement_example"]
    assert abs(ex["chance_agreement_calc"] - ex["chance_agreement"]) < 1e-9, "95%/5% 的例子：随机一致率 0.9025+0.0025=0.905"
    wk = WEIGHTED_KAPPA
    assert wk["qwk_is_quadratic_weighted_kappa"] and wk["weights_are_a_free_choice"]
    assert wk["acceptance_criterion_qwk_min"] == 0.70 and wk["acceptance_criterion_source_is_secondary"] \
        and not wk["acceptance_criterion_printable"] and wk["acceptance_criterion_original_obtained"] is None
    lk = LANDIS_KOCH_1977
    assert not lk["original_text_obtained"] and lk["table_verbatim_from_original"] is None and not lk["printable_table"]
    assert lk["authors_remark_that_cutoffs_are_arbitrary_verbatim"] is None and lk["authors_remark_can_be_assumed"] is False, \
        "‘作者自己说分界是主观的’没有取到原话，不许当事实写"
    labs = [tuple(v["labels"]) for v in lk["reproductions"].values()]
    assert len(set(labs)) == len(labs), "三处转述的标签互不相同——这正是冲突"
    assert not SOURCE_CONFLICTS["landis_koch_table"]["resolved"]

    # ---- 八、冲突登记簿：每条都必须 resolved False 且写明怎么办
    for k, c in SOURCE_CONFLICTS.items():
        assert c["resolved"] is False, f"{k}: 打架没解决，正文不印"
        assert c["checked_on"] == CHECKED_ON and c["what_to_do"] and c["reading_a"] and c["reading_b"]
    assert len(SOURCE_CONFLICTS) == 8


check()

if __name__ == "__main__":
    check()
    print("ok")
