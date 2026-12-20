"""第 28 章正文里要印的公开数字，一处定义、处处引用。

数据全部来自 `conventions/rec_facts.py`（只收论文正文、官方数据集说明、官方法规的原始值）。
这个程序几乎不做计算，只把数交给正文——正文里没有一个手打的数。

算出来的只有三类，而且都在同一口径内、逐条标明：
1. **自查**：评分密度 = 评分数 ÷（用户数 × 物品数），自己算一遍，与论文表里印的对一对；
2. **本书自己的量纲折算**：每用户平均评分数、统计期长度、嵌入表占用的上界（名为 `*_calc`）；
3. **同一份材料内部的对照**（采样评测的负样本数占候选总数的比例）。

**不做**：跨论文的效果比较、任何平台的内部指标、MovieLens 与 Amazon 之间“谁更大更好”的排序。
口径不全的数一律不在这里出现——它们在 `rec_facts.NOT_PRINTED` 里，正文只说“不印”和“为什么不印”。
"""
import datetime as dt

from rec_facts import (AMAZON_REVIEWS_2023, BASELINE_TUNING_2019, CN_ALGORITHM_REGULATION,
                       DENSITY_MISMATCH_20M, EMBEDDING_RECORDS, EU_DSA, METRIC_DEFINITIONS,
                       MOVIELENS_COLLECTION, MOVIELENS_RELEASES, OFFLINE_VS_ONLINE,
                       POPULARITY_BASELINE, REPRODUCIBILITY_2019, REPRODUCIBILITY_2021,
                       SAMPLED_EVALUATION, check)
from bookout import out

check()          # 口径断言：错一处就不让构建过去

ML = MOVIELENS_RELEASES
DLRM = EMBEDDING_RECORDS["dlrm_criteo_kaggle"]

v = {
    # ---------- MovieLens 各规模档（28.1、28.4 节）
    "ml100k_ratings": ML["100k"]["ratings"], "ml100k_users": ML["100k"]["users"], "ml100k_movies": ML["100k"]["movies"],
    "ml1m_ratings": ML["1m"]["ratings"], "ml1m_users": ML["1m"]["users"], "ml1m_movies": ML["1m"]["movies"],
    "ml10m_ratings": ML["10m"]["ratings"], "ml10m_users": ML["10m"]["users"], "ml10m_movies": ML["10m"]["movies"],
    "ml20m_ratings": ML["20m"]["ratings"], "ml20m_users": ML["20m"]["users"], "ml20m_movies": ML["20m"]["movies"],
    "mlsmall_ratings": ML["latest_small"]["ratings"], "mlsmall_users": ML["latest_small"]["users"],
    "mlsmall_movies": ML["latest_small"]["movies"],
    "ml25m_ratings": ML["25m"]["ratings"], "ml25m_users": ML["25m"]["users"], "ml25m_movies": ML["25m"]["movies"],
    "ml32m_ratings": ML["32m"]["ratings"], "ml32m_users": ML["32m"]["users"], "ml32m_movies": ML["32m"]["movies"],
    "ml_min_ratings_per_user": ML["32m"]["min_ratings_per_user"],
    "ml100k_period": ML["100k"]["period_text"], "ml32m_period": ML["32m"]["period_text"],
    "ml_scale_before": MOVIELENS_COLLECTION["scale_before"], "ml_scale_after": MOVIELENS_COLLECTION["scale_after"],
    "ml_scale_change_date": MOVIELENS_COLLECTION["scale_changed_on"],
    "ml_n_releases": len(ML),
}

# ---- 自查：评分密度 = 评分数 ÷（用户数 × 物品数），百分数。算法：见函数。
def density_pct(r):
    return r["ratings"] / (r["users"] * r["movies"]) * 100


for key, name in (("100k", "ml100k"), ("1m", "ml1m"), ("10m", "ml10m")):
    v[f"{name}_density_calc"] = density_pct(ML[key])
    v[f"{name}_density_paper"] = ML[key]["density_reported_pct"]
    assert round(v[f"{name}_density_calc"], 2) == ML[key]["density_reported_pct"], \
        f"{key}: 论文 Table II 的密度应与按计数自己算的一致（保留两位小数）"

