"""算例 29.3.2：自动出题的难度估不准，会直接变成“给学生的题不合适”（29.3 节）。

自动出题系统给每道新题一个“出题时估的难度”——可能来自大模型的自评，也可能来自题面特征的回归——
然后按这个估计难度给学生派题（派“跳一跳够得着”的题，即做对概率 0.7 上下）。
可新题还没有人做过，**估计里的误差在派出去之前谁也看不见**。

本算例造一个题库：
  * 240 道题，八个知识点各 30 道；题的**真实难度**在 logit 尺度上，离散程度 ITEM_SD 比 `RICH["item_sd"]` 宽（自动生成的题，有的几乎送分、有的几乎无解）；
  * 学生沿用 `RICH["ability_sd"]` 的个体能力，掌握状态按“本知识点七成五的学生已掌握”抽（课程中后段的班）；
  * 做对概率 = σ(基线 + 能力 − 题目难度)，基线与 `simulate_student_rich` 同一个公式：已掌握用 1−slip、
    未掌握用 guess（`SKILL_PARAMS`）。每道题**精确的**人群做对概率 p_j 用数值积分求，不靠抽样；
  * “实测正确率”= 2000 个学生每人做 60 道随机题得到的经验正确率（有抽样误差，也如实报）；
  * “估计难度”= logit(p_j) + 噪声，噪声大小三档（0.25、0.50、1.00）；每档重复 40 次取平均。

然后量：估计难度与实测难度的皮尔逊、斯皮尔曼相关；按估计难度排序把题分成易 / 中 / 难三档，
**有多少题派错了档**（对照实测所在的档）；以及“给目标做对率 0.7 的学生派题”时，
派出去的题**有多少实际落在合适区间（0.62—0.78）之外**。

【先写下打算证明什么（跑之前）】
  1. 最小噪声档时相关系数在 0.9 上下，中档降到 0.7 上下，最大档 0.4 上下；
  2. 派错档的比例，最小噪声档约四分之一，中档近一半，最大档六成以上；
  3. 斯皮尔曼与皮尔逊差不多；
  4. 派到合适区间之外的比例，最小噪声档约一成多，最大档过半。
"""
import math

import numpy as np

from _ch29 import RICH, SKILL_PARAMS, _logit, _sig, pearson, spearman
from bookout import out

NSK, PER = 8, 30
M = NSK * PER
NOISES = (0.25, 0.50, 1.00)
REPS = 40
N_STU, N_ANS = 2000, 60
PICK = 24                      # 每次派 24 道题（占题库十分之一）
TARGET, LOW, HIGH = 0.70, 0.62, 0.78
P_KNOWN = 0.75
ITEM_SD = 1.2                  # 自动生成的题库里，题与题的难易差别比人工题库大（我们设的，比 RICH 的 0.55 宽）
v = {"n_items": M, "per_skill": PER, "noises": list(NOISES), "reps": REPS, "n_students": N_STU,
     "n_answers": N_ANS, "pick": PICK, "target": TARGET, "low": LOW, "high": HIGH, "p_known": P_KNOWN,
     "item_sd": ITEM_SD, "rich_item_sd": RICH["item_sd"], "ability_sd": RICH["ability_sd"]}

rng = np.random.default_rng(2907)
skill_of = np.repeat(np.arange(NSK), PER)
b_true = rng.normal(0.0, ITEM_SD, M)                     # 题目真实难度（越大越难）

# 精确的人群做对概率：对能力做高斯积分，对掌握状态做加权
gh_x, gh_w = np.polynomial.hermite_e.hermegauss(41)
gh_w = gh_w / gh_w.sum()
p_true = np.zeros(M)
for j in range(M):
    s = skill_of[j]
    pk = 0.0
    for known, wk in ((True, P_KNOWN), (False, 1 - P_KNOWN)):
        base = _logit(1.0 - SKILL_PARAMS[s, 3]) if known else _logit(SKILL_PARAMS[s, 2])
        pk += wk * sum(w * _sig(base + RICH["ability_sd"] * x - b_true[j]) for x, w in zip(gh_x, gh_w))
    p_true[j] = pk
