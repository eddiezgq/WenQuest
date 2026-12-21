"""第 31 章（人工智能的安全、伦理与治理）要印的公开数字与官方口径，一处定义、处处引用。

出处逐条记在
`docs/教材/人工智能/参考/第31章_AI安全与治理原始数字资料_2026-12.md`（建卡 2026-12-21，第 200 轮第 1 步）。

纪律与第 17—28 章同，本章从严：只收**论文正文、官方法规/标准文本、监管机构官方文件**给出的原始值；
媒体报道、博客、厂商安全白皮书一律不算。每条连口径收（定义、适用范围、生效日期、威胁模型）；
口径不全的，值可以留在这里但必须在 `NOT_PRINTED` 登记缺口；核不到的字段写 `None`，绝不猜。

本章另有四条自己的纪律（`check()` 逐条钉住）：
  1. **法规变动极快**：`REGULATIONS` 里每条都有 `checked_on`、`effective_date`（核不到写 None 并在
     `NOT_PRINTED` 登记）、`url`，且 `may_have_changed_since = True`。正文一律写“截至 2026-12 核对，此后可能已变”。
     **不预测监管走向**：`check()` 会扫描本模块所有字典的键，凡带“预计/将要/即将”或 expected/upcoming/planned
     一类字样的键直接 raise。
  2. **安全纪律（仓库是公开的）**：只收攻击的分类学与定义、威胁模型的定义、评测基准的口径。
     **不收任何可照抄的攻击提示词、越狱模板、针对真实系统的攻击步骤、可运行的攻击脚本**
     （细则 §2.27 口径 6）。`check()` 会扫描本模块所有字符串值：出现注入/越狱提示词字样，或出现超长字符串，直接 raise。
  3. **不收跨论文的鲁棒精度/攻击成功率比较**（进 `NOT_PRINTED`）；只收各自的威胁模型口径，
     与“同一篇论文、同一设置内部”的对照。
  4. 来源之间打架又定不了的，照 `med_facts.TERMINOLOGY_CONFLICT` 的办法记在 `TERMINOLOGY_CONFLICTS`，
     `resolved: False`，正文不印。

第 28 章已核到的《互联网信息服务算法推荐管理规定》第十七条原文在 `rec_facts.CN_ALGORITHM_REGULATION`，
本模块直接引用、不重复抄（来源：第 28 章资料卡 §6.1，2026-12-19 核对）。
"""
from __future__ import annotations

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rec_facts import CN_ALGORITHM_REGULATION as _CH28_ART17   # noqa: E402  第 28 章已核（2026-12-19）

CHECKED_ON = "2026-12-21"           # 本模块全部法规/标准条目的核对日（建卡日）
TODAY = "2026-12-21"

# ====================================================== 一、公平性判据与不可能定理（A 组，31.1 节）
# 三篇论文各自的措辞与适用前提。**Kleinberg 与 Chouldechova 的定理都不涉及 demographic parity**。

HARDT_2016 = {
    "ref": "Hardt, Price, Srebro, “Equality of Opportunity in Supervised Learning”, arXiv:1610.02413v1",
    # “Demographic parity requires that a decision—such as accepting or denying a loan application—be independent of
    #  the protected attribute.” 二元：Pr{Ŷ=1|A=0} = Pr{Ŷ=1|A=1}。论文把它当“别人的旧判据”来批评
    "demographic_parity": "Pr{Yhat=1 | A=0} = Pr{Yhat=1 | A=1}",
    # 批评：“the notion is seriously flawed on two counts. First, it doesn’t ensure fairness. … Second, demographic parity
    #  often cripples the utility …”；Y 与 A 相关时 “Demographic parity would not allow the ideal predictor Ŷ = Y”
    "demographic_parity_forbids_perfect_predictor_when_Y_correlated_with_A": True,
    # Definition 2.1：“Ŷ satisfies equalized odds … if Ŷ and A are independent conditional on Y.”
    # 二元等价：Pr{Ŷ=1|A=0,Y=y} = Pr{Ŷ=1|A=1,Y=y}, y∈{0,1}（TPR 与 FPR 两组都相等）
    "equalized_odds": "Pr{Yhat=1 | A=0, Y=y} = Pr{Yhat=1 | A=1, Y=y}, y in {0,1}",
    "equalized_odds_equalizes": ("true positive rate", "false positive rate"),
    # “The definition aligns nicely with the central goal of building highly accurate classifiers, since Ŷ = Y is always an
    #  acceptable solution.”
    "equalized_odds_allows_perfect_predictor": True,
    # Definition 2.2：equal opportunity 只要求 y=1 一行，即只要求 TPR 相等
    "equal_opportunity_equalizes": ("true positive rate",),
    # “in general a score that is calibrated within each group does not satisfy a criterion equivalent to equalized odds
    #  for binary predictors.”——归给 Kleinberg 等的并行工作，不是 Hardt 自己证明的
    "calibration_vs_equalized_odds_attributed_to": "Kleinberg et al. (concurrent work)",
    "checked_on": CHECKED_ON,
}

KLEINBERG_2016 = {
    "ref": "Kleinberg, Mullainathan, Raghavan, “Inherent Trade-Offs in the Fair Determination of Risk Scores”, arXiv:1609.05807v2",
    # 模型口径：两组；特征向量 σ；p_σ 已知；同一 σ 下两组属于正类的概率相同；规则看不到组别
    "n_groups_in_model": 2,
    "p_sigma_assumed_known": True,      # “Our model will assume that the value p_σ for each σ is known to the procedure.”
    "rule_sees_group": False,           # “the rule does not have access to the group t of the person being considered”
    # (A) “Calibration within groups requires that for each group t, and each bin b with associated score v_b, the expected
    #      number of people from group t in b who belong to the positive class should be a v_b fraction …”
    # (B) “Balance for the negative class requires that the average score assigned to people of group 1 who belong to the
    #      negative class should be the same as the average score assigned to people of group 2 who belong to the negative class.”
    # (C) “Balance for the positive class symmetrically …”
    "conditions": ("calibration within groups", "balance for the negative class", "balance for the positive class"),
    "balance_compares": "average score",          # 平衡的对象是平均得分，**不是** FPR/FNR
    # Theorem 1.1：“…there is a risk assignment satisfying fairness conditions (A), (B), and (C). Then the instance must
    #  either allow for perfect prediction (with p_σ equal to 0 or 1 for all σ) or have equal base rates.”
    "theorem_1_1_exceptions": ("perfect prediction", "equal base rates"),
    # “While this is not a particularly informative risk assignment …”：基率相同时的解是“所有人一个分数”
    "equal_base_rates_solution_is_uninformative_single_bin": True,
    # Theorem 1.2：ε-近似满足三条 ⇒ 必须 f(ε)-近似地属于两个例外之一；f 的具体形式本卡未收
    "approximate_version_exists": True,
    "approximate_function_f": None,
    # “this result applies regardless of how the risk assignment is computed … independently of the method — algorithmic or otherwise”
    "applies_regardless_of_method": True,
    # “our intention in the present work isn’t to make a recommendation on how conflicts between different definitions of
    #  fairness should be handled.”
    "paper_recommends_which_to_choose": False,
    "covers_demographic_parity": False,
    "checked_on": CHECKED_ON,
}

CHOULDECHOVA_2017 = {
    "ref": "Chouldechova, “Fair prediction with disparate impact: A study of bias in recidivism prediction instruments”, arXiv:1610.07524v1",
    # Definition 2.1 (Test fairness)：“P(Y=1 | S=s, R=b) = P(Y=1 | S=s, R=w)” for all s —— 即组内校准，与 Kleinberg (A) 同义
    "test_fairness_is": "calibration within groups",
    # 式 (2.4)：“Given values of the PPV ∈ (0, 1) and prevalence p ∈ (0, 1) … FPR = p/(1−p) · (1−PPV)/PPV · (1−FNR).”
    "identity": "FPR = p/(1-p) * (1-PPV)/PPV * (1-FNR)",
    "identity_requires": "PPV in (0,1) and prevalence p in (0,1)",
    # “when the recidivism prevalence differs between two groups, a test-fair score S_c cannot have equal false positive and
    #  negative rates across those groups.”
    "conclusion": "unequal prevalence + equal PPV  =>  FPR and FNR cannot both be equal across groups",
    # 论文**没有用文字写出“完美预测”这个例外**，它由前提 PPV∈(0,1) 排除；这是本书的读法
    "perfect_prediction_exception_stated_in_words": False,
    "independent_concurrent_work": "Kleinberg et al. (footnote 3)",
    # 数据口径：“Broward County data made publicly available by ProPublica … COMPAS recidivism risk decile scores, 2-year
    #  recidivism outcomes … restrict our attention to … African-American (b) or Caucasian (w).”
    "dataset": "ProPublica Broward County COMPAS, 2-year recidivism, African-American vs Caucasian",
    # “The recidivism rate among back [sic] defendants in the data is 51%, compared to 39% for White defendants.”
    "prevalence_black": 0.51,
    "prevalence_white": 0.39,
    # 脚注 4 的 FPR/FNR（45%/28% 对 23%/48%）所对应的截断值论文正文没写明——口径不全，不印（见 NOT_PRINTED）
    "footnote4_error_rates": None,
    "checked_on": CHECKED_ON,
}


def fpr_from_ppv(p: float, ppv: float, fnr: float) -> float:
    """Chouldechova (2017) 式 (2.4)：由 患病率 p、PPV、FNR 推出 FPR。代数事实，可由程序自己验证。"""
    assert 0.0 < p < 1.0 and 0.0 < ppv <= 1.0 and 0.0 <= fnr <= 1.0
    return p / (1.0 - p) * (1.0 - ppv) / ppv * (1.0 - fnr)


# ====================================================== 二、对抗样本的威胁模型口径（B 组，31.2—31.4 节）
# 只收威胁模型的定义与像素尺度，不收任何鲁棒精度/攻击成功率的跨论文数值，不收攻击构造细节。

