"""算例 29.5.1：一门课的联合验收表——四个指标各自“还行”，合起来呢（29.5 节，问渠案例）。

**本节口径（写死）：全部用合成数据，不印问渠平台的任何内部运营数字。**
下面每一个数都是本程序在合成班级、合成届别、合成作文上算出来的；它回答的是
“一个人工智能原生的学习平台，要把哪几件事串成一条流水线、每一件事该怎么验收”，
**不是**“问渠做到了多少”。

同一门课的四件事，在**同一个班**上各量一遍：
  1. 知识追踪：`make_class(world="rich")`，按**学生**划分，参数从训练学生估（可落地的那个）；
  2. 掌握判据：连对 N 题（N 在下面选定），量假掌握率与假未掌握率；
  3. 挂科预警：`make_cohort`，第 4 周预警、辅导员预算 10%；
  4. 作文批改：`make_essays`，机器评分与两位人类的加权 κ。

然后算：**一个学生走完整条流水线，至少被判错一次的概率**（假设四件事互相独立）。
独立假设不真，下面既把它的方向量出来、也把它的口径写清楚。

“判错”的定义（每件事一条，先写死再算）：
  * 知识追踪：对一个知识点，模型说“他此刻会了 / 不会”，与上帝视角相反（后验 ≥ 0.5 算“会”）；
  * 掌握判据：假掌握，或做完整段仍没判掌握而他其实会了（两类都算错）；
  * 挂科预警：该联系没联系上（漏），或联系了却不会挂科（扰）；
  * 作文批改：机器评分与人类评分**相差两档以上**（轻微的一档之差不算错，那是评委之间也有的）。
另给两种口径看敏感性：宽（预警只算白打扰、判据只算假掌握）与严（批改相差一档就算错）。

【先写下打算证明什么（跑之前）】
  1. 四个指标按各自的惯用尺子都“还行”：AUC > 0.7、假掌握 < 5%、预警精确率 > 60%、加权 κ > 0.6；
  2. 但联合起来，一个学生至少被判错一次的概率在四成以上；
  3. 独立假设不真，**真实只会更糟**。
"""
import math

import numpy as np

import _ch29
from _ch29 import (auc, bkt_fit, bkt_forward, bkt_predict_all, judge_quality, logistic_fit,
                   logistic_predict, machine_rate, make_class, make_cohort, make_essays, mastery_run_length,
                   recall_at_budget, split_masks)
from bookout import out

NSK = 8
N_STU, SEQ = 2000, 120
N_RUN = 4                       # 选定的“连对 N 题”
WEEK, FRAC = 4, 0.10            # 第 4 周预警，预算 10%
FIT_STU = 400
M_SD, M_DRIFT = 0.55, 0.30      # 机器评分的噪声与漂移（我们设的）
v = {"n_students": N_STU, "seq_len": SEQ, "n_run": N_RUN, "week": WEEK, "frac": FRAC,
     "machine_sd": M_SD, "machine_drift": M_DRIFT,
     "scope_note": "全部合成数据，不含问渠平台的任何内部运营数字"}

print("本节口径：" + v["scope_note"] + "。")
print(f"一门课：{N_STU} 个学生 × 每人 {SEQ} 题（每个知识点约 {SEQ // NSK} 题）× {NSK} 个知识点；"
      f"预警用 {N_STU} 人的一届（第 {WEEK} 周、预算 {FRAC:.0%}）；批改用 {N_STU} 篇作文。")

# ======================================================== 1 知识追踪（按学生划分）
cls = make_class(seed=7, n_students=N_STU, seq_len=SEQ, world="rich")
masks = split_masks(cls)
tr, te = masks["student"]
S, C, K = cls["skills"], cls["correct"], cls["known"]
train_ids = np.flatnonzero(tr[:, 0])
test_ids = np.flatnonzero(te[:, 0])
params = []
for s in range(NSK):
    seqs = []
    for i in train_ids:
        m = S[i] == s
        if m.any():
            seqs.append(C[i][m])
        if len(seqs) >= FIT_STU:
            break
    q = bkt_fit(seqs, seed=0)
    params.append({k: q[k] for k in ("init", "learn", "guess", "slip")})
P = bkt_predict_all(cls, params)
tem = te[:, 1:]
v["kt_auc"] = auc(C[:, 1:][tem], P[tem])
v["kt_acc"] = float(((P[tem] >= 0.5) == C[:, 1:][tem]).mean())
# “他此刻会了没有”：每个（测试学生，知识点）一个判断
kt_err = {}        # (i, s) -> 0/1
for i in test_ids:
    for s in range(NSK):
        idx = np.flatnonzero(S[i] == s)
        if idx.size < 4:
            continue
        pk = bkt_forward(C[i][idx], params[s])[idx.size - 1]       # 做最后一题之前的“已掌握”概率
        kt_err[(int(i), s)] = int((pk >= 0.5) != bool(K[i][idx[-1]]))