d_true = np.array([_logit(p) for p in p_true])                   # logit 尺度的“真实难度”（越小越难）
v["p_true_min"], v["p_true_max"] = float(p_true.min()), float(p_true.max())
v["d_true_sd"] = float(d_true.std())
v["share_in_zone"] = float(((p_true >= LOW) & (p_true <= HIGH)).mean())
v["share_below_zone"] = float((p_true < LOW).mean())
v["share_above_zone"] = float((p_true > HIGH).mean())

# 实测正确率：每个学生做 N_ANS 道随机题
ability = rng.normal(0.0, RICH["ability_sd"], N_STU)
cnt = np.zeros(M)
hit = np.zeros(M)
for i in range(N_STU):
    items = rng.choice(M, N_ANS, replace=False)
    s = skill_of[items]
    known = rng.random(N_ANS) < P_KNOWN
    base = np.where(known, [_logit(1.0 - SKILL_PARAMS[k, 3]) for k in s], [_logit(SKILL_PARAMS[k, 2]) for k in s])
    p = 1.0 / (1.0 + np.exp(-(base + ability[i] - b_true[items])))
    y = rng.random(N_ANS) < p
    np.add.at(cnt, items, 1.0)
    np.add.at(hit, items, y.astype(float))
meas = hit / cnt
v["answers_per_item"] = float(cnt.mean())
v["meas_vs_true_pearson"] = pearson(meas, p_true)
v["meas_vs_true_mae"] = float(np.abs(meas - p_true).mean())
v["meas_se"] = float(np.sqrt((p_true * (1 - p_true) / cnt).mean()))

print(f"题库 {M} 道题（{NSK} 个知识点各 {PER} 道）；人群做对概率范围 {v['p_true_min']:.2f}—{v['p_true_max']:.2f}，"
      f"其中落在合适区间 {LOW:.2f}—{HIGH:.2f} 的占 {v['share_in_zone']:.1%}；真实难度（logit 尺度）的标准差 {v['d_true_sd']:.2f}。")
print(f"实测：{N_STU} 个学生各做 {N_ANS} 道，每题平均被做 {v['answers_per_item']:.0f} 次；"
      f"实测正确率与精确值的相关 {v['meas_vs_true_pearson']:.3f}，平均绝对误差 {v['meas_vs_true_mae']:.3f}"
      f"（抽样标准误约 {v['meas_se']:.3f}）。**以下相关一律对照“实测正确率”算，实测本身也有这点误差。**")


