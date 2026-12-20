"""第 27 章（金融）要印的公开数字与官方口径，一处定义、处处引用。

出处逐条记在
`docs/教材/人工智能/参考/第27章_金融AI原始数字资料_2026-12.md`（建卡 2026-12-19）。

纪律与第 17—26 章同：只收**官方法规与监管指引、官方统计、论文正文、公开数据集官方说明**给出的
原始值；机构研报、媒体报道、厂商材料一律不算。每条都要有口径（谁发布的、适用对象、统计期、
定义是什么）；缺哪一样，值可以留着，但缺的那个口径字段必须写 `None`，并进 `NOT_PRINTED`；
核不到的字段写 `None`。**不许用记忆里的数填空。**

本章另有两条自己的纪律：
  * **本书不印任何收益率**——任何策略、基金、回测的收益率、夏普比率、超额收益，一个都不收；
    本模块里**连字段位置都不留**（`check()` 会扫描所有字段名，出现这类字段就报错）。
  * **不收跨研究的“某模型比某模型准多少”**。

本章最要紧的口径有三份：
  * 模型风险管理指引（美联储 SR 11-7 已于 2026-04-17 被 SR 26-2 取代，见 `MRM_SR26_2`）
  * 公开信用卡欺诈数据集的**匿名化口径**：28 个特征是主成分变换后的匿名特征，
    只有时间与金额是原始的（见 `ULB_FRAUD`）
  * 自动化决策的法条（见 `GDPR_ART22`、`PIPL`）与信贷被拒要告知具体理由（见 `REG_B`）

英文原话一律逐字引；括号里是条款号。**付印前所有英文原话回原页逐字核一遍**（抓取工具对每段引文有
长度上限，本模块里的原话都是不超过上限的片段，不是整句的，已在各条注释里标明）。
"""
from __future__ import annotations

# ================================================= 一、模型风险管理指引（27.5 节骨架）

# 旧指引：美联储 SR 11-7（2011-04-04）。**已被 SR 26-2 取代**——流传的“SR 11-7 是现行指引”是过时说法。
MRM_SR11_7 = {
    "issuer": "Board of Governors of the Federal Reserve System（OCC 同期以 OCC 2011-12 发布）",
    "letter": "SR 11-7",
    "subject": "Guidance on Model Risk Management",
    "date": "2011-04-04",
    "status": "superseded",                    # 被 SR 26-2 “supersedes and replaces”
    "superseded_by": "SR 26-2",
    # 以下为原文片段（页码为 PDF 页）；每条都是片段，不是整句
    "model_def_fragment": "quantitative method, system, or approach",            # p.2 “model” 的定义片段
    "model_def_qualitative": "covers quantitative approaches whose inputs are partially or wholly qualitative",  # p.2
    "model_def_full_sentence": None,           # 整句逐字原文本次未取全——付印前回 PDF 补
    "model_risk": ("the potential for adverse consequences from decisions based on incorrect or "
                   "misused model outputs and reports."),                           # p.2
    "model_risk_sources": ("a model may have fundamental errors and produce inaccurate outputs",
                           "a model may be used incorrectly or inappropriately"),   # p.2 两个来源
    "effective_challenge": "critical analysis by objective, informed parties that can identify model limitations",  # p.2
    "effective_challenge_depends": "Effective challenge depends on a combination of incentives, competence, and influence.",  # p.2
    "validation_independence": "Validation involves a degree of independence from model development and use.",   # p.3
    "validation_review": "subject to critical review by an independent party",      # p.3
    "validation_core_elements": ("Evaluation of Conceptual Soundness", "Ongoing Monitoring",
                                 "Outcomes Analysis"),                              # pp.3—4，三要素
    "materiality": ("As is generally the case with other risks, materiality is an important "
                    "consideration in model risk management."),                     # p.2
    "board": "Board members should ensure that the level of model risk is within their tolerance.",  # p.4
    "internal_audit": ("internal audit function should assess the overall effectiveness of the "
                       "model risk management framework"),                          # p.4（片段）
    "three_lines_of_defense_phrase": None,     # 全文未见“三道防线”提法（抓取核对）——不许说 SR 11-7 规定了三道防线
    "ref": "federalreserve.gov/supervisionreg/srletters/sr1107.pdf（与 sr1107.htm 页头）",
}

