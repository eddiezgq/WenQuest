"""第 31 章（人工智能的安全、伦理与治理）正文里要印的公开数字与官方口径，一处定义、处处引用。

数据全部来自 `conventions/gov_facts.py`（只收论文正文、官方法规/标准文本、监管机构官方文件的原始值）。
这个程序几乎不做计算，只把数交给正文——正文里没有一个手打的数。

【正文哪些话要用这里的数】
  31.1 公平性判据与不可能定理
    * Hardt 等的 demographic parity / equalized odds / equal opportunity 定义（`hardt_*`）；
    * Kleinberg 等定理的三个条件与两个例外（`kleinberg_*`）；Chouldechova 的恒等式与 COMPAS 两组再犯率（`chould_*`）。
  31.2—31.3 对抗样本与鲁棒性
    * FGSM、PGD 的 ε 与像素尺度（`fgsm_*`、`pgd_*`）——**尺度不同的 ε 不能直接比**，故每个 ε 都带 `_scale`；
    * Athalye 等的 9 个防御案例（`athalye_*`）；RobustBench 的威胁模型与 ε（`rb_*`）。
  31.4 隐私：差分隐私的定义（`dp_*`）、DP-SGD 的示例设置（`dpsgd_*`）、成员推断、梯度泄漏（`mi_*`、`dlg_*`、`geiping_*`）。
  31.5 可解释性的可靠性：Adebayo 的“理智检验”（`adebayo_*`）、解释稳定性（`stab_*`）。
  31.6 大模型安全分类：OWASP LLM01 与 NIST AI 100-2（`owasp_*`、`nist100_*`）——只收分类与定义，不收任何攻击提示词或脚本。
  31.9 治理与法规（每条都带 `checked_on`，正文一律写“截至 2026-12 核对，此后可能已变”，**不预测监管走向**）
    * 欧盟《人工智能法案》2024/1689 与 2026/1744 修正条例：日期、适用时间表、禁止做法、罚款上限、通用模型 10^25 FLOP 门槛（`eu_*`）；
    * 中国：《生成式人工智能服务管理暂行办法》、《深度合成管理规定》、《人工智能生成合成内容标识办法》、《算法推荐管理规定》（`cn_*`）；
    * 美国：行政令 14434 与 NIST（AI RMF 1.0、SI RMF 2.0 草案）（`us_eo_*`、`nist_rmf_*`、`nist_si_*`）；ISO/IEC 42001（`iso42001_*`）。

【算出来的只有五类，都标 `_calc`，能自查的写了 assert】
  1. 8/255 与 4/255 折成小数（对照 ε = 0.031、0.0314…，C4 已核：写“8/255（约 0.031）”，不写严格相等）；
  2. Chouldechova 两组再犯率的几率（p ÷ (1−p)）及其比，只用论文自己给的 0.51 与 0.39；
  3. DP-SGD 示例里“强组合”与“矩会计”两种算法给出的 ε 之比（同一论文、同一设置内）；
  4. DLG 迭代次数 batch=8 对 batch=1 的倍数（同一论文、同一网络内）；
  5. 10^25 FLOP 的指数（从模块里的整数反算）。
  日期一律原样交给正文，**不算“距今多少天”**（会随时间变）。

【核不到、所以正文不印的数】在 `gov_facts.NOT_PRINTED` 里，本程序运行时按名字逐条列出（含行政令 14434 逐字全文与联邦公报编号、
  SI RMF 2.0 草案正文与编号、各论文的鲁棒精度比较、任何攻击串与脚本）；模块里值为 None 的字段，本程序运行时另行列出。
【两个来源打架的】`TERMINOLOGY_CONFLICTS` 里 `resolved: False` 的条目：C1（OWASP 与 NIST 的越狱从属关系）、
  C2（ISO 与 IEC 对 42001 范围的措辞）。**冲突的那个值本程序一个都不导出**（两边各自的“从属关系”布尔不导出），只导出 `conflict_*`
  布尔；C2 只导出两边一致的核心 `iso42001_scope_core`。C3（AI/SI 改称）、C4（ε 取整写法）、C5（Madry 像素尺度来源）已核清，
  `conflict_resolved_*` 导出它们已解决这一事实及写法。
"""
import math