# ML-20M：论文印 0.54，按它自己的三个计数算是 0.529——对不上，本章用自己算的
v["ml20m_density_calc"] = density_pct(ML["20m"])
v["ml20m_density_paper"] = ML["20m"]["density_reported_pct"]
v["ml20m_density_gap_calc"] = v["ml20m_density_paper"] - v["ml20m_density_calc"]    # 差值（百分点）
assert abs(v["ml20m_density_calc"] - DENSITY_MISMATCH_20M["calc_pct"]) < 1e-12
assert round(v["ml20m_density_calc"], 2) == 0.53 and v["ml20m_density_paper"] == 0.54 and \
    0 < v["ml20m_density_gap_calc"] < 0.02, "论文 Table II 的 20M 密度与其自己的计数对不上，差不到 0.02 个百分点"

# README 档（论文没给密度）：自己算
v["mlsmall_density_calc"] = density_pct(ML["latest_small"])
v["ml25m_density_calc"] = density_pct(ML["25m"])
v["ml32m_density_calc"] = density_pct(ML["32m"])

# ---- 每用户平均评分数 = 评分数 ÷ 用户数（本书折算；**入选门槛是至少 20 条，所以这个平均数是被门槛抬过的**）
for key, name in (("100k", "ml100k"), ("1m", "ml1m"), ("10m", "ml10m"), ("20m", "ml20m"),
                  ("latest_small", "mlsmall"), ("25m", "ml25m"), ("32m", "ml32m")):
    v[f"{name}_per_user_calc"] = ML[key]["ratings"] / ML[key]["users"]
    assert v[f"{name}_per_user_calc"] >= 20, f"{key}: 每用户平均评分数不可能低于入选门槛 20"

# ---- 统计期长度（年）= (止 − 起) 的天数 ÷ 365.25；只算有完整起止日期的三档
for key, name in (("latest_small", "mlsmall"), ("25m", "ml25m"), ("32m", "ml32m")):
    d0 = dt.date(*ML[key]["period_start"])
    d1 = dt.date(*ML[key]["period_end"])
    v[f"{name}_span_years_calc"] = (d1 - d0).days / 365.25
    assert d1 > d0
assert 28 < v["ml32m_span_years_calc"] < 29.5, "1995-01-09 到 2023-10-12 约 28.8 年"

# ---- “数据怎么来的”：事实标志位交给正文（正文按布尔值选句子，不手写判断）
v["ml_not_random_sample"] = MOVIELENS_COLLECTION["is_not_random_sample"]
v["ml_readme_users_random"] = MOVIELENS_COLLECTION["users_selected_at_random_in_readme"]
v["ml_ratings_random"] = MOVIELENS_COLLECTION["ratings_selected_at_random"]
v["ml_feedback_loop"] = MOVIELENS_COLLECTION["feedback_loop_in_collection"]
v["ml_ordering_by_prediction_until"] = MOVIELENS_COLLECTION["ordering_by_predicted_rating_until"]
assert v["ml_not_random_sample"] and v["ml_feedback_loop"] and not v["ml_ratings_random"]

# ---------- Amazon Reviews 2023（论文 Table 1；起始月份口径矛盾，不交月份）
A = AMAZON_REVIEWS_2023
v.update({
    "amz_reviews": A["reviews"], "amz_users": A["users"], "amz_items": A["items"],
    "amz_categories": A["categories"],
    "amz_end": A["period_end_paper"],
    "amz_split_train": A["split_ratio"][0], "amz_split_val": A["split_ratio"][1], "amz_split_test": A["split_ratio"][2],
})
v["amz_density_calc"] = A["reviews"] / (A["users"] * A["items"]) * 100        # 同上算法，百分数
v["amz_per_user_calc"] = A["reviews"] / A["users"]                           # 评论数 ÷ 用户数
v["amz_per_item_calc"] = A["reviews"] / A["items"]                           # 评论数 ÷ 物品数
assert v["amz_density_calc"] < v["mlsmall_density_calc"], "Amazon 的矩阵比 MovieLens 小档稀疏得多（只作稀疏程度说明，不作“谁更好”的比较）"
assert v["amz_split_train"] + v["amz_split_val"] + v["amz_split_test"] == 10