# 现行指引：美联储 SR 26-2（2026-04-17，三家联合）。
MRM_SR26_2 = {
    "issuer": "Federal Reserve Board / OCC / FDIC（跨部门指引；美联储以 SR 26-2 发布）",
    "letter": "SR 26-2",
    "subject": "Revised Guidance on Model Risk Management",
    "date": "2026-04-17",
    "supersedes": ("SR 11-7（2011-04-04）", "SR 21-8（2021-04-09）"),
    "supersede_phrase": "supersedes and replaces SR letter 11-7",                   # 转发函 p.1
    "most_relevant_above_usd_bn_assets": 30,   # “most relevant to banking organizations with over $30”[billion]，片段在 “$30” 处截断，单位取自页面摘要
    # 定义（附件 p.4）。**两个片段连起来才是整句的前半**
    "model_def_part1": "the term “model” refers to a complex quantitative method, system, or approach that applies statistical,",
    "model_def_part2": "economic, or financial theories to process input data into quantitative estimates.",
    "model_def_excludes": "simple arithmetic calculations, such as those found within spreadsheets",
    "model_def_has_complex": True,             # 新定义里多了 “complex”，旧定义片段里没有
    "model_risk_fragment": "The term “model risk” refers to the potential for adverse financial consequences associated with models,",  # p.4，片段到逗号
    "model_risk_says_financial": True,         # 新指引写 “adverse financial consequences”；旧指引写 “adverse consequences”
    "effective_challenge": "effective challenge,” which refers to the critical analysis conducted by objective experts who evaluate model risk",  # p.6
    "independence": "sufficient independence to maintain objectivity, as well as the organizational standing and influence to effect any change.",  # p.6
    "ai_scope_fn3": ("Generative AI and agentic AI models are novel and rapidly evolving.",
                     "As such, they are not within the scope of this guidance."),   # 附件 p.4 脚注 3
    "ai_in_scope_fragment": ("the principles described in this guidance apply to traditional "
                             "statistical and quantitative models", "and non-generative, non-agentic AI models."),  # 脚注 3
    "machine_learning_named": False,           # 页面不出现 “machine learning”——只说“非生成式、非代理式的 AI 模型”
    "not_enforceable": "does not set forth enforceable standards or prescriptive requirements",  # 第一节（片段）
    "three_lines_of_defense_phrase": None,     # 新指引同样不使用“三道防线”提法
    "validation_core_elements": ("validation", "ongoing monitoring", "outcomes analysis"),  # 第五节，名称取自页面摘要，非逐字
    "ref": "federalreserve.gov/supervisionreg/srletters/SR2602.pdf、SR2602.htm、"
           "federalreserve.gov/frrs/guidance/supervisory-guidance-on-model-risk-management.htm",
}

# ================================================= 二、自动化决策的法条（27.5 节）

# 欧盟 GDPR 第 22 条。文本取自 legislation.gov.uk 的 “adopted” 版（英国国家档案馆发布的
# Regulation (EU) 2016/679 原始通过版）；EUR-Lex 原页本次未取到。
GDPR_ART22 = {
    "instrument": "Regulation (EU) 2016/679, Article 22",
    "title": "Automated individual decision-making, including profiling",
    "para1": ("The data subject shall have the right not to be subject to a decision based solely on "
              "automated processing, including profiling, which produces legal effects concerning "
              "him or her or similarly significantly affects him or her."),         # 22(1)（两片段拼接）
    "para2_exceptions": ("is necessary for entering into, or performance of, a contract between the "
                         "data subject and a data controller;",
                         "is authorised by Union or Member State law to which the controller is subject",
                         "is based on the data subject's explicit consent."),       # 22(2)(a)(b)(c)
    "n_exceptions": 3,
    "para3_safeguards": ("at least the right to obtain human intervention on the part of the controller",
                         "to express his or her point of view and to contest the decision."),  # 22(3)
    "para3_has_explanation_right": False,      # 第 22 条正文**没有**写“获得解释”——“解释”在序言 71 里
    "para4_special_categories": "shall not be based on special categories of personal data referred to in Article 9(1),",  # 22(4)（片段）
    "recital71_text": None,                    # 序言 71（含 “obtain an explanation of the decision reached”）官方站点原文本次未核到
    "ref": "legislation.gov.uk/eur/2016/679/article/22/adopted（2026-12 取）",
}

