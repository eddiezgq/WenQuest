"""第 27 章正文里要印的公开数字与官方口径，一处定义、处处引用。

数据全部来自 `conventions/fin_facts.py`（只收官方法规与监管指引、官方统计、论文正文、
公开数据集官方说明的原始值）。这个程序几乎不做计算，只把数交给正文——正文里没有一个手打的数字。

算出来的只有两类，而且都在同一口径内：
1. 同一份材料内部的自查（欺诈占比 = 欺诈笔数 ÷ 总笔数，要与官方说明对得上；
   “不做任何事”的模型准确率 = 1 − 欺诈占比）；
2. 本书自己的量纲折算，**逐条标明**（变量名带 `_calc`，旁边注明算法）。

**本程序不产生、不接收任何收益率、夏普比率或超额收益**；跨研究的“谁比谁准多少”也不算。
口径不全的数一律不在这里出现——它们在 `fin_facts.NOT_PRINTED` 里，正文只说“不印”和“为什么不印”。
"""
from fin_facts import (BASEL_CRE36, CFPB_CIRCULAR_2022_03, CJEU_SCHUFA, GDPR_ART22,
                       LENDING_DATA, MRM_SR11_7, MRM_SR26_2, NOT_PRINTED, PIPL, REG_B,
                       ULB_FRAUD, check)
from bookout import out

check()          # 口径断言：错一处就不让构建过去

u = ULB_FRAUD

v = {
    # ---------- 模型风险管理指引（27.5 节）
    "mrm_old_letter": MRM_SR11_7["letter"],
    "mrm_old_date": MRM_SR11_7["date"],
    "mrm_new_letter": MRM_SR26_2["letter"],
    "mrm_new_date": MRM_SR26_2["date"],
    "mrm_new_threshold_bn": MRM_SR26_2["most_relevant_above_usd_bn_assets"],
    "mrm_old_model_risk": MRM_SR11_7["model_risk"],
    "mrm_new_model_risk": MRM_SR26_2["model_risk_fragment"],
    "mrm_old_independence": MRM_SR11_7["validation_independence"],
    "mrm_new_independence": MRM_SR26_2["independence"],
    "mrm_old_n_core": len(MRM_SR11_7["validation_core_elements"]),
    "mrm_new_excludes": MRM_SR26_2["model_def_excludes"],
    "mrm_ai_scope": " ".join(MRM_SR26_2["ai_scope_fn3"]),
    "mrm_not_enforceable": MRM_SR26_2["not_enforceable"],
    "basel_para": "CRE36.122",
    "basel_validate": " ".join(BASEL_CRE36["para_122"]),
    "basel_backtest": " ".join(BASEL_CRE36["para_123"]),

    # ---------- 自动化决策法条（27.5 节）
    "gdpr_n_exceptions": GDPR_ART22["n_exceptions"],
    "gdpr_para1": GDPR_ART22["para1"],
    "gdpr_human": GDPR_ART22["para3_safeguards"][0],
    "gdpr_contest": GDPR_ART22["para3_safeguards"][1],
    "cjeu_case": CJEU_SCHUFA["case"],
    "cjeu_date": CJEU_SCHUFA["date"],
    "pipl_adopted": PIPL["adopted"],
    "pipl_effective": PIPL["effective"],
    "pipl_art24_n_paras": PIPL["art24_n_paras"],
    "pipl_art24_para3": PIPL["art24_para3"],

    # ---------- 信贷被拒告知（27.5 节）
    "regb_cite": REG_B["instrument"],
    "regb_days": REG_B["timing_days"],
    "regb_n_contents": len(REG_B["contents"]),
    "regb_specific": REG_B["reasons_must_be_specific"],
    "regb_insufficient": REG_B["insufficient_example"],
    "cfpb_circ_published": CFPB_CIRCULAR_2022_03["published"],
    "cfpb_circ_withdrawn": CFPB_CIRCULAR_2022_03["withdrawn_date"],

    # ---------- 欺诈数据集（27.1 / 27.6 节）
    "fraud_n": u["n_transactions"],
    "fraud_k": u["n_frauds"],
    "fraud_pct_official": u["fraud_pct_official"],
    "fraud_month": u["month"],
    "fraud_span": u["span"],
    "fraud_n_pca": u["n_pca_features"],
    "fraud_n_features": u["n_features_total"],
    "fraud_raw_1": u["raw_features"][0],
    "fraud_raw_2": u["raw_features"][1],
    "fraud_conf": u["conf_fragment"],
    "fraud_only_raw": u["only_untransformed"],
    "fraud_time_def": u["time_def"],
    "fraud_class_def": u["class_def"],

    # ---------- 放款数据的口径（27.4 节）
    "lend_only_resolved": LENDING_DATA["philly_fed"]["only_resolved"],
    "lend_overrep": LENDING_DATA["philly_fed"]["overrepresent_defaults"],
    "lend_min_fico": LENDING_DATA["philly_fed"]["min_fico_value"],
    "lend_biased_test": LENDING_DATA["turiel_aste"]["biased_test_set"],
    "lend_only_known_before": LENDING_DATA["turiel_aste"]["only_known_before"],

    "n_not_printed": len(NOT_PRINTED),
}