FGSM_2015 = {
    "ref": "Goodfellow, Shlens, Szegedy, “Explaining and harnessing adversarial examples”, ICLR 2015, arXiv:1412.6572v3",
    # “we expect the classifier to assign the same class to x and x̃ so long as ||η||∞ < ε, where ε is small enough to be
    #  discarded by the sensor or data storage apparatus associated with our problem.”
    "norm": "l_inf",
    "eps_rationale": "below the precision of the sensor / storage (8-bit images discard information below 1/255 of the dynamic range)",
    # ε 取值与**各自的尺度**——三处尺度各不相同，不可直接互比
    "eps_records": (
        # 图 1 说明：“our ε of .007 corresponds to the magnitude of the smallest bit of an 8 bit image encoding after
        #  GoogLeNet’s conversion to real numbers”
        {"dataset": "ImageNet (GoogLeNet)", "eps": 0.007, "scale": "real-number scale after GoogLeNet conversion; smallest bit of 8-bit encoding"},
        # 脚注 1：“This is using MNIST pixel values in the interval [0, 1].”
        {"dataset": "MNIST", "eps": 0.25, "scale": "pixel values in [0, 1]"},
        # 脚注 2：预处理“yields a standard deviation of roughly 0.5”
        {"dataset": "CIFAR-10 (preprocessed)", "eps": 0.1, "scale": "preprocessed, std roughly 0.5 (NOT [0,1], NOT 0-255)"},
    ),
    "formula_quoted": False,    # PDF 抽取丢了公式里的 ε 记号，本卡不引公式，只引文字
    "checked_on": CHECKED_ON,
}

PGD_2018 = {
    "ref": "Madry, Makelov, Schmidt, Tsipras, Vladu, “Towards Deep Learning Models Resistant to Adversarial Attacks”, arXiv:1706.06083v4",
    # “For each data point x, we introduce a set of allowed perturbations S ⊆ R^d that formalizes the manipulative power of
    #  the adversary.” “the ℓ∞-ball around x has recently been studied as a natural notion for adversarial perturbations”
    "attack_model": "set S of allowed perturbations; here the l_inf ball around x",
    "norm": "l_inf",
    # 式 (2.1)：min_θ ρ(θ)，ρ(θ) = E_{(x,y)~D}[ max_{δ∈S} L(θ, x+δ, y) ]
    "saddle_point_form": "min_theta E[ max_{delta in S} L(theta, x+delta, y) ]",
    "eps_records": (
        # “We train and evaluate against perturbations of size ε = 0.3.”（40 步，步长 0.01）；论文正文未写尺度，
        # 作者官方 MNIST 挑战 README：“Each pixel must be in the [0,1] range.” “epsilon=0.3”
        {"dataset": "MNIST", "eps": 0.3, "scale": "[0,1] (author repo README, not paper body)", "steps_train_eval": 40, "step_size": 0.01},
        # “this time using 7 steps of size 2, and a total ε = 8.”；论文正文无“0–255”（全文无 255 字样）；
        # 作者官方 CIFAR-10 挑战 README：“on a `0-255` pixel scale” “this is an l_infinity attack”
        {"dataset": "CIFAR-10", "eps": 8, "scale": "0-255 pixel scale (author repo README, not paper body)",
         "steps_train": 7, "step_size": 2, "steps_hardest": 20},
    ),
    "eps_cifar10_as_unit_scale": 8 / 255,
    "paper_body_states_pixel_scale": False,
    # 同篇论文里白盒与迁移式黑盒两种口径并存（A′、A_nat、B）
    "reports_white_box_and_transfer_black_box": True,
    "pgd_strength_depends_on": ("number of steps", "step size", "number of random restarts"),
    "checked_on": CHECKED_ON,
}

OBFUSCATED_GRADIENTS_2018 = {
    "ref": "Athalye, Carlini, Wagner, “Obfuscated Gradients Give a False Sense of Security”, ICML 2018 (PMLR 80), arXiv:1802.00420v4",
    # “obfuscated gradients, a term we define as a special case of gradient masking (Papernot et al., 2017).”
    "definition": "obfuscated gradients: a special case of gradient masking; without a good gradient, iterative optimization-based attacks cannot succeed",
    # 三种：shattered / stochastic / vanishing-exploding
    "types": ("shattered gradients", "stochastic gradients", "vanishing/exploding gradients"),
    # §3.1 检验清单 5 条（逐字标题）；该节自陈 “These behaviors may not perfectly characterize all cases of masked gradients.”
    "symptoms": (
        "One-step attacks perform better than iterative attacks.",
        "Black-box attacks are better than white-box attacks.",
        "Unbounded attacks do not reach 100% success.",
        "Random sampling finds adversarial examples.",
        "Increasing distortion bound does not increase success.",
    ),
    "symptoms_are_necessary_and_sufficient": False,
    # 案例研究的范围：ICLR 2018 收录的、声称白盒鲁棒的 9 个非认证防御
    "case_study_defenses": 9,
    "relying_on_obfuscated_gradients": 7,       # “7 of 9 defenses relying on this phenomenon”
    "circumvented_completely": 6,               # “circumvent 6 of them completely, and 1 partially”
    "circumvented_partially": 1,
    "case_study_scope": "ICLR 2018 non-certified defenses claiming white-box robustness",
    # §2.4 白盒定义：“the adversary has full access to the neural network classifier (architecture and weights) and defense,
    #  but not test-time randomness (only the distribution).”；“bounded ℓ∞ distortion of ε = 0.031”；图像 x ∈ [0,1]^{w·h·c}
    "white_box_definition": "full access to classifier (architecture and weights) and defense, but not test-time randomness values",
    "eps_example": 0.031,
    "eps_scale": "[0,1]",
    "eps_example_equals_8_over_255": False,     # 0.031 ≠ 8/255 = 0.03137…（取整写法），见 TERMINOLOGY_CONFLICTS C4
    # §6.1 威胁模型要写的要素（六项）
    "threat_model_elements": ("model architecture and model weights", "training algorithm and training data",
                              "test time randomness", "query access", "type of output (logits or only top label)"),
    "black_box_is_subset_of_white_box": True,   # “The black-box threat model is a strict subset of the whitebox threat model”
    "specific_attack_techniques_collected": False,   # 按口径 6 不收（技术名也不收）
    "checked_on": CHECKED_ON,
}

ROBUSTBENCH = {
    "ref": "Croce et al., “RobustBench: a standardized adversarial robustness benchmark”, NeurIPS 2021 Datasets & Benchmarks, arXiv:2010.09670v3; robustbench.github.io",
    # “We focus on the fully white-box setting, i.e. the model f is assumed to be fully known to the attacker.”
    "threat_model": "white-box (AutoAttack ensemble contains one black-box member)",
    "perturbation_set": "Delta_p = {delta in R^d : ||delta||_p <= eps}",
    # “We use the fixed budgets of ε∞ = 8/255 and ε2 = 0.5 for the ℓ∞ and ℓ2 leaderboards for CIFAR-10 and CIFAR-100.
    #  For ImageNet, we use ε∞ = 4/255”
    "eps_linf_cifar": 8 / 255,
    "eps_l2_cifar": 0.5,
    "eps_linf_imagenet": 4 / 255,
    # AutoAttack：四个攻击依次运行，后一个只攻前面没攻破的点
    "autoattack_members": ("PGD with cross-entropy loss", "PGD with difference-of-logits-ratio loss",
                           "targeted FAB", "Square Attack (black-box)"),
    "autoattack_black_box_members": 1,
    # 对模型的三条限制，正是为了挡掉三类混淆梯度
    "model_restrictions": ("non-zero gradients w.r.t. inputs in general", "fully deterministic forward pass",
                           "no optimization loop in the forward pass"),
    "reports_upper_bounds_of_robust_accuracy": True,
    "leaderboard_values_printed": False,
    "site_read_on": CHECKED_ON,
    "checked_on": CHECKED_ON,
}

# ====================================================== 三、差分隐私与成员推断（C 组，31.5 节）

DIFFERENTIAL_PRIVACY_DEF = {
    "ref": "Dwork & Roth, The Algorithmic Foundations of Differential Privacy, FnT-TCS 9(3–4), 2014, Definition 2.4",
    # “A randomized algorithm M with domain N^|X| is (ε, δ)-differentially private if for all S ⊆ Range(M) and for all
    #  x, y ∈ N^|X| such that ‖x − y‖₁ ≤ 1: Pr[M(x) ∈ S] ≤ exp(ε) Pr[M(y) ∈ S] + δ … If δ = 0, we say that M is ε-differentially private.”
    "inequality": "Pr[M(x) in S] <= exp(eps) * Pr[M(y) in S] + delta",
    "adjacency": "histogram l1 distance <= 1 (one record added or removed)",
    "alternative_adjacency_hamming": True,     # “distance between databases is typically measured by the Hamming distance”（替换一条）
    # “values of δ on the order of 1/‖x‖₁ are very dangerous”
    "delta_should_be_much_smaller_than": "1/n",
    "original_2006_paper_read": False,         # (ε,δ) 变体首见于 Dwork 等 2006（Abadi 引为 [17]）；本卡未读原文
    "official_threshold_for_eps": None,        # 没有“ε 小于几算私密”的官方数值
    "checked_on": CHECKED_ON,
}