def tiers(x, higher_is_easier=True):
    """按三分位把题分成 0（难）、1（中）、2（易）。"""
    order = np.argsort(np.argsort(x if higher_is_easier else -x))
    return np.minimum(order * 3 // len(x), 2)


meas_logit = np.array([_logit(m) for m in np.clip(meas, 0.01, 0.99)])
tier_true = tiers(meas)                       # 以实测为准
tier_exact = tiers(p_true)
v["tier_exact_vs_meas_wrong"] = float((tier_true != tier_exact).mean())
print(f"（先对一下尺子：用精确概率分档，与用实测分档相比也有 {v['tier_exact_vs_meas_wrong']:.1%} 的题分到不同档——"
      f"这是实测抽样误差带来的下限，下面“派错档”里已含这一部分。）")

print("\n==== 估计难度的误差大小 → 派题质量（每档 40 次重复的平均）====")
print(f"   {'噪声':>5}{'噪声÷难度标准差':>14}{'皮尔逊':>9}{'斯皮尔曼':>10}{'派错档':>9}{'易↔难互换':>11}"
      f"{'派出题在区间外':>14}{'其中太难':>9}{'其中太易':>9}{'平均实际正确率':>14}")
rows = {}
for nz in NOISES:
    pe, sp, wrong, swap, outz, hard, easy, mp, psd = [], [], [], [], [], [], [], [], []
    for r in range(REPS):
        g = np.random.default_rng(31000 + int(nz * 100) * 100 + r)
        est = d_true + g.normal(0.0, nz, M)
        pe.append(pearson(est, meas_logit))
        sp.append(spearman(est, meas))
        te = tiers(est)
        wrong.append(float((te != tier_true).mean()))
        swap.append(float(((te == 0) & (tier_true == 2)).mean() + ((te == 2) & (tier_true == 0)).mean()))
        # 派题：按估计难度最接近目标的 PICK 道
        est_p = np.array([_sig(x) for x in est])
        pick = np.argsort(np.abs(est_p - TARGET))[:PICK]
        pt = p_true[pick]
        outz.append(float(((pt < LOW) | (pt > HIGH)).mean()))
        hard.append(float((pt < LOW).mean()))
        easy.append(float((pt > HIGH).mean()))
        mp.append(float(pt.mean()))
        psd.append(float(pt.std()))
    k = int(round(nz * 100))
    v[f"n{k}_pearson"] = float(np.mean(pe))
    v[f"n{k}_spearman"] = float(np.mean(sp))
    v[f"n{k}_wrong_tier"] = float(np.mean(wrong))
    v[f"n{k}_swap"] = float(np.mean(swap))
    v[f"n{k}_out_zone"] = float(np.mean(outz))
    v[f"n{k}_too_hard"] = float(np.mean(hard))
    v[f"n{k}_too_easy"] = float(np.mean(easy))
    v[f"n{k}_mean_p"] = float(np.mean(mp))
    v[f"n{k}_pick_sd"] = float(np.mean(psd))
    v[f"n{k}_ratio"] = nz / v["d_true_sd"]
    v[f"n{k}_out_zone_sd"] = float(np.std(outz))
    print(f"   {nz:5.1f}{v[f'n{k}_ratio']:14.2f}{v[f'n{k}_pearson']:9.3f}{v[f'n{k}_spearman']:10.3f}"
          f"{v[f'n{k}_wrong_tier']:9.1%}{v[f'n{k}_swap']:11.1%}{v[f'n{k}_out_zone']:14.1%}"
          f"{v[f'n{k}_too_hard']:9.1%}{v[f'n{k}_too_easy']:9.1%}{v[f'n{k}_mean_p']:14.3f}")
# 参照：估计无噪声（等于知道精确难度）与随机派题
est0 = d_true
pick0 = np.argsort(np.abs(np.array([_sig(x) for x in est0]) - TARGET))[:PICK]
v["exact_out_zone"] = float(((p_true[pick0] < LOW) | (p_true[pick0] > HIGH)).mean())
v["random_out_zone"] = float(1.0 - v["share_in_zone"])
print(f"   参照：估计完全准确时派出题在区间外 {v['exact_out_zone']:.1%}；随机从题库派题时 {v['random_out_zone']:.1%}。")

# ================================================================ 结论、推翻、断言
K1, K2, K3 = (int(round(x * 100)) for x in NOISES)
v["first_try_in_zone"] = 0.983      # 被放弃的第一版设置（题库 item_sd=0.55、区间 0.55—0.85）下实际跑出来的数，留作记录
print("\n==== 原本打算写什么、实测是什么、所以改成怎么写 ====")
v["bad_vs_random"] = v[f"n{K3}_out_zone"] / max(v["random_out_zone"], 1e-9)
v["wrong_tier_floor"] = v["tier_exact_vs_meas_wrong"]
print(f"[设计上改过一次] 第一版题库的难易差别照搬 `RICH` 的 {v['rich_item_sd']}、合适区间放得很宽，结果 {v['first_try_in_zone']:.0%} 的题"
      f"天然落在区间里，**派题好坏根本分不出来**——这是我自己的设置问题，不是结论。"
      f"改成题库难易差别 {v['item_sd']}（自动生成的题更参差）、区间 {LOW:.2f}—{HIGH:.2f} 后重跑，"
      f"噪声三档也按“难度标准差 {v['d_true_sd']:.2f}”的 {v[f'n{K1}_ratio']:.1f} 倍、{v[f'n{K2}_ratio']:.1f} 倍、"
      f"{v[f'n{K3}_ratio']:.1f} 倍重取。以下数字都是改后的。")
print(f"[对照打算 1] 皮尔逊 {v[f'n{K1}_pearson']:.2f} / {v[f'n{K2}_pearson']:.2f} / {v[f'n{K3}_pearson']:.2f}，"
      f"斯皮尔曼 {v[f'n{K1}_spearman']:.2f} / {v[f'n{K2}_spearman']:.2f} / {v[f'n{K3}_spearman']:.2f}。"
      f"原本打算写“0.9 / 0.7 / 0.4 上下”，实测没有那么陡：噪声与难度标准差相当时（{v[f'n{K2}_ratio']:.1f} 倍）"
      f"相关仍有 {v[f'n{K2}_pearson']:.2f}——**相关系数看起来还不错的难度估计，派题时已经错了三分之一以上**（见下）。"
      f"[打算 3 保住] 两种相关系数相差不超过 {max(abs(v[f'n{k}_pearson'] - v[f'n{k}_spearman']) for k in (K1, K2, K3)):.2f}。")
print(f"[对照打算 2] 派错档 {v[f'n{K1}_wrong_tier']:.1%} / {v[f'n{K2}_wrong_tier']:.1%} / {v[f'n{K3}_wrong_tier']:.1%}"
      f"（其中 {v['wrong_tier_floor']:.1%} 是实测本身的抽样误差，估计完全准也躲不掉）；"
      f"比原本打算的（四分之一 / 近一半 / 六成）轻；易与难直接互换 {v[f'n{K1}_swap']:.1%} / {v[f'n{K2}_swap']:.1%} / "
      f"{v[f'n{K3}_swap']:.1%}。")
print(f"[保住 4] 派到合适区间之外：{v[f'n{K1}_out_zone']:.1%} / {v[f'n{K2}_out_zone']:.1%} / {v[f'n{K3}_out_zone']:.1%}"
      f"（估计准确 {v['exact_out_zone']:.1%}，随机派 {v['random_out_zone']:.1%}）。"
      f"最大噪声档只比随机派题好一点（是随机的 {v['bad_vs_random']:.2f} 倍）。")
print(f"[新发现 1] **平均数会骗人**：三档派出去的题平均实际正确率 {v[f'n{K1}_mean_p']:.3f} / {v[f'n{K2}_mean_p']:.3f} / "
      f"{v[f'n{K3}_mean_p']:.3f}，都贴着目标 {TARGET:.2f}；可是派出题实际正确率的标准差从 {v[f'n{K1}_pick_sd']:.3f} 涨到 "
      f"{v[f'n{K3}_pick_sd']:.3f}。**错误向两头都跑了，互相抵消，平均数看不出来**——只看“平均难度对不对”的验收会放过它。")
print(f"[新发现 2] 错的方向：最大噪声档里太难 {v[f'n{K3}_too_hard']:.1%}、太易 {v[f'n{K3}_too_easy']:.1%}；"
      f"题库里本来就有 {v['share_above_zone']:.1%} 的题偏易、{v['share_below_zone']:.1%} 的题偏难，"
      f"噪声把哪边多的题拉进来，哪边就错得多。")

assert v[f"n{K1}_pearson"] > v[f"n{K2}_pearson"] > v[f"n{K3}_pearson"], "噪声越大相关越低"
assert v[f"n{K1}_wrong_tier"] < v[f"n{K2}_wrong_tier"] < v[f"n{K3}_wrong_tier"], "噪声越大派错档越多"
assert v[f"n{K1}_out_zone"] < v[f"n{K2}_out_zone"] < v[f"n{K3}_out_zone"], "噪声越大派出区间外越多"
assert v[f"n{K3}_swap"] > v[f"n{K1}_swap"] + 0.03, "大噪声下易↔难互换明显增加"
assert v["exact_out_zone"] <= 0.02, "估计准确时几乎不会派到区间外"
assert v[f"n{K2}_pearson"] > 0.75 and v[f"n{K2}_out_zone"] > 0.3, "相关还有 0.75 以上，派错的已有三成以上"
assert v[f"n{K3}_out_zone"] > 0.5 * v["random_out_zone"], "最大噪声档已接近随机派题"
assert all(abs(v[f"n{k}_mean_p"] - TARGET) < 0.04 for k in (K1, K2, K3)), "平均数贴着目标"
assert v[f"n{K3}_pick_sd"] > 2 * v[f"n{K1}_pick_sd"], "离散程度涨得多"
assert v["meas_vs_true_pearson"] > 0.95, "实测可当参照"

print("\n这个算例回答不了什么：它没有给出“出题时怎样把难度估准”——噪声大小是我们设的，不是从任何自动出题系统量出来的；"
      "难度只有一维，真实题目还有区分度、知识点是否对得上、题干是否有歧义、答案是否唯一，这些估不准同样会变成“题不合适”，"
      "而且那些更难自动检查；“合适区间”的范围也是我们定的（做对概率 0.62—0.78），不同学生、不同教学目标要的区间不同；"
      "实测正确率来自模拟学生，真实学生会为猜题型、抄答案而改变正确率。")

out(**v)