# 欧盟委员会官方说明页：信贷是它自己举的例子
EC_ADM_PAGE = {
    "rule": "individuals should not be subject to a decision that is based solely on automated processing",
    "loan_example": "an automatic processing may lead to the refusal of an online credit application",
    "review_before_communicating": "needs to review the said decision before communicating to the prospective client",
    "ref": "commission.europa.eu → Are there restrictions on the use of automated decision-making?",
}

# 欧盟法院 SCHUFA 案：评分本身算不算“决定”
CJEU_SCHUFA = {
    "case": "C-634/21, OQ v Land Hessen（SCHUFA Holding AG 参加）",
    "court": "Court of Justice of the European Union, First Chamber",
    "date": "2023-12-07",
    "holding_fragments": ("must be interpreted as meaning that the automated establishment, by a credit information agency,",
                          "constitutes 'automated individual decision-making' within the meaning of that provision,",
                          "where a third party, to which that probability value is transmitted, draws strongly on that probability value",
                          "to establish, implement or terminate a contractual relationship with that person."),
    "text_is_provisional": True,               # 所取副本标 “Provisional text”，且是成员国监管机关站点上的副本，非法院原站
    "ref": "CJEU 判决书英文临时文本（collab.dpa.gr 上的副本）；付印前回 curia.europa.eu 核最终文本",
}

# 中国《个人信息保护法》
PIPL = {
    "adopted": "2021-08-20",                   # 第十三届全国人大常委会第三十次会议通过
    "effective": "2021-11-01",                 # 第七十四条
    "art24_para1": "个人信息处理者利用个人信息进行自动化决策，应当保证决策的透明度和结果公平、公正，不得对个人在交易价格等交易条件上实行不合理的差别待遇。",
    "art24_para2": "通过自动化决策方式向个人进行信息推送、商业营销，应当同时提供不针对其个人特征的选项，或者向个人提供便捷的拒绝方式。",
    "art24_para3": "通过自动化决策方式作出对个人权益有重大影响的决定，个人有权要求个人信息处理者予以说明，并有权拒绝个人信息处理者仅通过自动化决策的方式作出决定。",
    "art24_n_paras": 3,
    "art73_2_definition": "自动化决策，是指通过计算机程序自动分析、评估个人的行为习惯、兴趣爱好或者经济、健康、信用状况等，并进行决策的活动。",
    "credit_named_in_definition": True,         # 定义里点名了“信用状况”
    "credit_specific_rule": None,              # 征信相关专门规定中的“告知拒绝理由”条款——本次未核到
    "ref": "国家互联网信息办公室 cac.gov.cn/2021-08/20/c_1631050028355286.htm，第二十四条、第七十三条第（二）项、第七十四条",
}

# ================================================= 三、信贷被拒要不要告知理由（27.5 节）

REG_B = {
    "instrument": "12 CFR § 1002.9（Regulation B，实施《平等信贷机会法》ECOA）",
    "issuer": "Consumer Financial Protection Bureau",
    "timing_days": 30,                          # (a)(1)(i)：收到完整申请后 30 天内通知
    "must_be_in_writing": "A notification given to an applicant when adverse action is taken shall be in writing",  # (a)(2)（片段）
    "contents": ("a statement of the action taken",
                 "a statement of specific reasons for the action taken",
                 "A disclosure of the applicant's right to a statement of specific reasons within 30 days"),  # (a)(2)；后两项二选一
    "reasons_must_be_specific": "must be specific and indicate the principal reason(s) for the adverse action.",  # (b)(2)
    "insufficient_example": "Statements that the adverse action was based on the creditor's internal standards or policies",  # (b)(2)：“insufficient”
    "page_date": None,                          # CFPB 页面“current regulation”，未标日期；付印前回 eCFR 取日期
    "fcra_615a": None,                          # FCRA §615(a) 不利行动通知的条文——本次未核到
    "eu_credit_reasons_rule": None,             # 欧盟对应的“拒贷须说明理由”条款——本次未核到，不许凭记忆写
    "ref": "consumerfinance.gov/rules-policy/regulations/1002/9/（页面标 “current regulation”，取回日 2026-12-19）",
}