from gov_facts import (CHECKED_ON, CHOULDECHOVA_2017, CN_AI_LABELING_MEASURES, CN_ALGORITHM_REGULATION_REF,
                       CN_DEEP_SYNTHESIS, CN_GENAI_MEASURES, DIFFERENTIAL_PRIVACY_DEF, DLG_2019, DP_SGD_2016,
                       EU_AI_ACT_2024, EU_AI_ACT_SCHEDULE, EU_AI_OMNIBUS_2026, EU_GPAI, EU_PROHIBITED_PRACTICES,
                       EU_RISK_TIER_WORDING, EXPLANATION_STABILITY, FGSM_2015, GEIPING_2020, HARDT_2016,
                       ISO_IEC_42001, KLEINBERG_2016, LLM_SECURITY_TAXONOMY, MEMBERSHIP_INFERENCE_2017,
                       NIST_AI_RMF_1_0, NIST_SI_RMF_2_DRAFT, NOT_PRINTED, OBFUSCATED_GRADIENTS_2018, PGD_2018,
                       ROBUSTBENCH, SALIENCY_SANITY_2018, TERMINOLOGY_CONFLICTS, US_EO_14434, check)
from rec_facts import CN_ALGORITHM_REGULATION as CH28_ART17          # 第 28 章已核（2026-12-19）
from bookout import out

check()          # 口径断言：错一处就不让构建过去

_none_fields = []          # 模块里值为 None（核不到）的字段：不导出，运行时列出


def take_all(prefix, src, skip=()):
    """把 src 里所有非 None 的标量/元组字段导出为 `前缀_键`；None 记入 _none_fields，不导出；嵌套 dict 与 skip 里的键不碰。"""
    r = {}
    for k, x in src.items():
        if k in skip or isinstance(x, dict):
            continue
        if x is None:
            _none_fields.append(f"{prefix}_{k}")
            continue
        r[f"{prefix}_{k}"] = list(x) if isinstance(x, tuple) else x
    return r


v = {"checked_on": CHECKED_ON}

# ============ 一、公平性判据与不可能定理（31.1）
v.update(take_all("hardt", HARDT_2016))
v.update(take_all("kleinberg", KLEINBERG_2016))
v.update(take_all("chould", CHOULDECHOVA_2017))
# 折算：两组再犯率的几率 = p ÷ (1 − p)，及其比（只用论文自己给的 0.51 与 0.39；恒等式里的 p/(1−p) 因子正是这个）
v["chould_odds_black_calc"] = CHOULDECHOVA_2017["prevalence_black"] / (1 - CHOULDECHOVA_2017["prevalence_black"])
v["chould_odds_white_calc"] = CHOULDECHOVA_2017["prevalence_white"] / (1 - CHOULDECHOVA_2017["prevalence_white"])
v["chould_odds_ratio_calc"] = v["chould_odds_black_calc"] / v["chould_odds_white_calc"]
assert v["chould_odds_ratio_calc"] > 1 and CHOULDECHOVA_2017["prevalence_black"] != CHOULDECHOVA_2017["prevalence_white"]
assert KLEINBERG_2016["covers_demographic_parity"] is False, "Kleinberg 与 Chouldechova 的定理都不涉及 demographic parity"

# ============ 二、对抗样本（31.2—31.3）：每个 ε 都带尺度
v.update(take_all("fgsm", FGSM_2015, skip=("eps_records",)))
for rec in FGSM_2015["eps_records"]:
    key = {"ImageNet (GoogLeNet)": "imagenet", "MNIST": "mnist", "CIFAR-10 (preprocessed)": "cifar10"}[rec["dataset"]]
    v[f"fgsm_eps_{key}"], v[f"fgsm_eps_{key}_scale"], v[f"fgsm_eps_{key}_dataset"] = rec["eps"], rec["scale"], rec["dataset"]
v.update(take_all("pgd", PGD_2018, skip=("eps_records",)))
for rec in PGD_2018["eps_records"]:
    key = rec["dataset"].lower().replace("-", "")
    v[f"pgd_eps_{key}"], v[f"pgd_eps_{key}_scale"] = rec["eps"], rec["scale"]
    v[f"pgd_step_size_{key}"] = rec["step_size"]
    for k2 in ("steps_train_eval", "steps_hardest", "steps_train"):
        if k2 in rec:
            v[f"pgd_{k2}_{key}"] = rec[k2]
