"""第 28 章（推荐系统与互联网平台）要印的公开数字与官方口径，一处定义、处处引用。

出处逐条记在
`docs/教材/人工智能/参考/第28章_推荐系统原始数字资料_2026-12.md`（建卡 2026-12-19）。

纪律与第 17—27 章同，本章从严：只收**论文正文、官方数据集说明、官方法规**给出的原始值；
平台的博客、发布会材料、媒体报道一律不算。每条都要有口径（数据怎么采的、评分/点击是什么含义、
统计期、定义）；口径不全的，值可以留在这里但必须在 `NOT_PRINTED` 登记缺口；核不到的字段写 `None`。

本章另有三条自己的纪律：
  1. **不收任何平台的内部指标提升**（“某算法上线后点击率提升百分之多少”之类），`check()` 会扫描
     本模块所有字典的键，凡带“提升/增益”一类字样的键直接报错；
  2. **不收跨论文的推荐效果比较**（A 论文的命中率对 B 论文的命中率）；
  3. **嵌入表规模必须连模型、特征数、维度、精度四样一起收**，四样不全的进 `NOT_PRINTED`。

本章最要紧的口径是**“数据怎么来的”**：公开推荐数据集里的评分，不是从“所有用户 × 所有物品”里随机抽的，
而是用户在一个本身就在推荐的界面上、对眼前出现的东西打的分——**数据集本身就是上一轮推荐的产物**
（见 `MOVIELENS_COLLECTION`）。
"""
from __future__ import annotations

import re

# ============================================== 一、MovieLens 各规模档（28.1、28.4 节）
# 两个来源，口径不同，**不混用**：
#   * “harper2015” = Harper & Konstan, ACM TiiS 5(4), Article 19, 2015, Table II（100K/1M/10M/20M，截至 2015 年）
#   * “readme”     = GroupLens 官方 README（latest-small / 25M / 32M；100K 的 README 与论文表一致）
MOVIELENS_RELEASES = {
    "100k": {
        "ratings": 100_000, "users": 943, "movies": 1_682,
        "period_text": "1997-09-19 .. 1998-04-22",       # README: "seven-month period from September 19th, 1997 through April 22nd, 1998."
        "scale": "1-5 stars",                             # README: "100,000 ratings (1-5)"
        "min_ratings_per_user": 20,                       # README: "Each user has rated at least 20 movies."
        "user_selection": "complete demographic data required, then >= 20 ratings",   # Harper §3: "100k also required complete demographic data"
        "density_reported_pct": 6.30,                     # Harper Table II "Density"
        "source": "readme + harper2015 Table II",
    },
    "1m": {
        "ratings": 1_000_209, "users": 6_040, "movies": 3_706,
        "period_text": "4/2000-2/2003",                   # Harper Table II
        "scale": "1-5 stars",
        "min_ratings_per_user": 20,
        "user_selection": "users who joined in the year 2000 (sampled in early 2003)",  # Harper §3
        "density_reported_pct": 4.47,
        "source": "harper2015 Table II",
    },
    "10m": {
        "ratings": 10_000_054, "users": 69_878, "movies": 10_681,
        "period_text": "1/1995-1/2009",
        "scale": "0.5-5 half-stars",
        "min_ratings_per_user": 20,
        "user_selection": "random users across the entire history of the system",  # Harper §3
        "density_reported_pct": 1.34,
        "source": "harper2015 Table II",
    },
    "20m": {
        "ratings": 20_000_263, "users": 138_493, "movies": 27_278,
        "period_text": "1/1995-3/2015",
        "scale": "0.5-5 half-stars",
        "min_ratings_per_user": 20,
        "user_selection": "random users across the entire history of the system",
        "density_reported_pct": 0.54,    # **论文表印 0.54%，按它自己的三个计数算是 0.529%（见 DENSITY_MISMATCH_20M）**
        "source": "harper2015 Table II",
    },
    "latest_small": {
        "ratings": 100_836, "users": 610, "movies": 9_742,
        # README: "These data were created by 610 users between March 29, 1996 and September 24, 2018."
        "period_text": "1996-03-29 .. 2018-09-24",
        "period_start": (1996, 3, 29), "period_end": (2018, 9, 24),
        "scale": "0.5-5.0 stars, half-star increments",  # README: "Ratings are made on a 5-star scale, with half-star increments (0.5 stars - 5.0 stars)."
        "min_ratings_per_user": 20,                       # README: "All selected users had rated at least 20 movies."
        "user_selection": "Users were selected at random for inclusion",
        "density_reported_pct": None,
        "source": "readme (ml-latest-small-README)",
    },
    "25m": {
        "ratings": 25_000_095, "users": 162_541, "movies": 62_423,
        # README: "between January 09, 1995 and November 21, 2019."
        "period_text": "1995-01-09 .. 2019-11-21",
        "period_start": (1995, 1, 9), "period_end": (2019, 11, 21),
        "scale": "0.5-5.0 stars",
        "min_ratings_per_user": 20,
        "user_selection": "Users were selected at random for inclusion",
        "density_reported_pct": None,
        "source": "readme (ml-25m-README)",
    },
    "32m": {
        "ratings": 32_000_204, "users": 200_948, "movies": 87_585,
        # README: "between January 09, 1995 and October 12, 2023."
        "period_text": "1995-01-09 .. 2023-10-12",
        "period_start": (1995, 1, 9), "period_end": (2023, 10, 12),
        "scale": "0.5-5.0 stars",
        "min_ratings_per_user": 20,
        "user_selection": "Users were selected at random for inclusion",
        "density_reported_pct": None,
        "source": "readme (ml-32m-README)",
    },
}

# 论文 Table II 的 20M 一行：印的密度与它自己的计数对不上（0.54 对 0.529），**不许把 0.54 当作自家计算印**
DENSITY_MISMATCH_20M = {
    "reported_pct": 0.54,
    "calc_pct": 20_000_263 / (138_493 * 27_278) * 100,     # = 0.5294…
    "resolved": None,       # 为什么差：未核到（可能是分母口径不同）
}