# CFPB 2022-03 号通告曾把上面的规则明确扩到“复杂算法”；**已于 2025-05-12 撤销**——不得再当现行指引引。
CFPB_CIRCULAR_2022_03 = {
    "number": "Consumer Financial Protection Circular 2022-03",
    "published": "2022-05-26",
    "fr_citation": "87 FR 35864 (2022-06-14)",
    "withdrawn": True,
    "withdrawn_date": "2025-05-12",             # CFPB “Withdrawn Guidance” 页
    "page_itself_shows_withdrawal": False,      # 通告原页本身不写已撤销——**只看原页会引错**
    "response_fragments": ("Yes. ECOA and Regulation B require creditors to provide statements of specific reasons",
                           "apply equally to all credit decisions, regardless of the technology used to make them",
                           "do not permit creditors to use complex algorithms when doing so means they cannot provide"),
    "circular_2023_03_withdrawn_too": True,     # Circular 2023-03（样表的正确使用），同一天撤销
    "ref": "consumerfinance.gov 通告原页；consumerfinance.gov/compliance/guidance/withdrawn-guidance/",
}

# ================================================= 四、公开信用卡欺诈数据集（27.6 案例；本章最要紧的口径）

ULB_FRAUD = {
    "name": "Credit Card Fraud Detection（ULB 机器学习组 / Worldline，Kaggle 上俗称 creditcard.csv）",
    "cardholders": "European cardholders",
    "month": "September 2013",
    "span": "two days",
    "n_transactions": 284_807,                  # "492 frauds out of 284,807 transactions"
    "n_frauds": 492,
    "fraud_pct_official": 0.172,                # 原话 "0.172% of all transactions"——见下，是**截断**到三位，不是四舍五入
    "n_pca_features": 28,                       # V1…V28
    "n_features_total": 30,                     # "30 (28 PCA + 2 Raw)"，arXiv:2208.10943 Table 4（不含 Class）
    "raw_features": ("Time", "Amount"),
    # **最要紧的一条：特征已主成分变换**
    "features_pca_transformed": True,           # "Features V1, V2, ... V28 are the principal components obtained with PCA"
    "pca_features_interpretable": False,        # 本书据此下的结论：V1…V28 无法还原为任何原始业务字段
    "original_features_available": False,       # "due to confidentiality issues, we cannot provide the original features"
    "only_untransformed": "the only features which have not been transformed with PCA are 'Time' and 'Amount'.",
    "conf_fragment": "Unfortunately, due to confidentiality issues, we cannot provide the original features",
    "v_fragment": "Features V1, V2, ... V28 are the principal components obtained with PCA",
    "time_def": "Feature 'Time' contains the seconds elapsed between each transaction and the first transaction in the dataset.",
    "amount_def": "The feature 'Amount' is the transaction Amount, this feature can be used for example-dependant cost-senstive learning.",  # 官方原文拼写 senstive / dependant 照录
    "class_def": "Feature 'Class' is the response variable and it takes value 1 in case of fraud and 0 otherwise.",
    "highly_unbalanced": "The dataset is highly unbalanced, the positive class (frauds) account for 0.172% of all transactions.",
    "time_unit": "seconds",
    "time_max_seconds": None,                   # Time 的最大值说明里没写——本次未核到，不许用“两天=172800”代入
    "n_distinct_cardholders": None,             # 说明里没写
    "fraud_label_source": None,                 # 欺诈标签怎么来的（谁、何时确认）说明里没写
    "collaboration": "research collaboration of Worldline and the Machine Learning Group (http://mlg.ulb.ac.be) of ULB",  # 片段
    "citation": ("Andrea Dal Pozzolo, Olivier Caelen, Reid A. Johnson and Gianluca Bontempi, "
                 "“Calibrating Probability with Undersampling for Unbalanced Classification”, 2015"),  # 会议简称按 MaRDI 页写作 IEEE CIDM；未核
    "citation_venue_checked": False,
    "auprc_recommendation_text": None,          # Kaggle 说明里“建议用 AUPRC”那句——镜像页上都没有，未核到
    "license": None,                            # 各处说法不一（arXiv 称 public domain；Zenodo 再上传页标 CC BY 4.0；Kaggle 页取不到）——未核到
    "kaggle_page_text_fetched": False,          # Kaggle 原页是脚本渲染，只取到一句元描述
    "text_source": "MaRDI 研究数据门户的转录页 + arXiv:2208.10943 §7 + Zenodo 再上传页；均为转录，非 Kaggle 原页",
    "ref": "Kaggle mlg-ulb/creditcardfraud 的说明文字（经 portal.mardi4nfdi.de Creditcard 页转录）；"
           "arXiv:2208.10943 §7、Table 4；zenodo.org/records/7395559（第三方再上传，仅用其计数句）",
}