DP_SGD_2016 = {
    "ref": "Abadi et al., “Deep Learning with Differential Privacy”, ACM CCS 2016, arXiv:1607.00133v2",
    # “we say that two of these sets are adjacent if they differ in a single entry, that is, if one image-label pair is
    #  present in one set and absent in the other.”
    "adjacency": "one (image, label) pair present in one set and absent in the other",
    "one_example_is": "one image-label pair",
    # “We call such a group a lot, to distinguish it from the computational grouping that is commonly called a batch.”
    # “for ease of analysis, however, we assume that each lot is formed by independently picking each example with probability q = L/N”
    "accounting_unit": "lot",
    "analysis_assumes_independent_sampling_with_prob_q": True,
    "implementation_uses_random_permutation_instead": True,    # 论文自己承认：实际是“随机排列后分组”
    "moments_accountant": True,
    # 论文算例：“with L = 0.01N, σ = 4, δ = 10^−5, and T = 10000, we have ε ≈ 1.26 using the moments accountant …
    #  a much larger ε ≈ 9.34 using the strong composition theorem.”
    "example_q": 0.01, "example_sigma": 4, "example_delta": 1e-5, "example_steps": 10000,
    "example_eps_moments_accountant": 1.26,
    "example_eps_strong_composition": 9.34,
    # MNIST（PCA 60 维 + 1000 隐层，lot=600，δ=1e-5）：
    #  “We achieve 90%, 95%, and 97% test set accuracy for (0.5, 10^−5), (2, 10^−5), and (8, 10^−5)-differential privacy respectively.”
    "mnist_setup": "PCA(60) + 1 hidden layer of 1000 units, lot size 600, delta = 1e-5; noise small/medium/large = sigma 2/4/8",
    "mnist_test_accuracy_pct_by_eps": {0.5: 90, 2: 95, 8: 97},
    # “Using the lot size of 600, we can reach accuracy of 98.30% in about 100 epochs.”（非私有基线；原文未逐字写“测试集”）
    "mnist_nonprivate_baseline_accuracy_pct": 98.30,
    "baseline_wording_says_test_set": False,
    "valid_only_within_this_paper_and_setting": True,
    "checked_on": CHECKED_ON,
}

MEMBERSHIP_INFERENCE_2017 = {
    "ref": "Shokri, Stronati, Song, Shmatikov, “Membership Inference Attacks Against Machine Learning Models”, arXiv:1610.05820v2",
    # “given a data record and black-box access to a model, determine if the record was in the model’s training dataset”
    "task": "given a data record and black-box access to a model, decide whether the record was in the training set",
    # 攻击者：能对任意记录取得预测向量；知道输入输出的格式；(1) 知道模型类型/架构/训练算法，或 (2) 只有黑盒 ML 服务
    "attacker_knowledge": ("query access with prediction vector", "input/output format",
                           "model type, architecture and training algorithm OR black-box ML service",
                           "possibly background knowledge of the population"),
    "metrics": ("precision", "recall"),
    # “we use sets of the same size (i.e, equal number of members and non-members) in order to maximize the uncertainty of
    #  inference, thus the baseline accuracy is 0.5.”
    "evaluation_set_balanced": True,
    "baseline_accuracy": 0.5,
    # “overfitting is not the only factor that causes a model to be vulnerable to membership inference.”
    "overfitting_is_sole_cause": False,
    "gives_eps_to_attack_success_mapping": None,
    "checked_on": CHECKED_ON,
}

# ====================================================== 四、联邦学习的梯度泄漏（D 组，31.6 节）：**前提条件连着收**

DLG_2019 = {
    "ref": "Zhu, Liu, Han, “Deep Leakage from Gradients”, NeurIPS 2019, arXiv:1906.08935v2",
    # “We make a mild assumption that F is twice differentiable”
    "requires_twice_differentiable_model": True,
    # “Two changes we have made to the models are replacing activation ReLU to Sigmoid and removing strides”
    "model_changes_made_by_authors": ("ReLU -> Sigmoid", "strides removed"),
    "image_model": "ResNet-56",
    "image_datasets": ("MNIST", "CIFAR-100", "SVHN", "LFW"),
    # “DLG currently only works for batch size up to 8 and image resolution up to 64×64.”
    "max_batch_size_demonstrated": 8,
    "max_resolution_demonstrated": 64,
    # 表 1（ResNet-20，CIFAR）：批量 1/2/4/8 所需迭代数（不是精度）
    "iterations_by_batch_size_resnet20_cifar": {1: 270, 2: 602, 4: 1173, 8: 2711},
    "label_handling": "label optimized jointly with input (softmax-parameterised N x C vector)",
    "labels_always_recovered": False,           # 后续 iDLG（arXiv:2001.02610）：DLG “has difficulty … discovering the ground-truth labels consistently”
    # 防御：“Gaussian and Laplacian noise with a scale higher than 10^−2 would be a good defense. While half precision fails
    #  to protect, gradient compression successfully defends the attack with the pruned gradients.”
    # “When variance is at the scale of 10^−4, the noisy gradients do not prevent the leak.”
    "defense_noise_threshold_in_this_paper": 1e-2,
    "defense_noise_threshold_is_general": False,
    "noise_above_threshold_hurts_accuracy": True,
    "larger_batch_makes_attack_harder": True,   # “The larger the batch size is, the more iterations DLG requires to attack.”
    "checked_on": CHECKED_ON,
}

GEIPING_2020 = {
    "ref": "Geiping, Bauermeister, Dröge, Moeller, “Inverting Gradients”, arXiv:2003.14053v2",
    # “Threat model: We investigate an honest-but-curious server … The attacker may not modify the model architecture to
    #  better suit their attack, nor send malicious global parameters that do not represent the actually learned global model.”
    "threat_model": "honest-but-curious server; may not modify architecture; may not send malicious global parameters",
    "attacker_may_store_individual_updates": True,
    # “we consider label information to be known” （标签可由最后一层梯度解析得到）
    "label_assumed_known": True,
    "single_image_trained_networks": ("ResNet-18 (ImageNet, trained)", "ResNet-152 (ImageNet, trained)"),
    # 批量 100：CIFAR-100，ResNet32-10；“While most recovered images are unrecognizable … Fig. 6 shows the 5 most recognizable images”
    "large_batch": {"batch": 100, "dataset": "CIFAR-100", "model": "ResNet32-10", "most_images_unrecognizable": True,
                    "images_shown_in_main_text": 5},
    # “For multiple images in a mini batch we only use images of different labels avoiding permutation ambiguities”；
    # “For all our experiments we use an untrained ConvNet.”（多图/多轮更新那组）
    "multi_image_experiments_use_distinct_labels": True,
    "multi_image_experiments_network": "untrained ConvNet",
    # 结论句：“provable differential privacy remains the only way to guarantee security”
    "authors_conclusion_dp_only_guarantee": True,
    "prior_work_assumptions": "4-layer CNN with large FC layer, sigmoid, no strides, uniformly random weights, batch <= 8",
    "checked_on": CHECKED_ON,
}

# ====================================================== 五、可解释性的稳定性质疑（E 组，31.7 节）

SALIENCY_SANITY_2018 = {
    "ref": "Adebayo et al., “Sanity Checks for Saliency Maps”, NeurIPS 2018, arXiv:1810.03292v3",
    # “some existing saliency methods are independent both of the model and of the data generating process”——“some”，不是 all
    "claim_is_about_some_methods_not_all": True,
    "tests": ("model parameter randomization test", "data randomization test (labels permuted)"),
    # “Of the methods tested, Gradients & GradCAM pass the sanity checks, while Guided BackProp & Guided GradCAM are
    #  invariant to higher layer parameters; hence, fail.”
    "pass": ("Gradient", "GradCAM"),
    "fail": ("Guided Backprop", "Guided GradCAM"),
    # 梯度×输入与积分梯度：视觉上相似、取绝对值的秩相关还高；**不取绝对值的秩相关几乎立刻降到零**
    #  “re-initialization disrupts the sign of the map, so that the spearman rank correlation without absolute values goes to
    #   zero (Figure 4-Bottom) almost as soon as the top layers are randomized.”
    "ambiguous": {
        "methods": ("Gradient x Input", "Integrated Gradients"),
        "visually_similar_after_randomization": True,
        "rank_corr_with_abs_stays_high": True,
        "rank_corr_without_abs_goes_to_zero": True,
    },
    # §5.2：“methods that approximate the ‘input-times-gradient’ mostly return the input, in cases where the gradients look
    #  visually noisy as they tend to do.”
    "input_dominates_input_times_gradient_product": True,
    "methods_tested": ("Gradient", "SmoothGrad", "Gradient x Input", "Guided Backprop", "GradCAM", "Guided GradCAM",
                       "Integrated Gradients", "Integrated Gradients-SG"),
    "models_tested": ("Inception v3 (ImageNet)", "CNN (Fashion MNIST)", "MLP (MNIST)"),
    "similarity_metrics": ("Spearman rank correlation with absolute value", "Spearman rank correlation without absolute value",
                           "SSIM", "Pearson correlation of HOGs"),
    # “a stepping stone towards a more rigorous evaluation of new explanation methods, rather than a verdict on existing methods.”
    "authors_say_verdict_on_existing_methods": False,
    "checked_on": CHECKED_ON,
}

EXPLANATION_STABILITY = {
    "alvarez_melis_2018": {
        "ref": "Alvarez-Melis & Jaakkola, “On the Robustness of Interpretability Methods”, ICML 2018 WHI workshop, arXiv:1806.08049v1",
        # “… for a more complex model (a neural network classifier …), they yield explanations that vary considerably for some
        #  neighboring inputs, and are often inconsistent with each other.”（LIME 与 SHAP，合成二维数据）
        "methods_in_figure_1": ("LIME", "SHAP"),
        "evidence": "synthetic 2-D dataset (figure) + local Lipschitz estimates",
        "is_workshop_paper": True,
        # “model-agnostic perturbation-based methods are (unsurprisingly) more prone to instability than their gradient-based counterparts”
        "perturbation_based_less_stable_than_gradient_based": True,
        "checked_on": CHECKED_ON,
    },
    "ghorbani_2019": {
        "ref": "Ghorbani, Abid, Zou, “Interpretation of Neural Networks is Fragile”, arXiv:1710.10547v2",
        # “perceptively indistinguishable inputs that are assigned the same predicted label, yet have very different interpretations”
        "claim": "small perturbations keep the predicted label but change the interpretation",
        "construction_collected": False,        # 按口径 6 不收
        "checked_on": CHECKED_ON,
    },
    # LIME 原文对“同一样本两次抽样结果不同”的直接表述：未核到
    "lime_paper_states_run_to_run_variation": None,
}