# 评分是怎么来的——**本章最要紧的口径**
MOVIELENS_COLLECTION = {
    # 评分是用户在 MovieLens 网站上**自愿、显式**打的星级（不是隐式行为）
    "ratings_are_explicit_stars": True,
    # **数据集不是“用户 × 物品”的随机样本**：
    "is_not_random_sample": True,
    # README 说的“随机”指的是**挑哪些用户进数据集**，不是挑哪些评分：
    "users_selected_at_random_in_readme": True,          # latest-small / 25M / 32M 的 README
    "ratings_selected_at_random": False,
    # 为什么不是随机：用户只给**眼前出现的**电影打分，而眼前出现什么是推荐系统决定的
    "users_rate_only_what_appears_on_screen": True,
    # Harper & Konstan §2: "users only rate movies that appear on their screens; users' ratings are also
    #   influenced by the predicted ratings themselves [Cosley et al. 2003]."
    "predicted_rating_influences_rating": True,
    # §2.2.1: "The mechanisms for searching, filtering, and ordering movies affect which movies a user can
    #   rate, therefore have a fundamental influence on the shape of the MovieLens datasets. The core user
    #   experience in MovieLens revolves around a feedback loop between rating movies and viewing movie
    #   recommendations: the user views items in a list of recommendations and rates those items, which in
    #   turn alters the items shown on subsequent page views."
    "feedback_loop_in_collection": True,
    "dataset_is_product_of_previous_recommendations": True,
    # §2.2.1: 到 v4 之前，列表“strictly based on user-personalized predicted rating values”（按预测评分排序）
    "ordering_by_predicted_rating_until": "v4",
    # §3.2: "The MovieLens datasets include data only from users with at least 20 ratings, therefore are
    #   inherently biased towards “successful” users."
    "successful_user_bias": True,
    # §3.2: "changes to the searching tools, recommendation algorithms, and available features all change the
    #   content that is shown to users, which in turn affects the resulting ratings data."
    "interface_changes_affect_ratings": True,
    # §3.2: “Often, users will enter a large number of ratings in a single session, backfilling their ratings
    #   history … these backfilled ratings are often prompted by the recommendations that we display”
    "timestamps_are_not_consumption_dates": True,
    # §2.2.2: 2003-02 的 v3 把整星改成半星——同一份数据里前后两段评分的粒度不同
    "scale_changed_on": "2003-02-18",                    # Table II 注: “changed from a 1- to 5-star scale to a 0.5- to 5.0-half-star scale on February 18, 2003”
    "scale_before": "1-5 stars", "scale_after": "0.5-5.0 half-stars",
    # 官方没说的（本章不得替它说）：
    "official_readme_says_users_chose_movies_themselves": None,   # README 里**没有**这句；这一层意思来自 Harper & Konstan 论文 §2、§2.2.1
    "ref": ("Harper & Konstan, “The MovieLens Datasets: History and Context”, ACM TiiS 5(4), Article 19, "
            "Dec 2015, §2、§2.2.1、§3、§3.2、Table II；GroupLens 官方 README（latest-small、25M、32M、100K）"),
}

# 另一个数据集：Amazon Reviews 2023（论文 Table 1；官方站页面另有一版时间下限，二者差一个月）
AMAZON_REVIEWS_2023 = {
    "reviews": 571_544_897, "users": 54_514_264, "items": 48_185_153,
    "categories": 33,                                   # 论文 Table 1 “# Meta”/类目数那一行为 33
    "period_start_paper": "Jun 1996", "period_end_paper": "Sep 2023",     # 论文 Table 1
    "period_start_site": "May 1996",  "period_end_site": "Sep 2023",      # 官方站 amazon-reviews-2023.github.io “Compared to Previous Versions”
    "period_start_conflict": True,                      # 同一数据集，论文写 Jun 1996、官方站写 May 1996——口径矛盾，**不印月份**
    "source_label": "Customer Reviews",                 # 论文 Table 1 的行名
    "reviews_are_voluntary": None,                      # 论文与官方站都**没说**评分/评论是怎么来的——未核到
    "rating_scale_defined": None,                       # 论文正文没定义评分刻度——未核到
    "is_not_random_sample_official_statement": None,    # 官方没有这句话——未核到
    "split_rule": "absolute timestamps, 8:1:1",         # 论文 §3.1: “split all the reviews in a ratio of 8 : 1 : 1” by two timestamps
    "split_is_random": False,
    "split_ratio": (8, 1, 1),
    # 论文 §3.2: “Existing work usually applies a filter on user-item interactions to extract a dense subset
    #   … (e.g., 5-core filtering …). However, performing this practice may introduce a distribution shift
    #   between the raw data and the extracted subset, e.g., only popular items remain.”
    "k_core_filter_keeps_popular_items": True,
    "ref": ("Hou et al., “Bridging Language and Items for Retrieval and Recommendation”, arXiv:2403.03952v1, "
            "Table 1、§3.1、§3.2；官方站 amazon-reviews-2023.github.io"),
}