# ---------- 离线评测与在线效果（28.1、28.5 节）
R19, R21, OO = REPRODUCIBILITY_2019, REPRODUCIBILITY_2021, OFFLINE_VS_ONLINE
v.update({
    "rep19_found": R19["papers_found"], "rep19_repro": R19["papers_reproducible"],
    "rep19_beaten": R19["reproducible_but_beaten_by_simple"],
    "rep19_tuning_runs": R19["tuning_runs_per_baseline"], "rep19_tuning_init": R19["tuning_random_init"],
    "rep19_n_baselines": R19["n_baselines"], "rep19_year0": R19["years"][0], "rep19_year1": R19["years"][1],
    "rep19_datasets_over": R19["datasets_over"],
    "rep21_found": R21["papers_found"], "rep21_repro": R21["papers_reproducible"],
    "rep21_beaten": R21["reproducible_but_beaten_by_simple"],
    "oo_user_study_users": OO["user_study_users"], "oo_user_study_sets": OO["user_study_rec_sets"],
    "oo_user_study_recs": OO["user_study_recs"], "oo_online_users": OO["online_users"],
    "oo_online_sets": OO["online_rec_sets"], "oo_online_recs": OO["online_recs"],
    "oo_online_period": OO["online_period"],
})
# 折算：可复现比例 = 可复现篇数 ÷ 找到的篇数（论文自己印的是 39% 与 46%，自查）
v["rep19_repro_pct_calc"] = R19["papers_reproducible"] / R19["papers_found"] * 100
v["rep21_repro_pct_calc"] = R21["papers_reproducible"] / R21["papers_found"] * 100
assert round(v["rep19_repro_pct_calc"]) == 39 and round(v["rep21_repro_pct_calc"]) == 46, \
    "论文自印：7/18 (39%)、12 of 26 (46%)"
# 折算：Beel & Langer 在线实验每组推荐平均多少条（推荐数 ÷ 推荐集数），自查
v["oo_recs_per_set_calc"] = OO["online_recs"] / OO["online_rec_sets"]
assert 9 < v["oo_recs_per_set_calc"] < 10, "430,893 ÷ 45,208 ≈ 9.53 条/组"
assert R19["uses_online_experiment"] is False and R21["uses_online_experiment"] is False
v["oo_contradiction_universal"] = OO["contradiction_is_universal"]       # 原文是 sometimes → False
v["rep_2021_extends_2019"] = R21["extends_2019_study"]                   # 两版不是独立研究

# ---------- 流行度基线（28.1 节）
P = POPULARITY_BASELINE
v.update({
    "pop_epinions_obs": P["epinions_observations"],
    "pop_epinions_gini": P["epinions_gini"], "pop_citeulike_gini": P["citeulike_a_gini"],
    "pop_random_split_gini": P["random_split_gini"], "pop_provided_test_gini": P["provided_test_split_gini"],
})
v["pop_gini_gap_dataset_calc"] = P["epinions_gini"] - P["citeulike_a_gini"]          # 两个数据集之间的 Gini 差（同一篇论文内）
v["pop_gini_gap_split_calc"] = P["provided_test_split_gini"] - P["random_split_gini"]   # 同一数据集内，给定测试划分与真随机划分的 Gini 差
assert v["pop_gini_gap_dataset_calc"] > 0.3 and v["pop_gini_gap_split_calc"] > 0.1

# ---------- 评测指标与采样评测（28.4、28.6 节）
v["metric_recall_def"] = METRIC_DEFINITIONS["recall_at_k"]
v["metric_ndcg_def"] = METRIC_DEFINITIONS["ndcg_at_k"]
v["metric_coverage_cannot_be"] = METRIC_DEFINITIONS["catalog_coverage_bellogin_said"]
v["metric_coverage_actual"] = METRIC_DEFINITIONS["catalog_coverage_survey"]