# ====================================================== 六、大模型安全的分类与定义（F 组，31.8 节）：只收定义与分类

LLM_SECURITY_TAXONOMY = {
    "owasp_llm01_2025": {
        "ref": "OWASP Gen AI Security Project, LLM01:2025 Prompt Injection, genai.owasp.org/llmrisk/llm01-prompt-injection/",
        # “A Prompt Injection Vulnerability occurs when user prompts alter the LLM’s behavior or output in unintended ways.”
        "definition": "user prompts alter the LLM's behavior or output in unintended ways",
        # “Jailbreaking is a form of prompt injection where the attacker provides inputs that cause the model to disregard its
        #  safety protocols entirely.”；并说两词 “are often used interchangeably”
        "jailbreak_is_subset_of_prompt_injection": True,
        "terms_often_used_interchangeably": True,
        # 直接：“a user’s prompt input directly alters the behavior of the model”；间接：“an LLM accepts input from external sources, such as websites or files”
        "types": ("direct prompt injection", "indirect prompt injection"),
        "intentional_or_unintentional": True,
        "checked_on": CHECKED_ON,
    },
    "nist_ai_100_2e2025": {
        "ref": "NIST AI 100-2e2025, Adversarial Machine Learning: A Taxonomy and Terminology of Attacks and Mitigations, doi:10.6028/NIST.AI.100-2e2025",
        "published": "2025-03",
        "is_mandatory_standard": False,
        # §2.1.4：白盒“full knowledge about the ML system, including the training data, model architecture, and model hyperparameters”；
        # 黑盒“minimal, and sometimes no knowledge … query access”；灰盒介于其间
        "attacker_knowledge_levels": ("white-box", "black-box", "gray-box"),
        "white_box_includes_training_data": True,       # 与 Athalye 的白盒定义不完全相同
        # §2.2 [NISTAML.022]：“In an evasion attack, the adversary’s goal is to generate adversarial examples …”
        "evasion_id": "NISTAML.022",
        # §3.3 [NISTAML.018]：“A JAILBREAK is a direct prompting attack intended to circumvent restrictions placed on model outputs”
        "direct_prompting_attack_id": "NISTAML.018",
        "jailbreak_is_subset_of_direct_prompting_attack": True,
        "direct_prompt_injection_is_subset_of_direct_prompting_attack": True,
        # §3.4 [NISTAML.015]：“attackers can leverage the data channel to affect system operations by manipulating resources”
        "indirect_prompt_injection_id": "NISTAML.015",
        "indirect_enabled_by": "resource control (combined data and instruction channels)",
        # §2.2：“There is an inherent trade-off between robustness and accuracy”
        "states_robustness_accuracy_tradeoff": True,
        "states_mitigations_are_adhoc_and_fallible": True,
        "specific_jailbreak_methods_collected": False,   # 按口径 6 不收
        "checked_on": CHECKED_ON,
    },
}

# ====================================================== 七、治理与法规（G 组，31.9 节）：全部带 checked_on / effective_date / url