# ============================== 二、离线评测与在线效果不一致（28.1、28.5 节）
# 两类**不同**的证据，不许混成一句话：
#   (a) 离线评测里很多新方法打不过调好的简单基线（Dacrema 等，纯离线复现，没有在线实验）
#   (b) 离线结果与在线/用户研究的结论会相反（Beel & Langer，一个研究论文推荐系统上的实测）
REPRODUCIBILITY_2019 = {
    "paper": "Dacrema, Cremonesi, Jannach, “Are We Really Making Much Progress? A Worrying Analysis of Recent Neural Recommendation Approaches”, RecSys ’19",
    "arxiv": "1907.06902v3",
    "venues": ("KDD", "SIGIR", "TheWebConf (WWW)", "RecSys"),
    "years": (2015, 2018),
    "paper_type": "long papers",
    "papers_found": 18,                                 # 摘要: “we considered 18 algorithms”
    "papers_reproducible": 7,                           # Table 1: 7/18 (39%)
    "reproducible_but_beaten_by_simple": 6,             # 摘要: “6 of them can often be outperformed with comparably simple heuristic methods”
    "tuning_runs_per_baseline": 35,                     # §2.2: “We explored 35 cases for each algorithm, where the first 5 were used for the initial random points”
    "tuning_random_init": 5,
    "tuning_method": "Bayesian search (Scikit-Optimize)",
    "baselines": ("TopPopular", "UserKNN", "ItemKNN", "P3alpha", "RP3beta"),
    "n_baselines": 5,
    "k_range": (5, 800), "shrink_range": (0, 1000), "alpha_beta_range": (0, 2),
    "uses_online_experiment": False,                    # 只做离线复现，**没有**在线实验
    "datasets_over": 20,                                # §4.2: “we found over 20 public datasets that were used”
    # §4.2: “various evaluation procedures (e.g., random holdout 80/20, leave-last-out, leave-one-out,
    #   100 negative items or 50 negative items for each positive)”
    "protocols_listed": ("random holdout 80/20", "leave-last-out", "leave-one-out",
                         "100 negative items for each positive", "50 negative items for each positive"),
    "ref": "arXiv:1907.06902v3，摘要、§1、§2.1、§2.2、Table 1、§4.2",
}

REPRODUCIBILITY_2021 = {
    "paper": "Ferrari Dacrema, Boglio, Cremonesi, Jannach, “A Troubling Analysis of Reproducibility and Progress in Recommender Systems Research”, ACM TOIS 39(2), Article 20, 2021",
    "arxiv": "1911.07698v3",
    "papers_found": 26,                                 # §1: “identified 26 relevant papers”
    "papers_reproducible": 12,                          # “We could reproduce 12 (46%) of them”
    "reproducible_but_beaten_by_simple": 11,            # 摘要: “11 out of the 12 reproducible neural approaches can be outperformed by conceptually simple methods”
    "years": (2015, 2018),
    "uses_online_experiment": False,
    # 与 2019 版是**同一组作者的扩展**：26 篇里含 2019 版那 18 篇，**两组数字不是两项独立研究，不许相加或并列当“多篇佐证”**
    "extends_2019_study": True,
    "ref": "arXiv:1911.07698v3，摘要、§1、Table 1",
}

OFFLINE_VS_ONLINE = {
    "paper": "Beel & Langer, “A Comparison of Offline Evaluations, Online Evaluations, and User Studies in the Context of Research-Paper Recommender Systems”, TPDL 2015",
    "system": "Docear 研究论文推荐系统",
    "approach_family": "content-based filtering（变体：词/引用、用户模型大小、是否去停用词等）",
    # 摘要: “The evaluations show that results from offline evaluations sometimes contradict results from
    #   online evaluations and user studies.”
    "offline_sometimes_contradicts_online": True,
    "contradiction_is_universal": False,                # 是 “sometimes”，不是 “always”
    # 摘要结论: “in practice, offline evaluations are probably not suitable to evaluate recommender systems,
    #   particularly in the domain of research paper recommendations.”
    "user_study_users": 379, "user_study_rec_sets": 903, "user_study_recs": 8_010,
    "online_users": 4_700, "online_rec_sets": 45_208, "online_recs": 430_893,
    "online_period": "2013-03 .. 2014-08",
    # 论文“Limitations”: “The offline dataset by Docear may not be considered an optimal dataset due to the
    #   large number of novice users … We also focused on research-paper recommender systems.”
    "limited_to_research_paper_domain": True,
    "ref": "Beel & Langer 2015 预印本（docear.org），摘要、§评估设置、Limitations",
}

# “准确率高一点未必更好”这一层在 Dacrema 2019 §4.2 里是**引用别人的研究**，不是它自己测的：
#   “it is not even clear if slightly higher accuracy values are relevant in terms of adding value for
#    recommendation consumers or providers … a number of research works exist that indicate that higher
#    accuracy does not necessarily translate into better-received recommendations”
ACCURACY_VS_VALUE = {
    "measured_in_this_paper": False,
    "cited_from_other_works": True,
    "ref": "arXiv:1907.06902v3 §4.2（引他人工作）",
}

BASELINE_TUNING_2019 = {
    "paper": "Rendle, Zhang, Koren, “On the Difficulty of Evaluating Baselines: A Study on Recommender Systems”",
    "arxiv": "1905.01395v1",
    "dataset": "MovieLens 10M",
    "protocol": "global random 90:10 split, RMSE（评分预测，不是 top-n）",
    # 摘要: “results for baselines that have been used in numerous publications over the past five years for
    #   the Movielens 10M benchmark are suboptimal.”
    "reported_baselines_suboptimal": True,
    "task_is_rating_prediction": True,
    "ref": "arXiv:1905.01395v1 摘要、§2",
}