# 采样评测：文献里常见的 “每个正样本配 m 个负样本” 占候选总数 n 的比例 = m ÷ n。
# 取自 Rendle §4 对他人论文的综述，不是本书实验；只算量级，**不比较任何论文的成绩**。
ratios = []
for row in SAMPLED_EVALUATION["literature_samples"]:
    for n in row["n"]:
        ratios.append((row["m"] / n * 100, row["m"], n))
v["samp_ratio_max_pct_calc"] = max(ratios)[0]
v["samp_ratio_min_pct_calc"] = min(ratios)[0]
v["samp_min_m"] = min(r[1] for r in ratios)
v["samp_max_m"] = max(r[1] for r in ratios)
v["samp_max_n"] = max(r[2] for r in ratios)
v["samp_min_n"] = min(r[2] for r in ratios)
v["samp_n_settings"] = len(ratios)
assert v["samp_ratio_min_pct_calc"] == 100 / 2_000_000 * 100 and v["samp_ratio_max_pct_calc"] == 50 / 2_000 * 100, \
    "最小 m/n = 100/2M，最大 m/n = 50/2k（Rendle §4 列的那几组）"
v["samp_inconsistent"] = SAMPLED_EVALUATION["sampled_metrics_inconsistent_with_exact"]
v["samp_only_auc_consistent"] = SAMPLED_EVALUATION["only_auc_consistent"]

# ---------- 嵌入表规模（28.5 节）：只有四样齐全的那一条
assert DLRM["printable"] and DLRM["precision"] == "fp32"
v.update({
    "emb_n_features": DLRM["n_features"], "emb_dim": DLRM["dim"], "emb_precision": DLRM["precision"],
    "emb_params": DLRM["total_params_approx"], "emb_bytes_per_param": DLRM["bytes_per_param"],
})
# 折算：占用上界 = 总参数 × 每参数字节数 ÷ 1e9（GB，十进制）。上界：总参数含 MLP；不含优化器状态与激活。
# 论文**没有**给占用数（memory_stated_in_paper 为 None），这个数是本书折算，正文必须写“折算”
v["emb_gb_upper_calc"] = DLRM["total_params_approx"] * DLRM["bytes_per_param"] / 1e9
assert abs(v["emb_gb_upper_calc"] - 2.16) < 1e-9 and DLRM["memory_stated_in_paper"] is None
# 折算：每个特征平均分到的参数 = 总参数 ÷ 特征数；再 ÷ 维度 = 平均行数（嵌入向量个数）上界
v["emb_rows_total_upper_calc"] = DLRM["total_params_approx"] / DLRM["dim"]
v["emb_rows_per_feature_upper_calc"] = v["emb_rows_total_upper_calc"] / DLRM["n_features"]
# 反推检查：行数 × 维度 ≤ 总参数
assert v["emb_rows_total_upper_calc"] * DLRM["dim"] <= DLRM["total_params_approx"] * (1 + 1e-12)
v["emb_incomplete_count"] = sum(1 for r in EMBEDDING_RECORDS.values() if not r["printable"])
assert v["emb_incomplete_count"] == 2, "model-F 缺特征数、M1prod—M3prod 缺维度：两条四样不全，不印"

# ---------- 法规（28.7 节）
C, E = CN_ALGORITHM_REGULATION, EU_DSA
v.update({
    "cn_title": C["title"], "cn_signed": C["signed"], "cn_effective": C["effective"],
    "cn_art_17_1": C["art_17_1"], "cn_art_17_2": C["art_17_2"], "cn_art_17_3": C["art_17_3"],
    "cn_art_16": C["art_16"], "cn_art_21": C["art_21"],
    "cn_art_17_either_or": C["art_17_1_is_either_or"],
    "eu_name": E["name"], "eu_oj": E["oj"], "eu_applies_from": E["applies_from"],
    "eu_art_27_1": E["art_27_1"], "eu_art_38": E["art_38"],
    "eu_vlop_threshold": E["vlop_threshold_monthly_recipients_in_union"],
})
# 折算：欧盟超大型平台门槛对应的人口占比不算（需要欧盟人口数，本卡未核到，不用记忆填）
assert v["eu_vlop_threshold"] == 45_000_000