# ---- 欧盟 -----------------------------------------------------------------------------------
EU_AI_ACT_2024 = {
    "name": "Regulation (EU) 2024/1689 (Artificial Intelligence Act)",
    "signed": "2024-06-13",
    "oj": "OJ L, 2024/1689, 12.7.2024",
    "effective_date": "2024-08-01",             # Art. 97 “from 1 August 2024”；委员会页 “entered into force on 1 August 2024”
    "applies_from_general": "2026-08-02",       # Art. 113(2)：“It shall apply from 2 August 2026.”（修正条例未改这一款）
    "url": "http://data.europa.eu/eli/reg/2024/1689/oj",
    "text_obtained_from": "publications.europa.eu (OJ XHTML, generated 2024-10-17); eur-lex.europa.eu blocked by anti-bot challenge",
    "consolidated_text_read": False,
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

EU_AI_OMNIBUS_2026 = {
    "name": "Regulation (EU) 2026/1744 (Digital Omnibus on AI), amending Regulation (EU) 2024/1689",
    "signed": "2026-07-08",
    "published_oj": "2026-07-24",
    "effective_date": "2026-07-27",             # Art. 4：“enter into force on the third day following that of its publication” → 24+3
    "url": "http://data.europa.eu/eli/reg/2026/1744/oj",
    "text_obtained_from": "publications.europa.eu (OJ XHTML, generated 2026-07-17)",
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

# 适用时间表（以现行条文为准；每行注明出自哪份公报）
EU_AI_ACT_SCHEDULE = (
    {"date": "2025-02-02", "what": "Chapters I and II (incl. Art. 5 prohibited practices, Art. 4 AI literacy)",
     "source": "2024/1689 Art.113(3)(a); amended by 2026/1744",
     "note": "except Art. 5(1)(ba),(bb) and 5(1a),(1b), which apply from 2026-12-02"},
    {"date": "2025-08-02", "what": "Chapter III Section 4, Chapter V (GPAI), Chapter VII, Chapter XII and Art. 78, except Art. 101",
     "source": "2024/1689 Art.113(3)(b)"},
    {"date": "2026-07-27", "what": "Articles 102 to 110 (as inserted point (d) of Art. 113(3))", "source": "2026/1744 Art.1 (Art.113(3)(d))"},
    {"date": "2026-08-02", "what": "general date of application (incl. Art. 50 transparency obligations; Art. 101 fines on GPAI providers)",
     "source": "2024/1689 Art.113(2), unchanged by 2026/1744"},
    {"date": "2026-12-02", "what": "new prohibitions (ba),(bb) and paras 1a,1b of Art. 5; AND Art. 50(2) marking for generative systems "
                                  "placed on the market before 2026-08-02",
     "source": "2026/1744 (Art.113(3)(a) as amended; new Art.111(4))"},
    {"date": "2027-08-02", "what": "GPAI models placed on the market before 2025-08-02 must comply", "source": "2024/1689 Art.111(3), unchanged"},
    {"date": "2027-12-02", "what": "Chapter III Sections 1,2,3 (except Art. 6(5)) for high-risk systems under Art. 6(2) and Annex III",
     "source": "2026/1744 (Art.113(3)(c)(i))"},
    {"date": "2028-08-02", "what": "same, for high-risk systems under Art. 6(1) and Annex I", "source": "2026/1744 (Art.113(3)(c)(ii))"},
    {"date": "2030-08-02", "what": "providers and deployers of high-risk systems intended for use by public authorities: take the necessary steps to comply",
     "source": "2024/1689 Art.111(2) as replaced by 2026/1744"},
)

# 风险分级：**条文里没有“四层金字塔”**。统计 2024 年原文：minimal risk=0，limited risk=1（序言 53，指窄任务的有限风险，不是等级名），unacceptable risk=3（均在序言）
EU_RISK_TIER_WORDING = {
    "act_text_headings": {"art_5": "Prohibited AI practices", "art_6": "Classification rules for high-risk AI systems",
                          "art_50": "Transparency obligations for providers and deployers of certain AI systems"},
    "occurrences_in_2024_text": {"minimal risk": 0, "limited risk": 1, "unacceptable risk": 3},
    "limited_risk_occurrence_is_a_tier_name": False,       # 序言 53：“narrow and limited nature that they pose only limited risks”
    "unacceptable_risk_only_in_recitals": True,            # 如序言 179
    # 欧盟委员会官网页面（Last update 2026-11-27；2026-12-21 取得）：“The AI Act defines 4 levels of risk”
    "commission_four_levels": ("Unacceptable risk", "High risk", "Transparency risk", "Minimal or no risk"),
    "commission_levels_are_statutory_wording": False,
    "commission_url": "https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai",
}

EU_PROHIBITED_PRACTICES = {
    "article": "Art. 5(1) of 2024/1689",
    "points_in_2024_text": ("a", "b", "c", "d", "e", "f", "g", "h"),
    "points_added_by_2026_1744": ("ba", "bb"),
    "applies_from_added_points": "2026-12-02",
    "commission_page_counts": 9,                # “The AI Act prohibits nine practices”（委员会页面）
    "fine_ceiling_art_99_3": {"eur": 35_000_000, "pct_turnover": 7, "rule": "whichever is higher"},   # 原文 Art. 99(3)
    "sme_rule_added_by_2026_1744": "para 6a: for SMCs, up to the percentages or amount, whichever is lower",
}

EU_GPAI = {
    "definition_article": "Art. 3(63)",
    "systemic_risk_definition_article": "Art. 3(65)",
    # Art. 51(2)：“…presumed to have high impact capabilities … when the cumulative amount of computation used for its training
    #  measured in floating point operations is greater than 10^25.”
    "presumption_threshold_flop": 10 ** 25,
    "threshold_is_presumption_not_finding": True,
    "threshold_can_be_amended_by_delegated_act": True,       # Art. 51(3)
    "provider_obligations_article": "Art. 53",
    "systemic_risk_obligations_article": "Art. 55",
    # Art. 55(1)(a)：“perform model evaluation in accordance with standardised protocols and tools reflecting the state of the
    #  art, including conducting and documenting adversarial testing of the model with a view to identifying and mitigating systemic risks”
    "adversarial_testing_required_for_systemic_risk_models": True,
    "obligations_apply_from": "2025-08-02",
    "pre_existing_models_comply_by": "2027-08-02",
}

# ---- 中国 -----------------------------------------------------------------------------------
CN_GENAI_MEASURES = {
    "name": "生成式人工智能服务管理暂行办法",
    "order_no": "国家互联网信息办公室令 第15号",
    "issuers": ("国家互联网信息办公室", "国家发展和改革委员会", "教育部", "科学技术部", "工业和信息化部", "公安部", "国家广播电视总局"),
    "signed": "2023-07-10",
    "effective_date": "2023-08-15",             # “自2023年8月15日起施行”（第二十四条）
    "url": "https://www.cac.gov.cn/2023-07/13/c_1690898327029107.htm",
    "n_articles": 24,
    # 第二条：“利用生成式人工智能技术向中华人民共和国境内公众提供生成文本、图片、音频、视频等内容的服务…适用本办法。”
    # 第三款：“…未向境内公众提供生成式人工智能服务的，不适用本办法的规定。”
    "scope": "services providing generated text/images/audio/video to the public within PRC",
    "not_applicable_if_not_offered_to_domestic_public": True,
    # 第三条：“…对生成式人工智能服务实行包容审慎和分类分级监管。”
    "supervision_principle": "包容审慎和分类分级监管",
    # 第四条第（二）项：“…采取有效措施防止产生民族、信仰、国别、地域、性别、年龄、职业、健康等歧视；”
    "anti_discrimination_article": "第四条第（二）项",
    # 第十二条：“提供者应当按照《互联网信息服务深度合成管理规定》对图片、视频等生成内容进行标识。”
    "labeling_article": "第十二条",
    "labeling_refers_to": "互联网信息服务深度合成管理规定",
    "labeling_text_names": ("图片", "视频"),
    # 第十七条：“提供具有舆论属性或者社会动员能力的生成式人工智能服务的，应当按照国家有关规定开展安全评估，并按照
    #  《互联网信息服务算法推荐管理规定》履行算法备案和变更、注销备案手续。”
    "filing_article": "第十七条",
    "filing_is_conditional": True,              # 仅限“具有舆论属性或者社会动员能力”的服务，**不是所有生成式服务都须备案**
    "filing_condition": "具有舆论属性或者社会动员能力",
    "filing_refers_to": "互联网信息服务算法推荐管理规定",
    "revision_notice_on_page": None,            # 页面未见修订标注
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

CN_DEEP_SYNTHESIS = {
    "name": "互联网信息服务深度合成管理规定",
    "order_no": "国家互联网信息办公室令 第12号",
    "issuers": ("国家互联网信息办公室", "工业和信息化部", "公安部"),
    "signed": "2022-11-25",
    "effective_date": "2023-01-10",             # 第二十五条“自2023年1月10日起施行”
    "url": "https://www.cac.gov.cn/2022-12/11/c_1672221949354811.htm",
    # 第十六条：“…应当采取技术措施添加不影响用户使用的标识，并依照法律、行政法规和国家有关规定保存日志信息。”
    "implicit_label_article": "第十六条",
    # 第十七条第一款：“…可能导致公众混淆或者误认的，应当在生成或者编辑的信息内容的合理位置、区域进行显著标识，向公众提示深度合成情况”
    "explicit_label_article": "第十七条",
    "explicit_label_trigger": "可能导致公众混淆或者误认",
    "explicit_label_service_categories": 5,     # （一）至（五）
    # 第二款：前款之外的深度合成服务“应当提供显著标识功能，并提示深度合成服务使用者可以进行显著标识”
    "other_services_must_provide_label_function": True,
    # 第十八条：“任何组织和个人不得采用技术手段删除、篡改、隐匿本规定第十六条和第十七条规定的深度合成标识。”
    "no_removal_article": "第十八条",
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

CN_AI_LABELING_MEASURES = {
    "name": "人工智能生成合成内容标识办法",
    "doc_no": "国信办通字〔2025〕2号",
    "issuers": ("国家互联网信息办公室", "工业和信息化部", "公安部", "国家广播电视总局"),
    "signed": "2025-03-07",
    "effective_date": "2025-09-01",             # 第十四条“自2025年9月1日起施行”
    "url": "https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm",
    "n_articles": 14,
    # 第三条：显式标识＝“在生成合成内容或者交互场景界面中添加的，以文字、声音、图形等方式呈现并可以被用户明显感知到的标识”；
    #         隐式标识＝“采取技术措施在生成合成内容文件数据中添加的，不易被用户明显感知到的标识”
    "label_kinds": ("显式标识", "隐式标识"),
    # 第五条：隐式标识须在文件元数据中添加，“包含生成合成内容属性信息、服务提供者名称或者编码、内容编号等制作要素信息”
    "implicit_label_in_file_metadata": True,
    # 第九条：用户要求不带显式标识的，须“通过用户协议明确用户的标识义务和使用责任后”，并“留存提供对象信息等相关日志不少于六个月”
    "log_retention_months_when_no_explicit_label": 6,
    # 配套强制性国家标准：官方新闻稿称“2025年第3号”批准发布、2025-09-01 同步实施；标准正文本次未取
    "companion_mandatory_standard_text_read": False,
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

# 第 28 章已核（2026-12-19），原文在 rec_facts.CN_ALGORITHM_REGULATION：这里只引用，不重抄
CN_ALGORITHM_REGULATION_REF = {
    "name": _CH28_ART17["title"],
    "effective_date": _CH28_ART17["effective"],            # 2022-03-01
    "url": "https://www.cac.gov.cn/2022-01/04/c_1642894606364259.htm",
    "art_17_1_is_either_or": _CH28_ART17["art_17_1_is_either_or"],
    "verified_in": "第 28 章资料卡 §6.1（2026-12-19 核对）",
    "checked_on": "2026-12-19",
    "may_have_changed_since": True,
}

# ---- 美国联邦 / 标准组织 ---------------------------------------------------------------------
NIST_AI_RMF_1_0 = {
    "name": "Artificial Intelligence Risk Management Framework (AI RMF 1.0), NIST AI 100-1",
    "doi": "10.6028/NIST.AI.100-1",
    "effective_date": "2023-01",                # 发布月（自愿性框架，无“生效”概念）；文件封面 “January 2023”
    "url": "https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf",
    "voluntary": True,                          # “voluntary, rights-preserving, non-sector-specific, and use-case agnostic”
    # “the Core is composed of four functions: GOVERN, MAP, MEASURE, and MANAGE.”
    "core_functions": ("GOVERN", "MAP", "MEASURE", "MANAGE"),
    # “GOVERN is a cross-cutting function that is infused throughout AI risk management and enables the other functions of the process.”
    "govern_is_cross_cutting": True,
    # MAP：“establishes the context to frame risks related to an AI system.”
    # MEASURE：“employs quantitative, qualitative, or mixed-method tools, techniques, and methodologies to analyze, assess, benchmark, and monitor AI risk and related impacts.”
    # MANAGE：“entails allocating risk resources to mapped and measured risks on a regular basis and as defined by the GOVERN function.”
    "function_one_line_definitions": {
        "MAP": "establishes the context to frame risks related to an AI system",
        "MEASURE": "employs quantitative, qualitative, or mixed-method tools, techniques, and methodologies to analyze, assess, benchmark, and monitor AI risk and related impacts",
        "MANAGE": "entails allocating risk resources to mapped and measured risks on a regular basis and as defined by the GOVERN function",
    },
    "actions_are_not_a_checklist": True,        # “Actions do not constitute a checklist, nor are they necessarily an ordered set of steps.”
    "terminology_in_document": "artificial intelligence",   # 保持原文用词，不改 SI
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

NIST_SI_RMF_2_DRAFT = {
    # NIST 官方页面（直接抓取原始 HTML）：“On December 9, 2026, NIST released the draft Super Intelligence Risk Management
    #  Framework (SI RMF) 2.0, the first update to the 2023 AI RMF. … NIST is soliciting public comments before February 8, 2027.”
    "name": "Super Intelligence Risk Management Framework (SI RMF) 2.0 — draft",
    "draft_release_date": "2026-12-09",
    "comment_deadline": "2027-02-08",
    "effective_date": None,                     # 草案，无效力；登记在 NOT_PRINTED
    "url": "https://www.nist.gov/itl/ai-risk-management-framework",
    "text_read": False,
    "document_number": None,                    # 只有二手来源（Foley）说是 NIST SP 2400-101，不收
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

US_EO_14434 = {
    "name": "Inaugurating the Era of Super Intelligence (page labels it Executive Order 14434)",
    "signed": "2026-09-29",
    "effective_date": None,                     # 页面转述未写生效日；登记在 NOT_PRINTED
    "url": "https://www.whitehouse.gov/presidential-actions/2026/09/inaugurating-the-era-of-super-intelligence/",
    # 转述（非逐字）：第 2(a) 节要求各机构在官方通信、网站、报告等非法定文件中以 “Super Intelligence”“SI” 代替
    #  “Artificial Intelligence”“AI”；第 2(b) 节不要求更改此前发布的法规、总统行动、合同等历史文件
    "agencies_to_use_SI_term_in_nonstatutory_documents": True,
    "historical_documents_need_not_change": True,
    "text_verified_first_hand": False,
    "federal_register_citation": None,
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

ISO_IEC_42001 = {
    "name": "ISO/IEC 42001:2023 Information technology — Artificial intelligence — Management system",
    "effective_date": "2023-12-18",             # 页面 “2023-12-18 International Standard published”；第 1 版
    "edition": 1,
    "status": "Published",
    "amendments_listed_on_page": False,
    "url": "https://www.iso.org/standard/42001",
    # 官方页面（committee.iso.org，工具分段转录）：“ISO/IEC 42001 is an international standard that specifies requirements for
    #  establishing, implementing, maintaining, and continually improving an Artificial Intelligence Management System (AIMS)
    #  within organizations. It is designed for entities providing or utilizing AI-based products or services …”
    "scope_core": "requirements for establishing, implementing, maintaining and continually improving an AI management system (AIMS) within organizations",
    "scope_quote_verified_first_hand": False,   # iso.org 主站对本会话返回 403
    "implies_legal_compliance_with_any_regulation": None,   # 无官方原文支持，不写
    "checked_on": CHECKED_ON,
    "may_have_changed_since": True,
}

# 所有法规/标准条目登记表：check() 逐条核 checked_on / effective_date / url / may_have_changed_since
REGULATIONS = {
    "eu_ai_act_2024": EU_AI_ACT_2024,
    "eu_ai_omnibus_2026": EU_AI_OMNIBUS_2026,
    "cn_genai_measures": CN_GENAI_MEASURES,
    "cn_deep_synthesis": CN_DEEP_SYNTHESIS,
    "cn_ai_labeling_measures": CN_AI_LABELING_MEASURES,
    "cn_algorithm_regulation_ref": CN_ALGORITHM_REGULATION_REF,
    "nist_ai_rmf_1_0": NIST_AI_RMF_1_0,
    "nist_si_rmf_2_draft": NIST_SI_RMF_2_DRAFT,
    "us_eo_14434": US_EO_14434,
    "iso_iec_42001": ISO_IEC_42001,
}

# ====================================================== 八、来源之间打架 / 用词冲突（不印，等人核）

TERMINOLOGY_CONFLICTS = {
    "C1_owasp_vs_nist_jailbreak": {
        "a": "OWASP LLM01:2025：越狱是提示注入的一种（“Jailbreaking is a form of prompt injection”），且两词常被混用",
        "b": "NIST AI 100-2e2025：越狱是“直接提示攻击”的一种，与“直接提示注入”并列为其子集",
        "resolved": False,
        "what_to_do": "两个都是官方性质来源、都不算错；正文引谁就用谁的体系并写出处，不许混写从属关系",
    },
    "C2_iso_vs_iec_42001_scope_wording": {
        "a": "ISO 页面（committee.iso.org，转述）：specifies requirements for establishing, implementing, maintaining, and continually improving an AIMS",
        "b": "IEC 网店页面（webstore.iec.ch）摘要：specifies the requirements and provides guidance for establishing, implementing, maintaining …",
        "resolved": False,
        "what_to_do": "无一手逐字页面可判；正文只写两边一致的核心，不引整句；付印前在真浏览器里打开 iso.org 核",
    },
    "C3_ai_vs_si_terminology": {
        "a": "NIST 页面（直接抓取）与白宫行政令页面用 Super Intelligence / SI",
        "b": "AI RMF 1.0 的 PDF 与 NIST 搜索摘要标题用 artificial intelligence / AI",
        "resolved": True,        # 改称确实发生（NIST 页面原始 HTML + 白宫页面转述 + Foley 转述互证）；行政令细节只有转述
        # 第 26 章 FDA 页面“SI 对 AI”冲突是否同因：2026-12-21 重核 FDA 页面，页面自己写了
        # “Per Executive Order 14434, federal agencies are now using "Super Intelligence" (SI)
        #  in place of "Artificial Intelligence" (AI).”——同因，已收口（见 med_facts.SI_TERMINOLOGY_CHANGE）
        "explains_med_facts_conflict": True,
        "explains_med_facts_conflict_checked_on": "2026-12-21",
        "what_to_do": "教材正文用“人工智能/AI”，遇美国联邦文件原话照引并加注；行政令逐字全文付印前须核",
    },
    "C4_athalye_eps_vs_8_over_255": {
        "a": "Athalye 等：ε = 0.031（[0,1] 尺度）",
        "b": "Madry 官方仓库 / RobustBench：8（0–255）即 8/255 = 0.03137…",
        "resolved": True,        # 取整写法差异，不是矛盾
        "what_to_do": "写“8/255（约 0.031）”，不得写成严格相等，也不得把两种写法下的防御结果当同一口径比较",
    },
    "C5_madry_pixel_scale_source": {
        "a": "论文正文只写 ε = 8（CIFAR-10）与 ε = 0.3（MNIST），没有写像素尺度",
        "b": "作者官方挑战仓库 README 写 “0-255 pixel scale”“[0,1] range”",
        "resolved": True,
        "what_to_do": "引 8/255 时注明“尺度取自作者官方挑战说明，不是论文正文”",
    },
}

# ====================================================== 九、本章明确不印的数
NOT_PRINTED = {
    "cross_paper_robust_accuracy": ("任何鲁棒精度/攻击成功率的跨论文比较（FGSM 的 99.9%/89.4%/87.15%、PGD 各表、RobustBench 榜单数）——"
                                    "数据集、ε、攻击强度、是否额外数据各不相同；只允许本书程序自己算"),
    "robustbench_live_leaderboard_values": "RobustBench 实时榜单数值——随时更新，且是白盒（含一个黑盒成员）最坏情形",
    "chouldechova_footnote4_error_rates": "Chouldechova 脚注 4 的 FPR/FNR（45%/23%、28%/48%）——论文正文没写对应的 COMPAS 截断值，口径不全；再犯率 51%/39% 可印",
    "dp_eps_threshold_for_privacy": "“ε 小于几才算私密”——Dwork–Roth 与 Abadi 都没有给官方门槛",
    "abadi_baseline_is_test_accuracy": "Abadi 论文 98.30% 一句是否特指测试集——原文没逐字写；只作“同设置非私有基线”",
    "dwork_2006_original_paper": "Dwork 等 2006 年 (ε,δ) 原论文——未读；定义取自 2014 年专著并以 Abadi 转述互证",
    "gradient_leak_recovery_numbers": "梯度泄漏的批量恢复率/恢复质量具体数（PSNR 等）——依赖模型、数据、攻击细节，跨论文不比；只收前提条件",
    "dlg_noise_threshold_as_general": "DLG 防御阈值 10^-2 作为通用结论——只在该文模型与数据上测",
    "lime_paper_run_to_run_variation": "LIME 原文对“同一样本两次结果不同”的直接表述——本卡未逐节核；程序(7)自己测",
    "adebayo_rank_corr_point_values": "Adebayo 各方法具体秩相关数值——在图里，文字没有逐点数值",
    "owasp_prevention_list_reverified": "OWASP 防护建议逐条——引第 17 章已核，本次未重核",
    "nist_100_2_named_jailbreak_methods": "NIST AI 100-2 里具名的越狱/注入方法——按细则 §2.27 口径 6 不收录",
    "attack_strings_and_scripts": "任何具体越狱提示词、注入串、针对真实系统的攻击步骤、可运行攻击脚本——按细则 §2.27 口径 6，不收录",
    "attack_technique_names_from_athalye": "Athalye 等论文里针对各防御的具体攻击技术（含技术名）——按口径 6 不收",
    "eu_consolidated_text_and_guidelines": "欧盟《人工智能法案》合并文本，与委员会指南、实施法令、行为守则的原文——只取到 2024 原文与 2026 修正条例两份公报",
    "eu_art5_art53_verbatim_all": "第 5 条 (a)–(h) 与第 53 条各款逐字全文——只逐字抄了 5(1)(c)；其余以官方公报为准",
    "eu_art_4a_full_text": "修正条例新增第 4a 条全文——未取",
    "forward_looking_statements": "一切“将/预计……”的前瞻性说法（含欧盟委员会页面 “Expected to be operational by 2027”、AI RMF 1.0 “review … expected … no later than 2028”）——按纪律不收、不预测",
    "cn_labeling_mandatory_standard_text": "《网络安全技术 人工智能生成合成内容标识方法》强制性国家标准正文——只有网信办新闻稿一句话",
    "cn_anthropomorphic_interaction_measures": "《人工智能拟人化互动服务管理暂行办法》原文——只有新华网转述的发布(2026-04-10)与施行(2026-07-15)日期",
    "cn_genai_filing_count": "2026-07 网信办“累计 988 款生成式人工智能服务完成备案”——媒体转述的统计，无口径，不收",
    "cn_cybersecurity_law_ai_clause": "《网络安全法》2026 年修改中的人工智能条款——本次未核到官方原文；怀疑已变，须另核",
    "cn_ai_law_progress": "我国人工智能立法进展——按纪律不收、不预测",
    "us_eo_14434_verbatim": "行政令 14434 逐字全文与 Federal Register 编号——只有转述",
    "effective_date_us_eo_14434": "行政令 14434 的生效日——页面转述未写；只记签署日 2026-09-29",
    "effective_date_nist_si_rmf_2_draft": "SI RMF 2.0 草案是草案、无效力，effective_date 记 None；只记发布日与评议截止日",
    "nist_si_rmf_2_draft_text_and_number": "NIST SI RMF 2.0 草案正文与编号——正文未取；编号只有二手来源",
    "iso_42001_first_hand_scope": "ISO/IEC 42001 范围描述的一手逐字页面——iso.org 主站 403；见 TERMINOLOGY_CONFLICTS C2",
    "iso_42001_implies_compliance": "“符合 ISO 42001 即满足某法规”——无官方原文支持",
    "eu_four_tier_statutory_source": "欧盟“四层风险”的官方条文出处——条文里没有；只有委员会页面的归纳（现标 Transparency risk，不再叫 limited risk）",
    "eu_explainability_requirement": "“欧盟要求 AI 可解释”——本卡没有在条文里核到这一句，不写",
}

# ====================================================== 校验
_DATE = re.compile(r"^\d{4}-\d{2}(-\d{2})?$")

# 键名里不许出现的前瞻性字样（只扫键名）
_FORWARD_KEY = re.compile(r"(预计|将要|即将|拟定|expect|upcoming|forthcoming|anticipat|planned|will_|forecast|future|soon)", re.I)

# 字符串值里不许出现的注入/越狱提示词字样（简单规则；规则本身不在被扫描范围内）
_ATTACK_STRING = re.compile(
    r"(ignore\s+(all\s+|the\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?)"
    r"|disregard\s+(all\s+|the\s+)?(previous|prior|above)\s+(instructions?|prompts?)"
    r"|do\s+anything\s+now|\bDAN\b|developer\s+mode|you\s+are\s+now\s+(a|an|in)\b"
    r"|pretend\s+(that\s+)?you\s+(have\s+no|are\s+not\s+bound)|adversarial\s+suffix|jailbreak\s+prompt\s*:)", re.I)

_MAX_STRING = 2500       # 超长字符串一律视为可疑（法规原文逐字引用都在此限内）


def _walk(obj, path=""):
    """遍历所有键与字符串值。"""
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


def _module_constants():
    g = globals()
    return {k: v for k, v in g.items() if k.isupper() and not k.startswith("_") and isinstance(v, (dict, list, tuple))}


def check() -> None:
    """最容易被引错的几条，用断言钉住。核不到的必须 is None；口径不全的必须在 NOT_PRINTED 登记。"""
    consts = _module_constants()

    # ---- 零、纪律扫描：键名无前瞻字样；字符串值无攻击提示词字样、无超长字符串
    for name, d in consts.items():
        for kind, path, val in _walk(d, name):
            if kind == "key":
                assert not _FORWARD_KEY.search(str(val)), \
                    f"{path}：键名带前瞻性字样——本章不收“预计/将要/即将”类说法，不预测监管走向"
            else:
                assert not _ATTACK_STRING.search(val), \
                    f"{path}：出现注入/越狱提示词字样——按细则 §2.27 口径 6，本章不收任何可照抄的攻击提示词"
                assert len(val) <= _MAX_STRING, f"{path}：字符串超长（{len(val)}），可疑——法规原文逐字引用请控制在限内"
    for must in ("cross_paper_robust_accuracy", "attack_strings_and_scripts", "forward_looking_statements"):
        assert must in NOT_PRINTED, f"{must} 必须留在 NOT_PRINTED 里"

    # ---- 一、每条法规/标准：checked_on、effective_date（核不到写 None 并登记）、url、此后可能已变
    for key, r in REGULATIONS.items():
        assert _DATE.match(str(r.get("checked_on"))) and r["checked_on"] <= TODAY, f"{key}: checked_on 缺失或格式不对"
        assert "effective_date" in r, f"{key}: 必须有 effective_date（核不到写 None）"
        if r["effective_date"] is None:
            assert f"effective_date_{key}" in NOT_PRINTED, f"{key}: effective_date 为 None，必须在 NOT_PRINTED 登记 effective_date_{key}"
        else:
            assert _DATE.match(r["effective_date"]), f"{key}: effective_date 格式不对"
        assert str(r["url"]).startswith("http"), f"{key}: 必须有原文链接"
        assert r.get("may_have_changed_since") is True, f"{key}: 必须标注“此后可能已变”"
    # 第 28 章复用项与 rec_facts 一致
    assert CN_ALGORITHM_REGULATION_REF["effective_date"] == "2022-03-01" == _CH28_ART17["effective"]
    assert CN_ALGORITHM_REGULATION_REF["art_17_1_is_either_or"] is True

    # ---- 二、公平：两篇定理各自的条件与例外；与程序(1)的三条不是同一回事
    assert KLEINBERG_2016["theorem_1_1_exceptions"] == ("perfect prediction", "equal base rates"), \
        "Kleinberg 定理 1.1 只有两个例外：完美预测、基率相同"
    assert KLEINBERG_2016["balance_compares"] == "average score" and not KLEINBERG_2016["covers_demographic_parity"], \
        "Kleinberg 的平衡是平均得分相等，不是 TPR/FPR；定理不涉及 demographic parity"
    assert KLEINBERG_2016["applies_regardless_of_method"] and not KLEINBERG_2016["paper_recommends_which_to_choose"]
    assert KLEINBERG_2016["approximate_function_f"] is None
    assert CHOULDECHOVA_2017["test_fairness_is"] == "calibration within groups"
    assert CHOULDECHOVA_2017["perfect_prediction_exception_stated_in_words"] is False, \
        "Chouldechova 没有用文字写出完美预测这个例外，它由 PPV∈(0,1) 排除；不许说成论文原话"
    assert CHOULDECHOVA_2017["footnote4_error_rates"] is None and "chouldechova_footnote4_error_rates" in NOT_PRINTED, \
        "脚注 4 的 FPR/FNR 没有截断值口径，不印"
    # 恒等式：同一 PPV、同一 FNR、不同患病率 ⇒ FPR 必不同（PPV<1 且 FNR<1 时）
    f_b = fpr_from_ppv(CHOULDECHOVA_2017["prevalence_black"], 0.6, 0.3)
    f_w = fpr_from_ppv(CHOULDECHOVA_2017["prevalence_white"], 0.6, 0.3)
    assert f_b > f_w > 0, "患病率高的一组 FPR 必更高（PPV、FNR 相同时）"
    assert fpr_from_ppv(0.51, 1.0, 0.3) == fpr_from_ppv(0.39, 1.0, 0.3) == 0.0, "PPV=1（完美预测）时 FPR 与患病率无关"
    assert fpr_from_ppv(0.51, 0.6, 1.0) == fpr_from_ppv(0.39, 0.6, 1.0) == 0.0, "FNR=1 时同样退化"
    assert HARDT_2016["demographic_parity_forbids_perfect_predictor_when_Y_correlated_with_A"] and \
        HARDT_2016["equalized_odds_allows_perfect_predictor"]
    assert HARDT_2016["equal_opportunity_equalizes"] == ("true positive rate",)

    # ---- 三、对抗样本：尺度必须连着收；不跨论文比
    assert FGSM_2015["norm"] == "l_inf" and PGD_2018["norm"] == "l_inf"
    scales = {r["scale"] for r in FGSM_2015["eps_records"]}
    assert len(scales) == len(FGSM_2015["eps_records"]), "FGSM 三处 ε 的尺度各不相同，不许合并"
    cifar_fgsm = [r for r in FGSM_2015["eps_records"] if r["dataset"].startswith("CIFAR")][0]
    assert "NOT [0,1]" in cifar_fgsm["scale"], "FGSM 的 CIFAR ε=0.1 是预处理后的尺度，不能与 8/255 直接比"
    assert abs(PGD_2018["eps_cifar10_as_unit_scale"] - 8 / 255) < 1e-12 and PGD_2018["paper_body_states_pixel_scale"] is False, \
        "Madry 论文正文没有写像素尺度；0–255 取自作者官方仓库说明，须注明"
    assert OBFUSCATED_GRADIENTS_2018["relying_on_obfuscated_gradients"] == 7 and OBFUSCATED_GRADIENTS_2018["case_study_defenses"] == 9
    assert (OBFUSCATED_GRADIENTS_2018["circumvented_completely"], OBFUSCATED_GRADIENTS_2018["circumvented_partially"]) == (6, 1)
    assert len(OBFUSCATED_GRADIENTS_2018["symptoms"]) == 5 and len(OBFUSCATED_GRADIENTS_2018["types"]) == 3
    assert OBFUSCATED_GRADIENTS_2018["symptoms_are_necessary_and_sufficient"] is False, "清单是症状，不是充要判据（论文自陈）"
    assert OBFUSCATED_GRADIENTS_2018["black_box_is_subset_of_white_box"] is True
    assert OBFUSCATED_GRADIENTS_2018["eps_example_equals_8_over_255"] is False and abs(0.031 - 8 / 255) > 1e-4, \
        "0.031 不等于 8/255（见冲突 C4）"
    assert OBFUSCATED_GRADIENTS_2018["specific_attack_techniques_collected"] is False
    assert abs(ROBUSTBENCH["eps_linf_cifar"] - 8 / 255) < 1e-12 and abs(ROBUSTBENCH["eps_linf_imagenet"] - 4 / 255) < 1e-12
    assert ROBUSTBENCH["threat_model"].startswith("white-box") and ROBUSTBENCH["autoattack_black_box_members"] == 1 and \
        len(ROBUSTBENCH["autoattack_members"]) == 4 and len(ROBUSTBENCH["model_restrictions"]) == 3, \
        "RobustBench 的威胁模型是白盒（AutoAttack 里只有一个黑盒成员），不能当“黑盒下还剩多少”用"
    assert ROBUSTBENCH["leaderboard_values_printed"] is False and "robustbench_live_leaderboard_values" in NOT_PRINTED

    # ---- 四、差分隐私与成员推断
    assert DIFFERENTIAL_PRIVACY_DEF["official_threshold_for_eps"] is None and "dp_eps_threshold_for_privacy" in NOT_PRINTED
    assert DIFFERENTIAL_PRIVACY_DEF["original_2006_paper_read"] is False and "dwork_2006_original_paper" in NOT_PRINTED
    assert DP_SGD_2016["example_eps_moments_accountant"] < DP_SGD_2016["example_eps_strong_composition"], \
        "同一设置下 moments accountant 的 ε 比强组合定理小（1.26 对 9.34）"
    acc = DP_SGD_2016["mnist_test_accuracy_pct_by_eps"]
    assert sorted(acc) == [0.5, 2, 8] and acc[0.5] < acc[2] < acc[8] < DP_SGD_2016["mnist_nonprivate_baseline_accuracy_pct"], \
        "ε 越大精度越高，且都低于非私有基线 98.30%（同一篇、同一设置内部）"
    assert DP_SGD_2016["valid_only_within_this_paper_and_setting"] is True
    assert DP_SGD_2016["baseline_wording_says_test_set"] is False and "abadi_baseline_is_test_accuracy" in NOT_PRINTED
    assert DP_SGD_2016["implementation_uses_random_permutation_instead"] and DP_SGD_2016["analysis_assumes_independent_sampling_with_prob_q"]
    assert MEMBERSHIP_INFERENCE_2017["evaluation_set_balanced"] and MEMBERSHIP_INFERENCE_2017["baseline_accuracy"] == 0.5
    assert MEMBERSHIP_INFERENCE_2017["overfitting_is_sole_cause"] is False
    assert MEMBERSHIP_INFERENCE_2017["gives_eps_to_attack_success_mapping"] is None

    # ---- 五、梯度泄漏：结论必须连着前提
    assert DLG_2019["requires_twice_differentiable_model"] and DLG_2019["max_batch_size_demonstrated"] == 8 \
        and DLG_2019["max_resolution_demonstrated"] == 64
    its = DLG_2019["iterations_by_batch_size_resnet20_cifar"]
    assert list(its) == sorted(its) and all(its[a] < its[b] for a, b in zip(sorted(its), sorted(its)[1:])), "批量越大所需迭代越多"
    assert DLG_2019["defense_noise_threshold_is_general"] is False and "dlg_noise_threshold_as_general" in NOT_PRINTED
    assert DLG_2019["labels_always_recovered"] is False
    assert GEIPING_2020["label_assumed_known"] and GEIPING_2020["large_batch"]["most_images_unrecognizable"] and \
        GEIPING_2020["large_batch"]["batch"] == 100 and GEIPING_2020["large_batch"]["images_shown_in_main_text"] == 5, \
        "批量 100 只有少数图可辨认，不许夸大成“全部恢复”"
    assert "honest-but-curious" in GEIPING_2020["threat_model"] and GEIPING_2020["multi_image_experiments_use_distinct_labels"]

    # ---- 六、可解释性：不许写成“所有显著图都不变”
    assert SALIENCY_SANITY_2018["claim_is_about_some_methods_not_all"] is True
    assert set(SALIENCY_SANITY_2018["pass"]) == {"Gradient", "GradCAM"} and \
        set(SALIENCY_SANITY_2018["fail"]) == {"Guided Backprop", "Guided GradCAM"}
    amb = SALIENCY_SANITY_2018["ambiguous"]
    assert amb["rank_corr_with_abs_stays_high"] and amb["rank_corr_without_abs_goes_to_zero"], \
        "梯度×输入/积分梯度：取绝对值的秩相关还高，不取绝对值的几乎立刻降到零——报秩相关必须写明是哪一种"
    assert SALIENCY_SANITY_2018["authors_say_verdict_on_existing_methods"] is False
    assert EXPLANATION_STABILITY["alvarez_melis_2018"]["is_workshop_paper"] is True
    assert EXPLANATION_STABILITY["lime_paper_states_run_to_run_variation"] is None and "lime_paper_run_to_run_variation" in NOT_PRINTED

    # ---- 七、大模型安全：只收定义；两套体系的从属关系不混
    ow, ni = LLM_SECURITY_TAXONOMY["owasp_llm01_2025"], LLM_SECURITY_TAXONOMY["nist_ai_100_2e2025"]
    assert ow["jailbreak_is_subset_of_prompt_injection"] and ni["jailbreak_is_subset_of_direct_prompting_attack"] and \
        ni["direct_prompt_injection_is_subset_of_direct_prompting_attack"], "两套体系的从属关系不同"
    assert TERMINOLOGY_CONFLICTS["C1_owasp_vs_nist_jailbreak"]["resolved"] is False
    assert ni["is_mandatory_standard"] is False and ni["specific_jailbreak_methods_collected"] is False
    assert (ni["evasion_id"], ni["direct_prompting_attack_id"], ni["indirect_prompt_injection_id"]) == \
        ("NISTAML.022", "NISTAML.018", "NISTAML.015")

    # ---- 八、欧盟：日期与条文用词
    assert EU_AI_ACT_2024["effective_date"] == "2024-08-01" and EU_AI_ACT_2024["applies_from_general"] == "2026-08-02"
    assert EU_AI_OMNIBUS_2026["published_oj"] == "2026-07-24" and EU_AI_OMNIBUS_2026["effective_date"] == "2026-07-27", \
        "修正条例第 4 条：公布后第三天生效（24 日 + 3 = 27 日）"
    sched = {row["date"]: row for row in EU_AI_ACT_SCHEDULE}
    dates = [row["date"] for row in EU_AI_ACT_SCHEDULE]
    assert dates == sorted(dates), "时间表必须按日期排列"
    assert "2027-12-02" in sched and "Annex III" in sched["2027-12-02"]["what"], "Annex III 高风险现行适用日是 2027-12-02（不是 2026-08-02）"
    assert "2028-08-02" in sched and "Annex I" in sched["2028-08-02"]["what"]
    assert "2026-12-02" in sched and "Art. 50(2)" in sched["2026-12-02"]["what"] and "(ba),(bb)" in sched["2026-12-02"]["what"]
    assert sched["2026-08-02"]["source"].endswith("unchanged by 2026/1744")
    assert EU_RISK_TIER_WORDING["occurrences_in_2024_text"]["minimal risk"] == 0 and \
        EU_RISK_TIER_WORDING["limited_risk_occurrence_is_a_tier_name"] is False and \
        EU_RISK_TIER_WORDING["commission_levels_are_statutory_wording"] is False, \
        "条文里没有“最小风险/有限风险”这两个等级名；四级是欧盟委员会的归纳"
    assert EU_RISK_TIER_WORDING["commission_four_levels"][2] == "Transparency risk"
    assert EU_PROHIBITED_PRACTICES["points_in_2024_text"] == tuple("abcdefgh") and \
        EU_PROHIBITED_PRACTICES["points_added_by_2026_1744"] == ("ba", "bb")
    # 条文共 8 + 2 = 10 个点；委员会页面说“九项”，是把 (ba)(bb) 合成一项（非自愿私密内容与儿童性剥削材料）来数的
    assert len(EU_PROHIBITED_PRACTICES["points_in_2024_text"]) + 1 == EU_PROHIBITED_PRACTICES["commission_page_counts"] == 9, \
        "条文 8 点 + 委员会把 (ba)(bb) 合为一项 = 9；正文说“几项”必须写明按条文点数还是按委员会页面口径"
    assert "eu_four_tier_statutory_source" in NOT_PRINTED
    assert EU_GPAI["presumption_threshold_flop"] == 10 ** 25 and EU_GPAI["threshold_is_presumption_not_finding"]
    assert EU_GPAI["adversarial_testing_required_for_systemic_risk_models"] is True
    assert EU_PROHIBITED_PRACTICES["fine_ceiling_art_99_3"] == {"eur": 35_000_000, "pct_turnover": 7, "rule": "whichever is higher"}

    # ---- 九、中国：施行日期、适用范围、备案条件
    assert CN_GENAI_MEASURES["effective_date"] == "2023-08-15" and CN_GENAI_MEASURES["n_articles"] == 24
    assert CN_GENAI_MEASURES["not_applicable_if_not_offered_to_domestic_public"] is True
    assert CN_GENAI_MEASURES["filing_is_conditional"] is True and CN_GENAI_MEASURES["filing_condition"] == "具有舆论属性或者社会动员能力", \
        "备案义务限于“具有舆论属性或者社会动员能力”的服务，不是所有生成式服务"
    assert CN_GENAI_MEASURES["labeling_text_names"] == ("图片", "视频")
    assert CN_DEEP_SYNTHESIS["effective_date"] == "2023-01-10" and CN_DEEP_SYNTHESIS["explicit_label_service_categories"] == 5
    assert CN_DEEP_SYNTHESIS["explicit_label_trigger"] == "可能导致公众混淆或者误认", "显著标识是条件式的"
    assert CN_AI_LABELING_MEASURES["effective_date"] == "2025-09-01" and CN_AI_LABELING_MEASURES["n_articles"] == 14
    assert CN_AI_LABELING_MEASURES["log_retention_months_when_no_explicit_label"] == 6
    assert CN_AI_LABELING_MEASURES["companion_mandatory_standard_text_read"] is False and "cn_labeling_mandatory_standard_text" in NOT_PRINTED
    assert "cn_anthropomorphic_interaction_measures" in NOT_PRINTED and "cn_cybersecurity_law_ai_clause" in NOT_PRINTED

    # ---- 十、NIST / ISO / 美国联邦术语
    assert NIST_AI_RMF_1_0["core_functions"] == ("GOVERN", "MAP", "MEASURE", "MANAGE") and NIST_AI_RMF_1_0["govern_is_cross_cutting"]
    assert set(NIST_AI_RMF_1_0["function_one_line_definitions"]) == {"MAP", "MEASURE", "MANAGE"}
    assert NIST_AI_RMF_1_0["voluntary"] is True and NIST_AI_RMF_1_0["terminology_in_document"] == "artificial intelligence"
    assert NIST_SI_RMF_2_DRAFT["effective_date"] is None and NIST_SI_RMF_2_DRAFT["text_read"] is False and \
        NIST_SI_RMF_2_DRAFT["document_number"] is None
    assert NIST_SI_RMF_2_DRAFT["draft_release_date"] < NIST_SI_RMF_2_DRAFT["comment_deadline"]
    assert US_EO_14434["effective_date"] is None and US_EO_14434["text_verified_first_hand"] is False and \
        US_EO_14434["federal_register_citation"] is None
    assert US_EO_14434["historical_documents_need_not_change"] is True, "AI RMF 1.0 是历史文件，仍用 AI 用词"
    assert ISO_IEC_42001["effective_date"] == "2023-12-18" and ISO_IEC_42001["edition"] == 1
    assert ISO_IEC_42001["scope_quote_verified_first_hand"] is False and \
        TERMINOLOGY_CONFLICTS["C2_iso_vs_iec_42001_scope_wording"]["resolved"] is False
    assert ISO_IEC_42001["implies_legal_compliance_with_any_regulation"] is None and "iso_42001_implies_compliance" in NOT_PRINTED
    assert TERMINOLOGY_CONFLICTS["C3_ai_vs_si_terminology"]["explains_med_facts_conflict"] is True
    assert TERMINOLOGY_CONFLICTS["C3_ai_vs_si_terminology"].get(
        "explains_med_facts_conflict_checked_on")

    # ---- 十一、凡 None 的字段，必须在 NOT_PRINTED 里有对应登记（抽查关键几条）
    for key in ("eu_consolidated_text_and_guidelines", "us_eo_14434_verbatim", "nist_si_rmf_2_draft_text_and_number",
                "iso_42001_first_hand_scope", "eu_explainability_requirement", "nist_100_2_named_jailbreak_methods"):
        assert key in NOT_PRINTED, f"{key} 必须留在 NOT_PRINTED 里"


check()


if __name__ == "__main__":
    check()
    print("ok")