# ============================== 三、流行度基线（28.1 节）
POPULARITY_BASELINE = {
    # TOIS §3.2.1: “Recommending the most popular items to everyone is a common strategy in practice. The method
    #   TopPopular implements this non-personalized recommendation approach. The popularity of an item is
    #   determined by its number of implicit or explicit ratings in the given dataset.”
    "definition": "recommend the most popular items to everyone; popularity = number of implicit or explicit ratings in the given dataset",
    "is_personalized": False,
    # 2019 §3.1（CMN 一节）: “For the Epinions dataset, to some surprise, the unpersonalized TopPopular method,
    #   which was not included in the original paper, was better than all other algorithms by a large margin.”
    # 2021 §5（同一数据集）: “Here, the trivial TopPopular method consistently led to the best values across all
    #   measurements. The difference to all other methods is often huge.”
    "epinions_toppopular_best": True,
    "epinions_observations": 660_000,                   # 2019 §3.1: “about 660k observations”（约数，原文如此）
    "epinions_gini": 0.69, "citeulike_a_gini": 0.37,    # 2019 §3.1: “Gini index of 0.69 vs. 0.37 for CiteULike-a”
    # 2019 §3.1 里同一段还有一句 “On this dataset, CMN was indeed much better than our baselines.”——
    # 与上一句在字面上不能同时成立（TopPopular 是否算在 “our baselines” 里原文没说清）。
    # 2021 版的表述更干脆，所以本章引 2021 版那句，2019 版那句只作旁证并注明含混。
    "text_2019_is_ambiguous": True,
    # **数据集不同，流行度基线的强弱不同**——强弱取决于流行度分布有多偏，不是方法本身的属性
    "strength_depends_on_popularity_skew": True,
    # 2019 §3.6（SpectralCF 一节）：“The Gini index of a true random split lies at around 0.79 for both the
    #   training and test split. … the Gini index of the provided test split is much higher (0.92), which means
    #   that the distribution has a much higher popularity bias than a random split.”
    "random_split_gini": 0.79, "provided_test_split_gini": 0.92,
    "split_changes_popularity_distribution": True,
    # **不收**：TopPopular 的任何命中率/NDCG 数值（不同数据集、不同协议、不同截断，跨论文不可比）
    "metric_values_printed": False,
    "ref": "arXiv:1907.06902v3 §3.1、§3.6；arXiv:1911.07698v3 §3.2.1 与 Epinions 小结",
}

# ============================== 四、算法推荐相关法规（28.7 节）
CN_ALGORITHM_REGULATION = {
    "title": "互联网信息服务算法推荐管理规定",
    "issuers": ("国家互联网信息办公室", "中华人民共和国工业和信息化部", "中华人民共和国公安部", "国家市场监督管理总局"),
    "signed": "2021-12-31",
    "effective": "2022-03-01",                          # “自2022年3月1日起施行”
    "ref": "国家互联网信息办公室官网 cac.gov.cn/2022-01/04/c_1642894606364259.htm",
    # 第十七条第一款（逐字）：
    "art_17_1": ("算法推荐服务提供者应当向用户提供不针对其个人特征的选项，或者向用户提供便捷的关闭算法推荐服务的选项。"
                 "用户选择关闭算法推荐服务的，算法推荐服务提供者应当立即停止提供相关服务。"),
    "art_17_1_is_either_or": True,          # “或者”：提供“不针对个人特征的选项”**或**“便捷关闭”二选一即可，不是两项都要
    "art_17_2": "算法推荐服务提供者应当向用户提供选择或者删除用于算法推荐服务的针对其个人特征的用户标签的功能。",
    "art_17_3": "算法推荐服务提供者应用算法对用户权益造成重大影响的，应当依法予以说明并承担相应责任。",
    "art_16": ("算法推荐服务提供者应当以显著方式告知用户其提供算法推荐服务的情况，"
               "并以适当方式公示算法推荐服务的基本原理、目的意图和主要运行机制等。"),
    "art_10": ("算法推荐服务提供者应当加强用户模型和用户标签管理，完善记入用户模型的兴趣点规则和用户标签管理规则，"
               "不得将违法和不良信息关键词记入用户兴趣点或者作为用户标签并据以推送信息。"),
    "art_21": ("算法推荐服务提供者向消费者销售商品或者提供服务的，应当保护消费者公平交易的权利，"
               "不得根据消费者的偏好、交易习惯等特征，利用算法在交易价格等交易条件上实施不合理的差别待遇等违法行为。"),
    # 未核到：各平台“关闭个性化推荐”开关的实际落地情况与监管处罚——不属法规原文，不收
    "enforcement_stats": None,
}

EU_DSA = {
    "name": "Regulation (EU) 2022/2065 (Digital Services Act)",
    "adopted": "2022-10-19",
    "oj": "OJ L 277, 27.10.2022, p. 1",
    "applies_from": "2024-02-17",                       # Art. 93(2): “This Regulation shall apply from 17 February 2024.”
    "ref": "EUR-Lex CELEX:32022R2065（欧盟官方公报文本）",
    # Art. 3(s) 定义
    "def_recommender_system": ("a fully or partially automated system used by an online platform to suggest in its "
                               "online interface specific information to recipients of the service or prioritise "
                               "that information, including as a result of a search initiated by the recipient of "
                               "the service or otherwise determining the relative order or prominence of "
                               "information displayed"),
    # Art. 27(1)
    "art_27_1": ("Providers of online platforms that use recommender systems shall set out in their terms and "
                 "conditions, in plain and intelligible language, the main parameters used in their recommender "
                 "systems, as well as any options for the recipients of the service to modify or influence those "
                 "main parameters."),
    # Art. 27(2)
    "art_27_2_criteria": ("the criteria which are most significant in determining the information suggested to the "
                          "recipient of the service"),
    "art_27_2_reasons": "the reasons for the relative importance of those parameters",
    # Art. 38（只对超大型平台/搜索引擎）
    "art_38": ("In addition to the requirements set out in Article 27, providers of very large online platforms and "
               "of very large online search engines that use recommender systems shall provide at least one option "
               "for each of their recommender systems which is not based on profiling as defined in Article 4, "
               "point (4), of Regulation (EU) 2016/679."),
    "art_38_applies_to": "very large online platforms and very large online search engines",
    "art_38_profiling_defined_by": "Article 4, point (4), of Regulation (EU) 2016/679 (GDPR)",
    # Art. 33(1)：超大型的门槛
    "vlop_threshold_monthly_recipients_in_union": 45_000_000,   # “equal to or higher than 45 million”
    "vlop_threshold_needs_designation": True,           # 须经 Art. 33(4) 指定
    # 与中国第十七条的**结构差异**（都是原文推出的，不是评论）：
    "cn_is_either_or_eu_is_additional_option": True,
    "art_27_applies_to_all_online_platforms": True,     # 27 条对一般在线平台；38 条只对超大型
}