# 自查：CIFAR-10 的 ε = 8/255 折成小数（C4、C5 已核：写“8/255（约 0.031）”，尺度取自作者官方挑战说明）
v["eps_8_over_255_calc"] = 8 / 255
v["eps_4_over_255_calc"] = 4 / 255
assert abs(v["eps_8_over_255_calc"] - PGD_2018["eps_cifar10_as_unit_scale"]) < 1e-12
assert abs(v["eps_8_over_255_calc"] - ROBUSTBENCH["eps_linf_cifar"]) < 1e-12
assert abs(v["eps_4_over_255_calc"] - ROBUSTBENCH["eps_linf_imagenet"]) < 1e-12
assert round(v["eps_8_over_255_calc"], 3) == OBFUSCATED_GRADIENTS_2018["eps_example"] == 0.031
assert OBFUSCATED_GRADIENTS_2018["eps_example_equals_8_over_255"] is False, "0.031 与 8/255 不是严格相等"
v.update(take_all("athalye", OBFUSCATED_GRADIENTS_2018))
v.update(take_all("rb", ROBUSTBENCH))

# ============ 三、隐私（31.4）
v.update(take_all("dp", DIFFERENTIAL_PRIVACY_DEF))
v.update(take_all("dpsgd", DP_SGD_2016, skip=("mnist_test_accuracy_pct_by_eps",)))
for e, acc in DP_SGD_2016["mnist_test_accuracy_pct_by_eps"].items():      # 同一论文、同一设置内
    v[f"dpsgd_mnist_acc_pct_eps_{str(e).replace('.', 'p')}"] = acc
v["dpsgd_eps_ratio_calc"] = DP_SGD_2016["example_eps_strong_composition"] / DP_SGD_2016["example_eps_moments_accountant"]
assert 7 < v["dpsgd_eps_ratio_calc"] < 7.5, "9.34 ÷ 1.26 ≈ 7.4"
v.update(take_all("mi", MEMBERSHIP_INFERENCE_2017))
v.update(take_all("dlg", DLG_2019, skip=("iterations_by_batch_size_resnet20_cifar",)))
for b, n in DLG_2019["iterations_by_batch_size_resnet20_cifar"].items():
    v[f"dlg_iterations_batch_{b}"] = n
v["dlg_iterations_ratio_8_vs_1_calc"] = DLG_2019["iterations_by_batch_size_resnet20_cifar"][8] / DLG_2019["iterations_by_batch_size_resnet20_cifar"][1]
assert 10 < v["dlg_iterations_ratio_8_vs_1_calc"] < 10.1
assert DLG_2019["defense_noise_threshold_is_general"] is False
v.update(take_all("geiping", GEIPING_2020, skip=("large_batch",)))
for k, x in GEIPING_2020["large_batch"].items():
    v[f"geiping_large_batch_{k}"] = x

# ============ 四、可解释性的可靠性（31.5）
v.update(take_all("adebayo", SALIENCY_SANITY_2018, skip=("ambiguous",)))
for k, x in SALIENCY_SANITY_2018["ambiguous"].items():
    v[f"adebayo_ambiguous_{k}"] = list(x) if isinstance(x, tuple) else x
for who, d in EXPLANATION_STABILITY.items():
    if isinstance(d, dict):
        v.update(take_all(f"stab_{who}", d))
    elif d is None:
        _none_fields.append(f"stab_{who}")

# ============ 五、大模型安全分类（31.6）：只收分类与定义。越狱与提示注入的从属关系，OWASP 与 NIST 说法不同（C1，未解决）→ 不导出
OW, NI = LLM_SECURITY_TAXONOMY["owasp_llm01_2025"], LLM_SECURITY_TAXONOMY["nist_ai_100_2e2025"]
v.update(take_all("owasp", OW, skip=("jailbreak_is_subset_of_prompt_injection", "terms_often_used_interchangeably")))
v.update(take_all("nist100", NI, skip=("jailbreak_is_subset_of_direct_prompting_attack",
                                       "direct_prompt_injection_is_subset_of_direct_prompting_attack")))