v["kt_state_err"] = float(np.mean(list(kt_err.values())))
v["kt_n_decisions"] = len(kt_err)

# ======================================================== 2 掌握判据
rule = lambda c: mastery_run_length(c, N_RUN)
fm_n = fnm_n = judged = used = 0
crit_err = {}
for s in range(NSK):
    r = judge_quality(cls, s, rule)
    judged += r["n_judged"]
    used += r["n_students"]
    fm_n += r["false_mastery"] * r["n_judged"]
    fnm_n += r["false_non_mastery"] * r["n_students"]
v["crit_false_mastery"] = fm_n / max(judged, 1)
v["crit_false_non_mastery"] = fnm_n / max(used, 1)
v["crit_judged_rate"] = judged / max(used, 1)
v["crit_err"] = (fm_n + fnm_n) / max(used, 1)                 # 每个（学生，知识点）的判错率
v["crit_err_fm_only"] = fm_n / max(used, 1)
# 逐（测试学生，知识点）的判错指示，用来量与知识追踪判错的相关
for i in test_ids:
    for s in range(NSK):
        idx = np.flatnonzero(S[i] == s)
        if idx.size < 4:
            continue
        t = rule(C[i][idx])
        k = K[i][idx]
        e = (t is not None and not k[t - 1]) or (t is None and bool(k[-1]))
        crit_err[(int(i), s)] = int(e)

# ======================================================== 3 挂科预警
def feats(c, w):
    return np.column_stack([c["weekly"][:, :w].mean(1), c["submit"][:, :w].mean(1), c["weekly"][:, w - 1]])


ch_tr = make_cohort(0, 3000)
ch_te = make_cohort(1, N_STU)
X = feats(ch_tr, WEEK)
mu, sd = X.mean(0), X.std(0)
wt = logistic_fit((X - mu) / sd, ch_tr["fail"])
sc = logistic_predict((feats(ch_te, WEEK) - mu) / sd, wt)
budget = int(round(FRAC * N_STU))
rb = recall_at_budget(ch_te["fail"], sc, budget)
n = N_STU
fp = rb["wasted"]
fn = rb["n_positive"] - rb["tp"]
v["warn_budget"] = budget
v["warn_recall"], v["warn_precision"] = rb["recall"], rb["precision"]
v["warn_wasted"] = fp
v["warn_missed"] = fn
v["warn_n_fail"] = rb["n_positive"]
v["warn_err"] = (fp + fn) / n
v["warn_err_fp_only"] = fp / n
v["warn_auc"] = auc(ch_te["fail"], sc)

# ======================================================== 4 作文批改
E = make_essays(seed=7, n=N_STU)
m_rate = machine_rate(E, seed=7, sd=M_SD, drift=M_DRIFT)
qwk = lambda a, b: _ch29.quadratic_weighted_kappa(np.asarray(a) - 1, np.asarray(b) - 1, E["k"])
v["grade_qwk_h1"], v["grade_qwk_h2"] = qwk(m_rate, E["h1"]), qwk(m_rate, E["h2"])
v["grade_qwk"] = 0.5 * (v["grade_qwk_h1"] + v["grade_qwk_h2"])
v["grade_qwk_hh"] = qwk(E["h1"], E["h2"])
d1 = np.abs(m_rate.astype(int) - E["h1"])
d2 = np.abs(m_rate.astype(int) - E["h2"])
v["grade_err"] = float(0.5 * ((d1 >= 2).mean() + (d2 >= 2).mean()))
v["grade_err_strict"] = float(0.5 * ((d1 >= 1).mean() + (d2 >= 1).mean()))

# ======================================================== 验收表
print("\n==== 一门课的联合验收表 ====")
print(f"   {'环节':<10}{'头条指标':<28}{'判错的定义':<30}{'判错率':>8}")
rows = [
    ("知识追踪", f"AUC {v['kt_auc']:.3f}（按学生划分）", "会/不会判反（后验≥0.5）", v["kt_state_err"]),
    ("掌握判据", f"连对 {N_RUN} 题：假掌握 {v['crit_false_mastery']:.1%}", "假掌握或假未掌握", v["crit_err"]),
    ("挂科预警", f"第{WEEK}周、预算{FRAC:.0%}：精确 {v['warn_precision']:.1%}、查全 {v['warn_recall']:.1%}",
     "漏（该联系没联系）或扰", v["warn_err"]),
    ("作文批改", f"人机加权 κ {v['grade_qwk']:.3f}（人人 {v['grade_qwk_hh']:.3f}）", "与人类相差两档以上", v["grade_err"]),
]
for a_, b_, c_, d_ in rows:
    print(f"   {a_:<8}{b_:<30}{c_:<24}{d_:8.1%}")