# ============================== 五、嵌入表规模的公开口径（28.5 节）
# **四样齐全才收**：模型、特征数、维度、精度。
EMBEDDING_RECORDS = {
    # ——收：四样齐全（公开数据集 + 公开实现，论文正文逐项写明）
    "dlrm_criteo_kaggle": {
        "model": "DLRM (Facebook/Meta open-source reference model), on Criteo Ad Kaggle",
        "n_features": 26,           # §4: “Each data set contains 13 continuous and 26 categorical features.”
        "dim": 16,                  # §5: “An embedding dimension of 16 is used.”
        "precision": "fp32",        # §5: “It uses fp32 floating point and int32(Caffe2)/int64(PyTorch) types for model parameters and indices”
        "total_params_approx": 540_000_000,    # §5: “this yields a DLRM and DCN both with approximately 540M parameters.”（**全模型**，含 MLP）
        "params_scope": "whole model incl. MLPs (embeddings dominate)",
        "bytes_per_param": 4,       # fp32
        "memory_stated_in_paper": None,        # 论文没给“占多少显存/内存”——占用由本书折算，且是上界（含 MLP、不含优化器状态）
        "complete": True, "printable": True,
        "ref": "Naumov et al., “Deep Learning Recommendation Model for Personalization and Recommendation Systems”, arXiv:1906.00091v1，§4、§5",
        # 旁证（另一篇论文，同一设置）：QR trick 论文也写 D=16，且写明 “The baseline model using full embedding tables contains approximately 5.4 × 10^8 parameters”
        "cross_check_ref": "Shi et al., arXiv:1909.02107v2，§4、Figure 5 注",
    },
    # ——不收：缺“特征数”，且论文自己前后不一（“a single massive table” 对 “a few massive embedding tables”）
    "meta_model_f": {
        "model": "model-F (Meta production DLRM)",
        "n_features": None,
        "dim": 256,                 # §8.5: “~10B rows and 256 columns”
        "precision": "FP32 (naive baseline, footnote) / FP16 (after optimization)",
        "total_params_approx": 12_000_000_000_000,     # “12T parameters”
        "rows_per_table_approx": 10_000_000_000,       # “~10B rows”
        "naive_memory_tb": 96,                         # “up to 96TB … 12e12 × 4 × 2”（含加倍的优化器状态）
        "optimized_memory_tb": 24,
        "gap": "特征数/表数未给确数：§8.5 写 “only a few massive embedding tables”，§8.1 写 “a single massive table”，前后不一",
        "complete": False, "printable": False,
        "ref": "Mudigere et al., arXiv:2104.05158v7（ISCA ’22）§8.1、§8.5、Table 3",
    },
    # ——不收：缺“维度”，嵌入表大小只给量级词（tens / hundreds of GB）
    "meta_production_m1_m3": {
        "model": "M1prod / M2prod / M3prod (Meta production recommendation models)",
        "n_features": 30,           # M1prod 的 # Sparse Features（Table II）；M2prod 13，M3prod 127
        "dim": None,
        "precision": "FP32",        # §VI: “use FP32 (single precision floating point) precision”
        "embedding_size_gb": "tens / tens / hundreds",  # Table II 只给量级词
        "gap": "嵌入维度未给；嵌入表大小只给 “tens”“hundreds” 这类量级词，没有确数",
        "complete": False, "printable": False,
        "ref": "Acun et al., arXiv:2011.05497，§VI、Table II",
    },
}

# ============================== 六、评测指标的定义原文与采样评测的问题（28.4、28.6 节）
METRIC_DEFINITIONS = {
    # Rendle, arXiv:1912.02263, §3 “Metrics”（R = 被留出的相关物品在整个排序里的名次集合；|R| 个相关物品；n 个候选）
    "recall_at_k": "Recall(R)_k = |{r in R : r <= k}| / |R|",       # eq.(6)：“fraction of all relevant items that were recovered in the top k”
    "recall_is_hit_ratio": True,                                    # 脚注 2: “Equivalent to ‘Hit Ratio’”（对 |R|=1 的情形即命中率）
    "precision_at_k": "Prec(R)_k = |{r in R : r <= k}| / k",        # eq.(5)
    "ndcg_at_k": ("NDCG(R)_k = [ sum_{i=1..k} delta(i in R) / log2(i+1) ] / [ sum_{i=1..min(|R|,k)} 1 / log2(i+1) ]"),  # eq.(8)
    "ndcg_text": "places an inverse log reward on all positions that hold a relevant item",   # 原文：“Normalized discounted cumulative gain (NDCG) at k places an inverse log reward on all positions that hold a relevant item”
    "ndcg_gain_is_binary": True,          # 分子里的 delta(i in R) 是 0/1：这里的相关性只有“有/无”
    "auc_text": "the likelihood that a random relevant item is ranked higher than a random irrelevant item",
    # 覆盖率：**两处原文的措辞不同**，不许混用
    "catalog_coverage_bellogin_said": "percentage of all the items that can be recommended",     # Bellogín & Said, arXiv:2102.00482 §4（“可以被推荐”的）
    "catalog_coverage_survey": ("|Unique Items Recommended| / |Total Items in Catalog| x 100%"),   # Jadon & Patil 综述 arXiv:2312.16015（“实际被推荐出的”，按统计期累计）
    "user_coverage_bellogin_said": "number of users that receive at least one recommendation",
    "coverage_definitions_differ": True,  # “能被推荐” 对 “实际被推荐”：前者是算法能力上限，后者与统计期和 k 有关
    "coverage_source_is_primary_definition": False,   # 两处都是方法论/综述类文献的转述，不是覆盖率的原始出处
    "ref": ("Rendle, arXiv:1912.02263v1 §3、脚注 2；Bellogín & Said, arXiv:2102.00482（UMUAI）；"
            "Jadon & Patil, arXiv:2312.16015"),
}