assert TERMINOLOGY_CONFLICTS["C1_owasp_vs_nist_jailbreak"]["resolved"] is False
v["conflict_jailbreak_taxonomy"] = True

# ============ 六、治理与法规（31.9）
v.update(take_all("eu_act", EU_AI_ACT_2024))
v.update(take_all("eu_omnibus", EU_AI_OMNIBUS_2026))
# 适用时间表：整张表交给正文（列表），再按日期取出常用的几行
v["eu_schedule"] = [dict(r) for r in EU_AI_ACT_SCHEDULE]
v["eu_schedule_n_rows"] = len(EU_AI_ACT_SCHEDULE)
SCHED = {r["date"]: r for r in EU_AI_ACT_SCHEDULE}
for name, d in (("prohibitions_ch1_2", "2025-02-02"), ("gpai", "2025-08-02"), ("omnibus_arts_102_110", "2026-07-27"),
                ("general", "2026-08-02"), ("new_prohibitions_and_art50_2", "2026-12-02"), ("gpai_legacy_deadline", "2027-08-02"),
                ("high_risk_annex_iii", "2027-12-02"), ("high_risk_annex_i", "2028-08-02"), ("public_authority_hr", "2030-08-02")):
    v[f"eu_sched_{name}_date"], v[f"eu_sched_{name}_what"], v[f"eu_sched_{name}_source"] = d, SCHED[d]["what"], SCHED[d]["source"]
    if "note" in SCHED[d]:
        v[f"eu_sched_{name}_note"] = SCHED[d]["note"]
assert SCHED["2026-08-02"]["date"] == EU_AI_ACT_2024["applies_from_general"]
assert SCHED["2025-08-02"]["date"] == EU_GPAI["obligations_apply_from"] and SCHED["2027-08-02"]["date"] == EU_GPAI["pre_existing_models_comply_by"]
assert SCHED["2026-12-02"]["date"] == EU_PROHIBITED_PRACTICES["applies_from_added_points"]
assert list(SCHED) == sorted(SCHED), "时间表按日期排好序"

v.update(take_all("eu_tier", EU_RISK_TIER_WORDING, skip=("act_text_headings", "occurrences_in_2024_text")))
for k, x in EU_RISK_TIER_WORDING["act_text_headings"].items():
    v[f"eu_tier_heading_{k}"] = x
for k, x in EU_RISK_TIER_WORDING["occurrences_in_2024_text"].items():
    v[f"eu_tier_occurrences_{k.replace(' ', '_')}"] = x

PP = EU_PROHIBITED_PRACTICES
v.update(take_all("eu_prohibited", PP, skip=("fine_ceiling_art_99_3",)))
v["eu_prohibited_n_points_2024_text"] = len(PP["points_in_2024_text"])              # 2024 年原文第 5(1) 条 (a)–(h)
v["eu_prohibited_n_points_added"] = len(PP["points_added_by_2026_1744"])           # 2026/1744 增加 (ba)(bb)
v["eu_fine_art99_3_eur"], v["eu_fine_art99_3_pct_turnover"], v["eu_fine_art99_3_rule"] = (
    PP["fine_ceiling_art_99_3"]["eur"], PP["fine_ceiling_art_99_3"]["pct_turnover"], PP["fine_ceiling_art_99_3"]["rule"])
# 注意：委员会页面说“九种”，与条文点数（8 + 2）是两个口径，正文要写明各自出处，不要混写

v.update(take_all("eu_gpai", EU_GPAI, skip=("presumption_threshold_flop",)))
v["eu_gpai_threshold_flop"] = EU_GPAI["presumption_threshold_flop"]
v["eu_gpai_threshold_flop_exp_calc"] = round(math.log10(EU_GPAI["presumption_threshold_flop"]))     # 10^25 的指数
assert 10 ** v["eu_gpai_threshold_flop_exp_calc"] == EU_GPAI["presumption_threshold_flop"] and v["eu_gpai_threshold_flop_exp_calc"] == 25