# ================================================= 五、LendingClub 一类公开信贷数据（27.4 / 27.6 对照用）

# 能核到原文的只有两篇论文正文对样本的自陈；**放款后字段清单没有官方出处**。
LENDING_DATA = {
    # 费城联储工作论文 WP 20-15（2020-04）
    "philly_fed": {
        "paper": "Croux, Jagtiani, Korivi, Vulanovic, Philadelphia Fed WP 20-15 (2020-04)",
        "only_resolved": "We include in the statistics only loans with clear ending resolutions.",   # §3.1
        "observed_sample": "Our observed sample for the analysis includes only loans that have a clear ending resolution",  # §4.3（片段）
        "unresolved_not_included": "is still not resolved and consequently is not included in our sample",  # §3.2（片段）
        "overrepresent_defaults": "may be overrepresenting defaulted loans.",                           # §4.3（片段）
        "min_fico": "Since the LendingClub consumer platform requires that consumers have FICO scores of at least 640",  # §3.2（片段，数字 640 在片段内）
        "min_fico_value": 640,
    },
    # Turiel & Aste, Royal Society Open Science 7:191649 (2020)
    "turiel_aste": {
        "paper": "Turiel & Aste, “Peer-to-peer loan acceptance and default prediction with artificial intelligence”, R. Soc. Open Sci. 7:191649 (2020)",
        "two_datasets": ("One dataset contains loans that have been rejected by credit analysts",
                         "The dataset of accepted loans indicates the status of each loan."),   # §2.1
        "only_known_before": "we use only features which are known to the lending institution prior to evaluating the loan",  # §2.1（片段）
        "excluded_features": "Among the most relevant features not being considered here are interest rate and the grade assigned by the analysts",  # §2.1（片段）
        "current_removed": "Almost 800 000 accepted loans labelled as 'current' were removed from the dataset",  # §2.1（片段）
        "biased_test_set": "This would have constituted a biased test set.",                         # Fig.1 图注
        "analyst_bias": "there is an apparent credit analyst decision bias towards rejecting small business loans",  # §3.3.2
    },
    "post_origination_field_list": None,        # 哪些字段是放款后才产生的——**没有官方数据字典原文**，未核到
    "official_data_dictionary": None,           # LendingClub 官方数据字典本次未取到
    "accepted_file_only_funded": True,          # 两篇论文都把“已放款”与“被拒申请”分成两份——只用放款文件训练就只见过放款的人
    "rejected_applicants_have_outcomes": False, # 被拒申请没有还款结果（不可能有）——这就是选择偏差的来源，不是数据错误
    "ref": "两篇论文正文（见各字段注释）",
}

# ================================================= 六、巴塞尔对模型验证的要求（可选）

BASEL_CRE36 = {
    "scope": "内部评级法（IRB）下的评级系统验证——只覆盖信用风险的评级与风险参数，不是对所有模型的通则",
    "para_122": ("Banks must have a robust system in place to validate the accuracy and consistency of rating systems,",
                 "processes, and the estimation of all relevant risk components."),     # CRE36.122（两片段）
    "para_123": ("Banks must regularly compare realised default rates with estimated PDs for each grade",
                 "and be able to demonstrate that the realised default rates are within the expected range for that grade."),  # CRE36.123
    "independence_sentence": None,              # 本节**没有**关于验证独立性的句子（抓取核对）——独立性要求在别处，未核到
    "page_version": "in force 2023-01-01（页面参数 inforce=20230101，published=20200327）",
    "current_version_checked": False,
    "ref": "bis.org/basel_framework/chapter/CRE/36.htm（CRE36.122、CRE36.123）",
}

# ================================================= 七、本章明确不印的数