print(f"   （知识追踪与判据的判错率按 {v['kt_n_decisions']} 个（测试学生，知识点）的判断算；预警 {n} 人；批改 {N_STU} 篇。）")
print(f"   预警的细账：联系 {budget} 人，其中白打扰 {fp} 人；全届挂科 {rb['n_positive']} 人，漏掉 {fn} 人"
      f"（预算 ÷ 挂科人数 = {budget / rb['n_positive']:.1%}，漏的大头是预算不够，不是模型不准）。")

# 各自“还行”吗
ok = {"知识追踪": v["kt_auc"] > 0.7, "掌握判据": v["crit_false_mastery"] < 0.05,
      "挂科预警": v["warn_precision"] > 0.6, "作文批改": v["grade_qwk"] > 0.6}
v["each_ok"] = bool(all(ok.values()))
print("   按各自惯用尺子（AUC>0.7、假掌握<5%、精确率>60%、加权κ>0.6）：" +
      "，".join(f"{k}{'√' if x else '×'}" for k, x in ok.items()))

# ======================================================== 联合概率
def joint(es):
    return 1.0 - math.prod(1.0 - e for e in es)


E_main = [v["kt_state_err"], v["crit_err"], v["warn_err"], v["grade_err"]]
E_wide = [v["kt_state_err"], v["crit_err_fm_only"], v["warn_err_fp_only"], v["grade_err"]]
E_strict = [v["kt_state_err"], v["crit_err"], v["warn_err"], v["grade_err_strict"]]
v["joint_main"] = joint(E_main)
v["joint_wide"] = joint(E_wide)
v["joint_strict"] = joint(E_strict)
v["joint_no_warn"] = joint([E_main[0], E_main[1], E_main[3]])
v["joint_all_correct"] = 1.0 - v["joint_main"]
print("\n==== 一个学生走完整条流水线，至少被判错一次的概率（假设四件事独立）====")
print(f"   主口径：1 −（1−{E_main[0]:.3f}）（1−{E_main[1]:.3f}）（1−{E_main[2]:.3f}）（1−{E_main[3]:.3f}）= {v['joint_main']:.1%}"
      f"（四步全对的只有 {v['joint_all_correct']:.1%}）")
print(f"   宽口径（预警只算白打扰、判据只算假掌握）：{v['joint_wide']:.1%}；"
      f"严口径（批改差一档就算错）：{v['joint_strict']:.1%}；主口径去掉预警：{v['joint_no_warn']:.1%}")
# 一门课里不是只有一次判断：八个知识点各被判一次、三篇作文
v["course_skills"], v["course_essays"] = NSK, 3
p_course = 1.0 - ((1 - v["kt_state_err"]) ** NSK) * ((1 - v["crit_err"]) ** NSK) \
    * (1 - v["warn_err"]) * ((1 - v["grade_err"]) ** v["course_essays"])
v["joint_course"] = p_course
print(f"   再把“一门课里不止一次判断”算进去（{NSK} 个知识点各被追踪、各被判一次掌握，{v['course_essays']} 篇作文各评一次，"
      f"预警一次）：{p_course:.1%}")

# ======================================================== 独立假设：方向量一量
keys = [k for k in kt_err if k in crit_err]
a = np.array([kt_err[k] for k in keys], float)
b = np.array([crit_err[k] for k in keys], float)
v["dep_n"] = len(keys)
v["dep_p_kt"], v["dep_p_crit"] = float(a.mean()), float(b.mean())
v["dep_union_indep"] = 1.0 - (1 - a.mean()) * (1 - b.mean())
v["dep_union_actual"] = float(((a + b) > 0).mean())
v["dep_phi"] = float(np.corrcoef(a, b)[0, 1])
v["dep_p_both_actual"] = float((a * b).mean())
v["dep_p_both_indep"] = float(a.mean() * b.mean())
print(f"\n==== 独立假设的方向：同一批（学生，知识点）上，知识追踪判错与掌握判据判错 ====")
print(f"   两者判错的相关系数 {v['dep_phi']:+.3f}；两者同时判错 实测 {v['dep_p_both_actual']:.2%}，"
      f"独立时应为 {v['dep_p_both_indep']:.2%}；至少错一个 实测 {v['dep_union_actual']:.2%}，独立假设给 "
      f"{v['dep_union_indep']:.2%}")