v.update(take_all("cn_genai", CN_GENAI_MEASURES))
v.update(take_all("cn_deepsyn", CN_DEEP_SYNTHESIS))
v.update(take_all("cn_label", CN_AI_LABELING_MEASURES))
v.update(take_all("cn_alg", CN_ALGORITHM_REGULATION_REF))
v.update({f"cn_alg_{k}": (list(x) if isinstance(x, tuple) else x) for k, x in CH28_ART17.items()
          if k in ("title", "issuers", "signed", "effective", "art_17_1", "art_17_2", "art_17_3", "art_16", "art_10", "art_21")})
v.update(take_all("nist_rmf", NIST_AI_RMF_1_0, skip=("function_one_line_definitions",)))
for k, x in NIST_AI_RMF_1_0["function_one_line_definitions"].items():
    v[f"nist_rmf_def_{k.lower()}"] = x
v.update(take_all("nist_si", NIST_SI_RMF_2_DRAFT))
v.update(take_all("us_eo", US_EO_14434))
v.update(take_all("iso42001", ISO_IEC_42001, skip=("scope_core",)))
v["iso42001_scope_core"] = ISO_IEC_42001["scope_core"]         # 只导出 ISO 与 IEC 两边一致的核心；整句措辞冲突（C2）不导出
assert TERMINOLOGY_CONFLICTS["C2_iso_vs_iec_42001_scope_wording"]["resolved"] is False
v["conflict_iso42001_scope_wording"] = True

# ---------- 已核清的用词/取整冲突：只导出“已解决”这一事实，写法见 what_to_do
for name, flag in (("C3_ai_vs_si_terminology", "ai_si_terminology"), ("C4_athalye_eps_vs_8_over_255", "athalye_eps"),
                   ("C5_madry_pixel_scale_source", "madry_pixel_scale")):
    assert TERMINOLOGY_CONFLICTS[name]["resolved"] is True
    v[f"conflict_resolved_{flag}"] = True
    v[f"conflict_resolved_{flag}_how"] = TERMINOLOGY_CONFLICTS[name]["what_to_do"]
v["n_terminology_conflicts"] = len(TERMINOLOGY_CONFLICTS)
v["n_terminology_conflicts_unresolved"] = sum(1 for c in TERMINOLOGY_CONFLICTS.values() if not c["resolved"])
assert v["n_terminology_conflicts"] == 5 and v["n_terminology_conflicts_unresolved"] == 2

# 不许有 None；不许夹带“预计/将要”一类前瞻性键（模块里已禁，这里再钉一道）
assert all(x is not None for x in v.values()), [k for k, x in v.items() if x is None]
assert not any(w in k for k in v for w in ("expected", "upcoming", "planned", "forecast"))

# ---------- 摘要（构建日志里看一眼；正文不依赖这些 print）
print(f"核对日 {v['checked_on']}；共导出 {len(v)} 个值（正文一律写“截至该日核对，此后可能已变”，不预测监管走向）")
print(f"公平性：三个定理的前提各不相同——Kleinberg {len(v['kleinberg_conditions'])} 个条件、例外 {v['kleinberg_theorem_1_1_exceptions']}；"
      f"COMPAS 再犯率 {v['chould_prevalence_black']} 对 {v['chould_prevalence_white']}（几率比 {v['chould_odds_ratio_calc']:.2f}，本书折算）；"
      f"两个定理都不涉及 demographic parity")
print(f"对抗样本：FGSM ε 各数据集尺度不同（ImageNet {v['fgsm_eps_imagenet']}、MNIST {v['fgsm_eps_mnist']}、CIFAR-10 预处理后 {v['fgsm_eps_cifar10']}）；"
      f"PGD MNIST {v['pgd_eps_mnist']}、CIFAR-10 {v['pgd_eps_cifar10']}/255 = {v['eps_8_over_255_calc']:.4f}（尺度取自作者官方挑战说明）；"
      f"Athalye 案例 {v['athalye_case_study_defenses']} 个防御，{v['athalye_relying_on_obfuscated_gradients']} 个依赖混淆梯度，"
      f"{v['athalye_circumvented_completely']} 个完全绕过、{v['athalye_circumvented_partially']} 个部分绕过")