# ---------- 摘要（构建日志里看一眼；正文不依赖这些 print）
print(f"MovieLens：{v['ml_n_releases']} 档；latest-small {v['mlsmall_ratings']:,} 条评分 / {v['mlsmall_users']} 用户 / "
      f"{v['mlsmall_movies']:,} 部电影；32M {v['ml32m_ratings']:,} 条 / {v['ml32m_users']:,} 用户 / {v['ml32m_movies']:,} 部，"
      f"期 {v['ml32m_period']}（折算 {v['ml32m_span_years_calc']:.1f} 年）")
print(f"  评分密度（自算）：100K {v['ml100k_density_calc']:.2f}%、1M {v['ml1m_density_calc']:.2f}%、10M "
      f"{v['ml10m_density_calc']:.2f}%（与论文表一致）；20M 论文印 {v['ml20m_density_paper']:.2f}%、"
      f"按它自己的计数算 {v['ml20m_density_calc']:.3f}%——**对不上**，本章用自己算的")
print(f"  入选门槛：每个用户至少 {v['ml_min_ratings_per_user']} 条评分；32M 每用户平均 {v['ml32m_per_user_calc']:.0f} 条"
      f"（被门槛抬过）；**README 的“随机”是挑用户，评分本身不是随机样本**")
print(f"  整星→半星：{v['ml_scale_change_date']}（{v['ml_scale_before']} → {v['ml_scale_after']}）")
print(f"Amazon Reviews 2023：{v['amz_reviews']:,} 条 / {v['amz_users']:,} 用户 / {v['amz_items']:,} 件，"
      f"{v['amz_categories']} 类；密度 {v['amz_density_calc']:.6f}%；按绝对时间戳 "
      f"{v['amz_split_train']}:{v['amz_split_val']}:{v['amz_split_test']} 切；起始月份论文与官方站不一致，不印")
print(f"复现性：2019 版 {v['rep19_found']} 篇里 {v['rep19_repro']} 篇可复现（{v['rep19_repro_pct_calc']:.0f}%），"
      f"其中 {v['rep19_beaten']} 篇被简单方法打败；2021 版 {v['rep21_found']} 篇里 {v['rep21_repro']} 篇、"
      f"{v['rep21_beaten']} 篇——**2021 版是 2019 版的扩展，不是独立佐证；两篇都只做离线**")
print(f"  离线与在线相反：Beel & Langer 只在研究论文推荐一个领域、原文是“sometimes”；"
      f"在线 {v['oo_online_users']:,} 用户 / {v['oo_online_recs']:,} 条推荐（{v['oo_online_period']}）")
print(f"流行度基线：Epinions Gini {v['pop_epinions_gini']} 对 CiteULike-a {v['pop_citeulike_gini']}；"
      f"同一数据集给定测试划分 {v['pop_provided_test_gini']} 对真随机划分 {v['pop_random_split_gini']}")
print(f"采样评测：文献里常见每个正样本配 {v['samp_min_m']}—{v['samp_max_m']} 个负样本，占候选总数 "
      f"{v['samp_ratio_min_pct_calc']:.4f}%—{v['samp_ratio_max_pct_calc']:.2f}%；Rendle 证明采样指标与精确指标不一致，只有 AUC 一致")
print(f"嵌入表：DLRM/Criteo Kaggle，{v['emb_n_features']} 个类别特征、维度 {v['emb_dim']}、{v['emb_precision']}、"
      f"全模型约 {v['emb_params']:,} 参数；折算占用上界 {v['emb_gb_upper_calc']:.2f} GB（本书折算，论文没给，不含优化器状态）；"
      f"另 {v['emb_incomplete_count']} 条四样不全，不印")
print(f"法规：{v['cn_title']}（{v['cn_signed']} 签发，{v['cn_effective']} 施行）第十七条第一款是"
      f"“或者”二选一；欧盟 DSA {v['eu_oj']}，自 {v['eu_applies_from']} 适用，第 38 条只对月均活跃接收者 ≥ "
      f"{v['eu_vlop_threshold']:,} 的超大型平台")

out(**v)