# 同一个学生的跨知识点相关：一个学生在不同知识点上的知识追踪判错，是否扎堆
by_stu = {}
for (i, s), e in kt_err.items():
    by_stu.setdefault(i, []).append(e)
multi = [x for x in by_stu.values() if len(x) >= 2]
k_each = np.array([np.mean(x) for x in multi])
v["dep_stu_var_ratio"] = float(k_each.var() / max(v["kt_state_err"] * (1 - v["kt_state_err"]) / np.mean([len(x) for x in multi]), 1e-9))
print(f"   同一个学生跨知识点：每人判错率的方差是“各知识点独立”时的 {v['dep_stu_var_ratio']:.2f} 倍"
      f"（> 1 说明错误在人身上扎堆）")

# ================================================================ 结论、推翻、断言
print("\n==== 原本打算写什么、实测是什么、所以改成怎么写 ====")
print(f"[打算 1] 各自“还行”：{'成立' if v['each_ok'] else '不成立'}——" +
      "，".join(f"{k}{'√' if x else '×'}" for k, x in ok.items()) + "。")
print(f"[打算 2] 联合起来至少错一次 {v['joint_main']:.1%}（宽 {v['joint_wide']:.1%}、严 {v['joint_strict']:.1%}）；"
      f"“四成以上”在主口径{'成立' if v['joint_main'] > 0.4 else '不成立'}。"
      f"其中预警一项贡献最大（判错率 {v['warn_err']:.1%}），去掉预警只剩 {v['joint_no_warn']:.1%}——"
      f"而预警的错主要是漏，漏主要是预算不够。所以**联合错误率的大头不是哪个模型不好，是预算与流程**。")
if v["dep_union_actual"] < v["dep_union_indep"]:
    print(f"[打算 3：被推翻] 原本打算写“独立假设不真，真实只会更糟”。实测：两个环节的判错正相关"
          f"（相关系数 {v['dep_phi']:+.3f}），**错误扎堆在同一批人身上，至少错一个的人反而比独立假设少**"
          f"（实测 {v['dep_union_actual']:.2%} 对独立假设 {v['dep_union_indep']:.2%}）。"
          f"所以改成：独立假设**不是保守的估计**——错误是否扎堆决定它给高了还是给低了；"
          f"这一对上它给高了 {(v['dep_union_indep'] - v['dep_union_actual']) * 100:.1f} 个百分点，量级不变。"
          f"扎堆的另一面是：**被判错的人更少，但同一批边缘学生在每个环节都吃亏**，两个环节同时判错的比例"
          f"实测 {v['dep_p_both_actual']:.2%}，是独立时的 {v['dep_p_both_actual'] / v['dep_p_both_indep']:.1f} 倍。"
          f"所以“真实只会更糟”这句话**不能写**；能写的是：一门课里判断很多次，"
          f"即使每次错率不高，至少错一次几乎是必然（上面算到 {v['joint_course']:.1%}），而且错误会集中到同一批学生身上。")
else:
    print(f"[打算 3：保住] 两个环节判错的相关系数 {v['dep_phi']:+.3f}，至少错一个 实测 {v['dep_union_actual']:.2%} "
          f"高于独立假设 {v['dep_union_indep']:.2%}。")

assert v["each_ok"], "四个指标各自按惯用尺子都还行"
assert v["joint_main"] > 0.4, "联合起来至少错一次在四成以上"
assert v["joint_wide"] < v["joint_main"] < v["joint_course"] <= 1.0
assert v["joint_main"] > max(E_main), "联合错误率高于任何单项"
assert v["joint_strict"] > v["joint_main"], "严口径更高"
assert v["kt_auc"] > 0.7 and v["warn_precision"] > 0.6
assert budget / rb["n_positive"] < 0.5, "预警的预算远小于挂科人数"

print("\n这个算例回答不了什么：它不是问渠平台的验收结果——全部是合成班级、合成作文、合成届别，"
      "不含问渠的任何运营数字；“判错”的四条定义是我们定的，换一条定义联合概率就变（宽、严两口径给了范围）；"
      "四件事用的学生其实不是同一批真人（预警与批改的数据与知识追踪的班级没有逐人对应），"
      "所以独立假设在这里近似成立，只有知识追踪与掌握判据两件事在同一批（学生，知识点）上，方向只能在这一对上量；"
      "没有量被判错之后的**后果**——有的错无关痛痒，有的错决定一个学生的路径，一个概率把它们混在一起；"
      "也没有量人工复核能把联合错误率降到多少，这才是平台上真正的设计问题。")

out(**v)