print(f"差分隐私：{v['dp_inequality']}；DP-SGD 示例 q={v['dpsgd_example_q']}、σ={v['dpsgd_example_sigma']}、δ={v['dpsgd_example_delta']}、{v['dpsgd_example_steps']} 步，"
      f"矩会计 ε≈{v['dpsgd_example_eps_moments_accountant']}、强组合 ε≈{v['dpsgd_example_eps_strong_composition']}（{v['dpsgd_eps_ratio_calc']:.1f} 倍）；"
      f"DLG：batch 1→8 迭代 {v['dlg_iterations_batch_1']}→{v['dlg_iterations_batch_8']}（{v['dlg_iterations_ratio_8_vs_1_calc']:.1f} 倍）")
print(f"欧盟：{v['eu_act_name']}，{v['eu_act_effective_date']} 生效、{v['eu_act_applies_from_general']} 起一般适用；{v['eu_omnibus_name'][:32]}… {v['eu_omnibus_effective_date']} 生效；"
      f"通用模型系统性风险推定门槛 10^{v['eu_gpai_threshold_flop_exp_calc']} FLOP（{v['eu_gpai_threshold_is_presumption_not_finding'] and '推定而非认定'}）；"
      f"第 5(1) 条 2024 年原文 {v['eu_prohibited_n_points_2024_text']} 项 + 修正增 {v['eu_prohibited_n_points_added']} 项（{v['eu_prohibited_applies_from_added_points']} 起适用）；"
      f"罚款上限 {v['eu_fine_art99_3_eur']:,} 欧元或 {v['eu_fine_art99_3_pct_turnover']}% 营业额取高；适用时间表 {v['eu_schedule_n_rows']} 行")
print(f"中国：生成式办法 {v['cn_genai_effective_date']} 施行（{v['cn_genai_n_articles']} 条）；深度合成 {v['cn_deepsyn_effective_date']}；标识办法 {v['cn_label_effective_date']} 施行（{v['cn_label_n_articles']} 条）；"
      f"算法推荐 {v['cn_alg_effective']} 施行")
print(f"美国：行政令 14434 签署 {v['us_eo_signed']}；NIST AI RMF 1.0 自 {v['nist_rmf_effective_date']}、自愿；SI RMF 2.0 草案 {v['nist_si_draft_release_date']} 发布、评议至 {v['nist_si_comment_deadline']}（草案、无效力）；"
      f"ISO/IEC 42001 自 {v['iso42001_effective_date']}")

print("\n—— 本章不印的数（gov_facts.NOT_PRINTED，按名字）——")
for name in NOT_PRINTED:
    print(f"  · {name}")
print("\n—— 模块里值为 None（核不到）、因此没有导出的字段 ——")
for name in _none_fields:
    print(f"  · {name}")
print("\n—— 用词/来源冲突（gov_facts.TERMINOLOGY_CONFLICTS）——")
for name, c in TERMINOLOGY_CONFLICTS.items():
    print(f"  · {name}：{'已解决' if c['resolved'] else '**未解决，值不导出，只导出 conflict_* 标志**'}")

print("\n—— 导出的全部值（名字 = 值，长文本截断到 60 字，仅供人核对）——")
for k, x in v.items():
    s = repr(x)
    print(f"  {k:52s} {s if len(s) <= 62 else s[:60] + '…'}")

# ---------------- 正文直接要用的几个派生字符串（列表不能进占位符，这里先拼好）
v["nist_rmf_core_functions_text"] = "、".join(NIST_AI_RMF_1_0["core_functions"])
v["owasp_types_text"] = "、".join(LLM_SECURITY_TAXONOMY["owasp_llm01_2025"]["types"])
v["cn_label_label_kinds_text"] = "、".join(CN_AI_LABELING_MEASURES["label_kinds"])
v["eu_gpai_legacy_deadline_date"] = v["eu_sched_gpai_legacy_deadline_date"]
v["nist_si_rmf_draft_date"] = NIST_SI_RMF_2_DRAFT["draft_release_date"]
print("\n派生字符串：", {k: v[k] for k in ("nist_rmf_core_functions_text", "owasp_types_text",
      "cn_label_label_kinds_text", "eu_gpai_legacy_deadline_date", "nist_si_rmf_draft_date")})

out(**v)