SAMPLED_EVALUATION = {
    "paper": "Rendle, “Evaluation Metrics for Item Recommendation under Sampling”",
    "arxiv": "1912.02263v1",
    # 摘要: “sampled metrics are inconsistent with their exact version. Sampled metrics do not persist relative
    #   statements, e.g., algorithm A is better than B, not even in expectation.”
    "sampled_metrics_inconsistent_with_exact": True,
    "inconsistent_even_in_expectation": True,
    # 摘要: “the smaller the sampling size, the less difference between metrics, and for very small sampling
    #   size, all metrics collapse to the AUC metric.”
    "small_samples_collapse_to_auc": True,
    # §3 末与 §4.2：只有 AUC 在采样下是一致的（“Only AUC is consistent between sampling and exact computation.”）
    "only_auc_consistent": True,
    # §4: 文献里常见做法的取值（作者综述他人论文，不是自己的实验）：
    #   m=100 对 n={4k,10k,17k,140k,2M}；m=50 对 n={2k,18k,14k}；m=200 对 n={17k,450k}
    "literature_samples": (
        {"m": 100, "n": (4_000, 10_000, 17_000, 140_000, 2_000_000)},
        {"m": 50,  "n": (2_000, 18_000, 14_000)},
        {"m": 200, "n": (17_000, 450_000)},
    ),
    # 作者的建议（§1 末与结论）: “if a study is really interested in metrics that emphasize the top of the list,
    #   it should not use sampled metrics.”
    "recommendation": "avoid sampled metrics if the top-of-list characteristic matters",
    # 论文里“A 的采样平均精度是 B 的 2 倍而精确指标相反”那一例是**作者构造的玩具例子**，不是真实数据——**不印**
    "toy_example_is_synthetic": True,
    # Dacrema 2019 §4.2 另证：采样协议在文献里确实被广泛使用（“100 negative items or 50 negative items for each positive”）
    "usage_in_literature_ref": "arXiv:1907.06902v3 §4.2",
    # 采样评测是否改变了**某个具体已发表结论**：本卡未核到——不下断言
    "changed_a_published_ranking": None,
    "ref": "arXiv:1912.02263v1 摘要、§1、§4、§4.2、结论",
}

# ============================== 七、本章明确不印的数
NOT_PRINTED = {
    "platform_internal_metrics": ("任何平台的内部指标提升（“某算法上线后点击率/时长/留存/收入提升百分之多少”）——"
                                  "平台博客、发布会、媒体报道一律不算原始资料，且基线、人群、统计期都不可核"),
    "cross_paper_effect_comparison": ("不同论文之间的命中率/NDCG/召回率比较——数据集、划分、负样本数、截断各不相同；"
                                      "含 Dacrema 论文里各表的绝对数值"),
    "toppopular_metric_values": "TopPopular 在任何数据集上的命中率/NDCG 数值——跨论文、跨协议不可比，只引“强弱取决于流行度偏度”这一层",
    "amazon_period_month": "Amazon Reviews 2023 的起始月份——论文写 Jun 1996，官方站写 May 1996，口径矛盾",
    "amazon_voluntariness": "Amazon 评论/评分是否自愿、评分刻度怎么定——论文与官方站均未说明，未核到",
    "amazon_non_random_statement": "Amazon Reviews 2023 官方关于“非随机样本”的说明——未核到",
    "movielens_readme_chose_movies": ("“MovieLens 官方 README 写了用户自己选电影来评分”——README 里**没有**这句；"
                                      "README 说的是“Users were selected at random for inclusion”（挑用户随机）。"
                                      "‘只给眼前出现的电影打分’出自 Harper & Konstan 论文 §2，必须引论文而不是 README"),
    "ml20m_density_0_54": "ML-20M 的密度 0.54%——论文表印的与其自己计数算出的 0.529% 对不上，原因未核到；本章用自己算的并注明",
    "ml1m_official_readme": "MovieLens 1M 官方 README 的原文——本次取不到（页面只给 “1 million ratings from 6000 users on 4000 movies” 的约数），1M 的数全取自 Harper & Konstan Table II",
    "yelp_dataset": "Yelp 公开数据集的规模与口径——本次未核到官方说明，不收",
    "sampled_eval_changed_a_ranking": "“采样评测改变了某个具体已发表论文的排名结论”——本卡只核到 Rendle 的理论与构造例，未核到真实案例",
    "rendle_toy_example": "Rendle 论文里“采样后平均精度 2 倍而精确指标相反”的构造例——合成数据，不印",
    "krichene_rendle_kdd2020": "Krichene & Rendle, KDD 2020 版《On Sampled Metrics for Item Recommendation》的原文——本次只读了 Rendle 的 arXiv:1912.02263v1，该版未读",
    "online_vs_offline_general": ("“离线提升一般对应/不对应在线提升”的普遍结论——只核到 Beel & Langer 在研究论文推荐这一个领域的 "
                                  "“sometimes contradict”；不外推到电商、视频、新闻"),
    "meta_model_f_embedding": "model-F（12T 参数）的嵌入表规模——缺特征数（原文前后不一：single / a few），四样不全",
    "meta_m1_m3_embedding": "M1prod—M3prod 的嵌入表规模——缺嵌入维度，且大小只给 tens / hundreds 量级词",
    "embedding_memory_stated": "DLRM 论文没有给“嵌入表占多少显存”——占用只能由本书折算（上界、不含优化器状态），不得写成论文数",
    "vendor_embedding_scale": "任何厂商（含字节、阿里、腾讯、Meta 其他产品）博客或发布会里的“万亿参数”“多少 TB 嵌入表”——非论文正文，不收",
    "cn_enforcement": "第十七条的执法数据、各平台“关闭个性化推荐”开关的落地情况——不属于法规原文，未核到",
    "eu_designated_vlops": "被欧盟委员会指定为超大型平台的具体名单与日期——本次未取官方指定决定原文，不收",
    "dsa_art_27_3_functionality": "DSA 第 27(3) 条“随时选择并修改偏好的选项”的功能要求只引原文，不展开各平台实现",
    "k_core_numbers": "Amazon Reviews 2023 过滤前后（5-core 等）的规模对比数——本次未核到官方数值",
    "coverage_primary_source": "覆盖率的原始出处（首次定义的论文）——本次只核到两处转述性文献，措辞还不一致",
}