NOT_PRINTED = {
    "any_return_figure": ("任何策略、基金、回测的收益率、夏普比率、超额收益——本章不提供任何可照抄的策略，"
                          "资料卡与本模块都不为这类数留位置"),
    "cross_study_model_comparison": "跨研究、跨数据集的“某模型比某模型准多少”",
    "sr11_7_as_current": "把 SR 11-7 当现行指引引——它已被 SR 26-2（2026-04-17）取代",
    "sr11_7_full_def_sentence": "SR 11-7 “model”定义的整句逐字原文——本次只取到片段，付印前回 PDF 补",
    "three_lines_of_defense": "“三道防线”作为 SR 11-7 / SR 26-2 的条文——两份文本里都没有这个提法，不许说是官方规定",
    "ml_named_in_sr26_2": "SR 26-2 点名适用机器学习——页面不出现 machine learning 一词，只说“非生成式、非代理式的 AI 模型”",
    "sr26_2_genai": "生成式 AI 与代理式 AI 模型的模型风险管理要求——SR 26-2 明确把它们排除在范围外",
    "gdpr_right_to_explanation": "把 GDPR 第 22 条说成“规定了获得解释的权利”——第 22(3) 条正文只写人工介入、表达观点、提出异议",
    "gdpr_recital71": "序言 71 的原文——官方站点原文本次未核到",
    "fcra_615a": "FCRA 第 615(a) 条原文——未核到",
    "eu_credit_reasons": "欧盟拒贷须说明理由的对应条款——未核到",
    "cn_credit_rule": "中国征信/信贷领域“告知拒绝理由”的专门规定——未核到",
    "cfpb_2022_03_as_current": "把 CFPB 2022-03 号通告当现行指引引——已于 2025-05-12 撤销（通告原页不写这一点）",
    "pca_features_as_meaning": "把 V1…V28 当成可解释的业务特征（如“V14 代表某类行为”）——它们是主成分，原始字段不提供",
    "ulb_time_span_seconds": "欺诈数据集 Time 的最大值（把“两天”折成秒数）——说明里没写",
    "ulb_label_source": "欺诈标签的来源与确认时滞——说明里没写",
    "ulb_license": "欺诈数据集的许可——各处说法不一，未核到",
    "ulb_auprc_sentence": "Kaggle 说明里推荐 AUPRC 的那句——镜像页上没有，未核到",
    "lending_post_origination_fields": "LendingClub 数据里哪些字段是放款后才产生的——无官方数据字典原文，未核到",
    "lending_current_hosting": "LendingClub 数据现在由谁托管、是否还能下载——未核到",
    "basel_independence": "巴塞尔 CRE36 关于验证独立性的条文——所取章节里没有，未核到",
    "basel_current_version": "巴塞尔 CRE36 的最新版本——所取页面是 2023-01-01 生效版",
}


# ================================================= 自检

def _all_keys():
    """递归收集本模块所有大写字典里出现过的字段名（`NOT_PRINTED` 是“不印清单”本身，不在扫描之列）。"""
    keys = []

    def walk(obj):
        if isinstance(obj, dict):
            for k, val in obj.items():
                keys.append(str(k))
                walk(val)

    for name, obj in globals().items():
        if name.isupper() and name != "NOT_PRINTED" and isinstance(obj, dict):
            walk(obj)
    return keys