# ---------- 同一份材料内部的自查与折算
# 欺诈占比 = 欺诈笔数 ÷ 总笔数（%）；官方说明写 0.172%，是截断到三位，所以用“落在 [0.172, 0.173)”来对
v["fraud_pct_calc"] = 100.0 * u["n_frauds"] / u["n_transactions"]
assert u["fraud_pct_official"] <= v["fraud_pct_calc"] < u["fraud_pct_official"] + 0.001, \
    "官方说明的 0.172% 必须与 492 ÷ 284 807 对得上（官方是截断口径，不是四舍五入）"
# “什么都不做”的模型（把所有交易都判为正常）的准确率 = 1 − 欺诈占比（%）
v["fraud_accuracy_all_normal_calc"] = 100.0 - v["fraud_pct_calc"]
# 平均每多少笔里有 1 笔欺诈 = 总笔数 ÷ 欺诈笔数
v["fraud_one_in_calc"] = u["n_transactions"] / u["n_frauds"]
# 正常交易笔数 = 总笔数 − 欺诈笔数
v["fraud_normal_n_calc"] = u["n_transactions"] - u["n_frauds"]
# 官方说明里的特征数自洽：28 个主成分特征 + 2 个原始特征 = 30
v["fraud_features_calc"] = u["n_pca_features"] + len(u["raw_features"])
assert v["fraud_features_calc"] == u["n_features_total"]
# 欺诈数据里“可解释的原始特征”的占比 = 2 ÷ 30（%）——本书用来说明为什么这个数据集教不了特征工程
v["fraud_raw_share_calc"] = 100.0 * len(u["raw_features"]) / u["n_features_total"]

print(f"模型风险管理：{v['mrm_old_letter']}（{v['mrm_old_date']}）已被 {v['mrm_new_letter']}"
      f"（{v['mrm_new_date']}）“supersedes and replaces”；新指引“最相关”的是资产超过 "
      f"{v['mrm_new_threshold_bn']} 十亿美元的银行，并明说不设可强制执行的标准")
print(f"  新指引把生成式与代理式 AI 排除在范围外；两份文本都没有“三道防线”的提法——别说成官方规定")
print(f"自动化决策：GDPR 第 22 条 {v['gdpr_n_exceptions']} 个例外；第 22(3) 条只写人工介入与表达观点、提出异议，"
      f"“解释”不在条文里；欧盟法院 {v['cjeu_case'].split(',')[0]}（{v['cjeu_date']}）把评分也算进来；"
      f"中国个保法 {v['pipl_adopted']} 通过、{v['pipl_effective']} 施行，第 24 条共 {v['pipl_art24_n_paras']} 款")
print(f"信贷被拒：{v['regb_cite']}，{v['regb_days']} 天内书面通知，理由必须具体；"
      f"CFPB 2022-03 号通告（{v['cfpb_circ_published']}）已于 {v['cfpb_circ_withdrawn']} 撤销，"
      f"但原页不写这一点")
print(f"欺诈数据集：{v['fraud_n']:,} 笔里 {v['fraud_k']} 笔欺诈（官方写 {v['fraud_pct_official']}%，"
      f"本书算得 {v['fraud_pct_calc']:.4f}%——官方是截断），约每 {v['fraud_one_in_calc']:.0f} 笔 1 笔；"
      f"什么都不做的模型准确率 {v['fraud_accuracy_all_normal_calc']:.3f}%")
print(f"  **特征口径**：{v['fraud_n_features']} 个特征里 {v['fraud_n_pca']} 个是主成分变换后的匿名特征，"
      f"只有 {v['fraud_raw_1']} 与 {v['fraud_raw_2']} 是原始的（占 {v['fraud_raw_share_calc']:.1f}%）——"
      f"V1…V28 不能当成可解释特征")
print(f"放款数据：只留“有明确结局”的贷款，未结清的不在样本里，作者自己写“{v['lend_overrep']}”；"
      f"放款后字段清单没有官方出处，未核到")
print(f"本书不印的清单 {v['n_not_printed']} 条，第一条就是任何收益率——本程序也不产生这类数")

out(**v)