# 允许出现在字典键里的“指标名”检查：凡出现下列字样的键，一律视为在收“提升”类数字
_FORBIDDEN_KEY = re.compile(r"(lift|uplift|improv|boost|gain_pct|increase_pct|retention|revenue|gmv|dau|mau|"
                            r"ctr_|_ctr|click_through|conversion|watch_time|online_metric)", re.I)


def _walk_keys(obj, path=""):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield f"{path}.{k}" if path else str(k)
            yield from _walk_keys(v, f"{path}.{k}" if path else str(k))


def check() -> None:
    """最容易被引错的几条，用断言钉住。核不到的必须 is None；口径不全的不许 printable。"""
    # ---- 零、没有任何平台内部指标字段
    mods = {
        "MOVIELENS_RELEASES": MOVIELENS_RELEASES, "MOVIELENS_COLLECTION": MOVIELENS_COLLECTION,
        "AMAZON_REVIEWS_2023": AMAZON_REVIEWS_2023, "REPRODUCIBILITY_2019": REPRODUCIBILITY_2019,
        "REPRODUCIBILITY_2021": REPRODUCIBILITY_2021, "OFFLINE_VS_ONLINE": OFFLINE_VS_ONLINE,
        "ACCURACY_VS_VALUE": ACCURACY_VS_VALUE, "BASELINE_TUNING_2019": BASELINE_TUNING_2019,
        "POPULARITY_BASELINE": POPULARITY_BASELINE, "CN_ALGORITHM_REGULATION": CN_ALGORITHM_REGULATION,
        "EU_DSA": EU_DSA, "EMBEDDING_RECORDS": EMBEDDING_RECORDS, "METRIC_DEFINITIONS": METRIC_DEFINITIONS,
        "SAMPLED_EVALUATION": SAMPLED_EVALUATION, "DENSITY_MISMATCH_20M": DENSITY_MISMATCH_20M,
    }
    for name, d in mods.items():
        for key in _walk_keys(d):
            assert not _FORBIDDEN_KEY.search(key), \
                f"{name}.{key}：本章不收任何平台的内部指标提升（点击率/留存/收入等），也不收提升类字段"
    assert "platform_internal_metrics" in NOT_PRINTED and "cross_paper_effect_comparison" in NOT_PRINTED

    # ---- 一、数据集：非随机样本；README 的“随机”指挑用户而不是挑评分
    assert MOVIELENS_COLLECTION["is_not_random_sample"] is True, \
        "公开数据集不是随机样本：用户只给眼前出现的东西打分，而眼前出现什么是推荐系统定的"
    assert MOVIELENS_COLLECTION["dataset_is_product_of_previous_recommendations"] is True
    assert MOVIELENS_COLLECTION["feedback_loop_in_collection"] is True
    assert MOVIELENS_COLLECTION["users_rate_only_what_appears_on_screen"] is True
    assert MOVIELENS_COLLECTION["users_selected_at_random_in_readme"] is True and \
        MOVIELENS_COLLECTION["ratings_selected_at_random"] is False, \
        "README 的 “selected at random” 说的是挑用户，不是挑评分——这两层不许混"
    assert MOVIELENS_COLLECTION["official_readme_says_users_chose_movies_themselves"] is None, \
        "README 里没有“用户自己选电影”这句话，不许说它有"
    assert MOVIELENS_COLLECTION["scale_before"] != MOVIELENS_COLLECTION["scale_after"], \
        "2003-02 的 v3 把整星改成半星：同一份数据里前后评分粒度不同"
    for k, r in MOVIELENS_RELEASES.items():
        assert r["ratings"] > 0 and r["users"] > 0 and r["movies"] > 0
        assert r["min_ratings_per_user"] == 20, f"{k}: 每个入选用户至少评过 20 部"
        assert r["ratings"] >= r["min_ratings_per_user"] * r["users"], \
            f"{k}: 评分数不可能少于 用户数 × 20（自洽检查）"
        assert r["ratings"] <= r["users"] * r["movies"], f"{k}: 评分数不能超过 用户 × 电影"
    assert DENSITY_MISMATCH_20M["reported_pct"] != round(DENSITY_MISMATCH_20M["calc_pct"], 2) and \
        DENSITY_MISMATCH_20M["resolved"] is None, \
        "论文 Table II 的 20M 密度（0.54）与其自己的计数算出的 0.53 对不上——口径矛盾，不许当作自家计算印"
    # Amazon：口径缺口必须保持 None
    assert AMAZON_REVIEWS_2023["period_start_conflict"] and \
        AMAZON_REVIEWS_2023["period_start_paper"] != AMAZON_REVIEWS_2023["period_start_site"], \
        "Amazon Reviews 2023 起始月份论文与官方站不一致"
    assert AMAZON_REVIEWS_2023["reviews_are_voluntary"] is None and \
        AMAZON_REVIEWS_2023["rating_scale_defined"] is None and \
        AMAZON_REVIEWS_2023["is_not_random_sample_official_statement"] is None, \
        "Amazon 评论是否自愿、评分刻度、非随机说明：论文与官方站均未说，不许补"
    assert not AMAZON_REVIEWS_2023["split_is_random"] and AMAZON_REVIEWS_2023["k_core_filter_keeps_popular_items"]
    assert sum(AMAZON_REVIEWS_2023["split_ratio"]) == 10

    # ---- 二、离线与在线：两类证据不混；Dacrema 两版不是两项独立研究
    assert not REPRODUCIBILITY_2019["uses_online_experiment"] and not REPRODUCIBILITY_2021["uses_online_experiment"], \
        "Dacrema 两篇只做离线复现，没有在线实验——不许拿它当“离线不等于在线”的证据"
    assert REPRODUCIBILITY_2019["papers_reproducible"] / REPRODUCIBILITY_2019["papers_found"] < 0.4
    assert REPRODUCIBILITY_2021["extends_2019_study"] and \
        REPRODUCIBILITY_2021["papers_found"] > REPRODUCIBILITY_2019["papers_found"], \
        "2021 版是 2019 版的扩展，两组数字不是两项独立研究"
    assert REPRODUCIBILITY_2019["tuning_runs_per_baseline"] == 35 and REPRODUCIBILITY_2019["tuning_random_init"] == 5
    assert len(REPRODUCIBILITY_2019["baselines"]) == REPRODUCIBILITY_2019["n_baselines"]
    assert OFFLINE_VS_ONLINE["offline_sometimes_contradicts_online"] and \
        not OFFLINE_VS_ONLINE["contradiction_is_universal"], "原文是 sometimes，不是 always"
    assert OFFLINE_VS_ONLINE["limited_to_research_paper_domain"]
    assert not ACCURACY_VS_VALUE["measured_in_this_paper"] and ACCURACY_VS_VALUE["cited_from_other_works"]
    assert BASELINE_TUNING_2019["task_is_rating_prediction"], "Rendle 等人那篇是评分预测（RMSE），不是 top-n"

    # ---- 三、流行度基线
    assert not POPULARITY_BASELINE["is_personalized"]
    assert POPULARITY_BASELINE["epinions_gini"] > POPULARITY_BASELINE["citeulike_a_gini"], \
        "Epinions 的流行度分布比 CiteULike-a 更偏（Gini 0.69 对 0.37）——基线强弱随数据集而变"
    assert POPULARITY_BASELINE["provided_test_split_gini"] > POPULARITY_BASELINE["random_split_gini"], \
        "论文给的测试划分比真随机划分的流行度更偏（0.92 对 0.79）"
    assert POPULARITY_BASELINE["strength_depends_on_popularity_skew"] and \
        not POPULARITY_BASELINE["metric_values_printed"]

    # ---- 四、法规：条款号、“或者”、适用范围
    assert CN_ALGORITHM_REGULATION["art_17_1_is_either_or"] and "不针对其个人特征的选项" in CN_ALGORITHM_REGULATION["art_17_1"] \
        and "便捷的关闭算法推荐服务的选项" in CN_ALGORITHM_REGULATION["art_17_1"], \
        "第十七条第一款：二选一（“或者”），不是两项都要"
    assert CN_ALGORITHM_REGULATION["effective"] == "2022-03-01" and CN_ALGORITHM_REGULATION["signed"] == "2021-12-31"
    assert CN_ALGORITHM_REGULATION["enforcement_stats"] is None
    assert "not based on profiling" in EU_DSA["art_38"] and EU_DSA["art_38_applies_to"].startswith("very large"), \
        "DSA 第 38 条只对超大型平台与超大型搜索引擎"
    assert EU_DSA["vlop_threshold_monthly_recipients_in_union"] == 45_000_000
    assert EU_DSA["art_27_applies_to_all_online_platforms"] and EU_DSA["applies_from"] == "2024-02-17"

    # ---- 五、嵌入表：四样齐全才 printable；不齐的必须在 NOT_PRINTED 登记
    for k, rec in EMBEDDING_RECORDS.items():
        complete = all(rec[f] is not None for f in ("model", "n_features", "dim", "precision"))
        assert rec["complete"] == complete, f"{k}: complete 标记与四项是否齐全不一致"
        assert rec["printable"] == complete, f"{k}: 四样不全不得 printable"
        if not complete:
            assert rec.get("gap"), f"{k}: 四样不全必须写明缺口"
    assert EMBEDDING_RECORDS["dlrm_criteo_kaggle"]["printable"] and \
        EMBEDDING_RECORDS["dlrm_criteo_kaggle"]["memory_stated_in_paper"] is None, \
        "DLRM 论文没给显存/内存数，占用只能折算并注明"
    assert "meta_model_f_embedding" in NOT_PRINTED and "meta_m1_m3_embedding" in NOT_PRINTED
    assert EMBEDDING_RECORDS["meta_model_f"]["n_features"] is None and \
        EMBEDDING_RECORDS["meta_production_m1_m3"]["dim"] is None, "缺口字段必须保持 None，不许用记忆填"

    # ---- 六、指标定义与采样评测
    assert METRIC_DEFINITIONS["recall_is_hit_ratio"] and METRIC_DEFINITIONS["ndcg_gain_is_binary"]
    assert METRIC_DEFINITIONS["coverage_definitions_differ"] and \
        not METRIC_DEFINITIONS["coverage_source_is_primary_definition"], \
        "覆盖率两处原文措辞不同（“可被推荐”对“实际被推荐”），且都不是原始出处"
    assert SAMPLED_EVALUATION["sampled_metrics_inconsistent_with_exact"] and \
        SAMPLED_EVALUATION["inconsistent_even_in_expectation"] and SAMPLED_EVALUATION["only_auc_consistent"]
    assert SAMPLED_EVALUATION["changed_a_published_ranking"] is None and SAMPLED_EVALUATION["toy_example_is_synthetic"], \
        "具体已发表论文的排名被采样评测改变没核到；Rendle 的 2 倍例子是构造的"
    for row in SAMPLED_EVALUATION["literature_samples"]:
        assert all(n > row["m"] for n in row["n"]), "采样的负样本数必须远小于候选总数"

    # ---- 七、不印清单本身
    for key in ("platform_internal_metrics", "cross_paper_effect_comparison", "movielens_readme_chose_movies",
                "meta_model_f_embedding", "meta_m1_m3_embedding", "amazon_voluntariness", "ml20m_density_0_54"):
        assert key in NOT_PRINTED, f"{key} 必须留在 NOT_PRINTED 里"


check()