def check() -> None:
    """最容易被引错的几条，用断言钉住。核不到的必须 is None；口径不全的，其口径字段必须 is None。"""
    # ---- 零、本章红线：模块里不许有任何收益率 / 夏普字段
    banned = ("return", "sharpe", "收益", "夏普", "excess", "alpha", "pnl", "annualized",
              "annualised", "roi", "回报")
    bad = [k for k in _all_keys() if any(b in k.lower() for b in banned)]
    assert not bad, f"本书不印任何收益率 / 夏普 / 超额收益，模块里不许留这类字段：{bad}"
    assert "any_return_figure" in NOT_PRINTED

    # ---- 一、模型风险管理：现行指引是 SR 26-2
    assert MRM_SR11_7["status"] == "superseded" and MRM_SR11_7["superseded_by"] == "SR 26-2", \
        "SR 11-7 已被 SR 26-2 取代——不许把 SR 11-7 当现行指引引"
    assert MRM_SR26_2["date"] == "2026-04-17" and "SR 11-7（2011-04-04）" in MRM_SR26_2["supersedes"]
    assert MRM_SR11_7["three_lines_of_defense_phrase"] is None and \
        MRM_SR26_2["three_lines_of_defense_phrase"] is None, \
        "两份指引原文里都没有“三道防线”提法——不许说是官方规定"
    assert MRM_SR11_7["model_def_full_sentence"] is None, "SR 11-7 的整句定义本次未取全，不许补"
    assert MRM_SR26_2["model_def_has_complex"] and "complex" in MRM_SR26_2["model_def_part1"] \
        and "complex" not in MRM_SR11_7["model_def_fragment"], \
        "新定义多了 “complex”，旧定义片段里没有"
    assert MRM_SR26_2["model_risk_says_financial"] and "financial" in MRM_SR26_2["model_risk_fragment"] \
        and "financial" not in MRM_SR11_7["model_risk"], "新指引写 adverse financial consequences，旧的写 adverse consequences"
    assert not MRM_SR26_2["machine_learning_named"], "SR 26-2 页面不出现 machine learning 一词"
    assert MRM_SR26_2["ai_scope_fn3"][1].endswith("not within the scope of this guidance."), \
        "生成式与代理式 AI 被排除在 SR 26-2 范围外"
    assert len(MRM_SR11_7["validation_core_elements"]) == 3

    # ---- 二、自动化决策法条
    assert GDPR_ART22["n_exceptions"] == len(GDPR_ART22["para2_exceptions"]) == 3
    assert not GDPR_ART22["para3_has_explanation_right"], \
        "第 22(3) 条正文只写人工介入、表达观点、提出异议；“解释”在序言 71，不在条文里"
    assert "explanation" not in " ".join(GDPR_ART22["para3_safeguards"]).lower()
    assert GDPR_ART22["recital71_text"] is None, "序言 71 原文未核到，不许补"
    assert CJEU_SCHUFA["text_is_provisional"] and CJEU_SCHUFA["date"] == "2023-12-07"
    assert PIPL["art24_n_paras"] == 3 and PIPL["credit_specific_rule"] is None
    assert "说明" in PIPL["art24_para3"] and "拒绝" in PIPL["art24_para3"]
    assert "信用状况" in PIPL["art73_2_definition"] and PIPL["credit_named_in_definition"]

    # ---- 三、信贷被拒告知
    assert REG_B["timing_days"] == 30 and len(REG_B["contents"]) == 3
    assert REG_B["fcra_615a"] is None and REG_B["eu_credit_reasons_rule"] is None, "未核到的不许补"
    assert CFPB_CIRCULAR_2022_03["withdrawn"] and CFPB_CIRCULAR_2022_03["withdrawn_date"] == "2025-05-12", \
        "CFPB 2022-03 已于 2025-05-12 撤销"
    assert not CFPB_CIRCULAR_2022_03["page_itself_shows_withdrawal"], "原页不写撤销——只看原页会引错"

    # ---- 四、欺诈数据集：最要紧的口径
    u = ULB_FRAUD
    assert u["features_pca_transformed"], "V1…V28 是主成分变换后的匿名特征——本章最要紧的口径"
    assert not u["pca_features_interpretable"] and not u["original_features_available"], \
        "主成分特征不能当成可解释特征；原始字段不提供"
    assert u["n_pca_features"] == 28 and u["raw_features"] == ("Time", "Amount")
    assert u["n_features_total"] == u["n_pca_features"] + len(u["raw_features"]), "30 = 28 + 2"
    pct = 100.0 * u["n_frauds"] / u["n_transactions"]
    assert u["fraud_pct_official"] <= pct < u["fraud_pct_official"] + 0.001, \
        "官方 0.172% 是把 0.17275…% 截断到三位，不是四舍五入（四舍五入是 0.173%）"
    assert round(pct, 3) != u["fraud_pct_official"], "确认官方数字是截断口径"
    assert u["time_max_seconds"] is None and u["fraud_label_source"] is None \
        and u["n_distinct_cardholders"] is None, "说明里没写的，不许用记忆补"
    assert u["license"] is None and u["auprc_recommendation_text"] is None
    assert not u["kaggle_page_text_fetched"], "Kaggle 原页文字未取到——付印前须回原页逐字核"

    # ---- 五、放款数据
    ld = LENDING_DATA
    assert ld["post_origination_field_list"] is None and ld["official_data_dictionary"] is None, \
        "放款后字段清单没有官方出处，不许凭记忆列"
    assert not ld["rejected_applicants_have_outcomes"] and ld["accepted_file_only_funded"]
    assert ld["philly_fed"]["min_fico_value"] == 640 and "640" in ld["philly_fed"]["min_fico"]

    # ---- 六、巴塞尔
    assert BASEL_CRE36["independence_sentence"] is None and not BASEL_CRE36["current_version_checked"]

    # ---- 七、不印清单本身
    for key in ("any_return_figure", "cross_study_model_comparison", "sr11_7_as_current",
                "three_lines_of_defense", "pca_features_as_meaning", "cfpb_2022_03_as_current",
                "gdpr_right_to_explanation", "lending_post_origination_fields"):
        assert key in NOT_PRINTED, f"{key} 必须留在 NOT_PRINTED 里"


check()
