"""29.5 节的图：联合验收——四个环节各自“还行”，合起来一个学生至少被判错一次的概率（算例 29.5.1）。

图 29.5.1：
(a) 四个环节各自的头条指标（按各自惯用的尺子都达标），以及同一个环节“判错”的比例（判错的定义在算例里先写死）。
(b) 合起来：一个学生走完整条流水线至少被判错一次的概率——主口径、宽口径、严口径三根柱，
    再加“一门课里不止判断一次”（8 个知识点各追踪、各判一次掌握，3 篇作文各评一次，预警一次）那一根。
全部数字取自算例 29.5.1（本文件把它整个跑一遍再取 v）：合成班级、合成届别、合成作文，不含问渠的任何运营数字。
四件事互相独立是近似假设：算例在知识追踪与掌握判据这一对上量过，错误略有扎堆（相关 +0.20），
独立假设在这一对上给高了约 2.5 个百分点——所以“真实只会更糟”这句话不能写。
"""
import contextlib
import io
import runpy
from pathlib import Path

import bookout
from bookout import COLORS, T, figure, style

plt = style()
C = COLORS

v = {}
_saved = bookout.out
bookout.out = lambda **kw: v.update(kw)
with contextlib.redirect_stdout(io.StringIO()):
    runpy.run_path(str(Path(__file__).with_name("ex29_7.py")))
bookout.out = _saved

fig, (a, b) = plt.subplots(1, 2, figsize=(11.8, 4.7), gridspec_kw={"width_ratios": [1.12, 1]})

# ---------------- (a)
stages = [
    (T("知识追踪", "knowledge tracing"), T(f"AUC {v['kt_auc']:.3f}（按学生划分）", f"AUC {v['kt_auc']:.3f} (by student)"), v["kt_state_err"], T("会/不会判反", "mastery state wrong")),
    (T("掌握判据", "mastery rule"), T(f"连对 {v['n_run']} 题：假掌握 {v['crit_false_mastery']:.1%}", f"{v['n_run']} in a row: false mastery {v['crit_false_mastery']:.1%}"), v["crit_err"], T("假掌握或假未掌握", "false mastery or false non-mastery")),
    (T("挂科预警", "failure warning"), T(f"第 {v['week']} 周、预算 {v['frac']:.0%}：精确 {v['warn_precision']:.1%}", f"week {v['week']}, budget {v['frac']:.0%}: precision {v['warn_precision']:.1%}"), v["warn_err"], T("漏（该联系没联系）或扰", "missed or needlessly contacted")),
    (T("作文批改", "essay grading"), T(f"人机加权 κ {v['grade_qwk']:.3f}（人人 {v['grade_qwk_hh']:.3f}）", f"human-machine kappa {v['grade_qwk']:.3f} (human-human {v['grade_qwk_hh']:.3f})"), v["grade_err"], T("与人类相差两档以上", "two or more levels from humans")),
]
y = list(range(len(stages)))[::-1]
for yi, (nm, head, err, defin) in zip(y, stages):
    a.barh(yi, err * 100, height=0.52, color=C["accent"])
    a.text(err * 100 + 0.6, yi, f"{err:.1%}", va="center", fontsize=9.4, color=C["ink"], fontweight="bold")
    a.text(-0.8, yi + 0.12, nm, ha="right", va="center", fontsize=9.4, color=C["ink"], fontweight="bold")
    a.text(-0.8, yi - 0.19, head + T("  达标", "  pass"), ha="right", va="center", fontsize=7.4, color=C["y"])
    a.text(0.8, yi - 0.42, defin, ha="left", va="center", fontsize=7.2, color=C["muted"])
a.set_yticks([])
a.set_xlim(0, 34)
a.set_ylim(-0.7, len(stages) - 0.4)
a.set_xlabel(T("这个环节“判错”的比例（%）", "share of judgements that are wrong at this stage (%)"))
a.set_title(T("(a) 每个环节按自己的尺子都达标，各自仍有一部分判错", "(a) each stage passes its own ruler, yet gets some wrong"), fontsize=9.8)
a.grid(axis="x", alpha=0.25, lw=0.5)
a.set_axisbelow(True)
for s_ in ("left",):
    a.spines[s_].set_visible(False)
a.annotate(T(f"预警：联系 {v['warn_budget']} 人，白打扰 {v['warn_wasted']}；\n挂科 {v['warn_n_fail']} 人，漏 {v['warn_missed']}\n（预算 ÷ 挂科人数 = {v['warn_budget'] / v['warn_n_fail']:.1%}）",
             f"warning: {v['warn_budget']} contacted, {v['warn_wasted']} needlessly;\n{v['warn_n_fail']} fail, {v['warn_missed']} missed\n(budget / failures = {v['warn_budget'] / v['warn_n_fail']:.1%})"),
           (v["warn_err"] * 100, y[2]), xytext=(0.5, 0.47), textcoords="axes fraction", fontsize=7.8, color=C["ink"],
           arrowprops=dict(arrowstyle="-", color=C["ink"], lw=0.6), bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=2.5))
a.margins(y=0)
a.spines["left"].set_visible(False)

# ---------------- (b)
bars = [(T("主口径", "main"), v["joint_main"], C["x"]),
        (T("宽口径\n预警只算白打扰\n判据只算假掌握", "lenient\n(false alarms,\nfalse mastery only)"), v["joint_wide"], C["x"]),
        (T("严口径\n批改差一档就算错", "strict\n(one level\noff counts)"), v["joint_strict"], C["x"]),
        (T(f"一门课里判断多次\n{v['course_skills']} 个知识点各判一次\n{v['course_essays']} 篇作文 + 1 次预警", f"many judgements\nin one course\n({v['course_skills']} skills, {v['course_essays']} essays,\n1 warning)"), v["joint_course"], "#7f1d1d")]
for i, (nm, val, col) in enumerate(bars):
    b.bar(i + (0.35 if i == 3 else 0), val * 100, width=0.62, color=col, alpha=1.0 if i in (0, 3) else 0.62)
    b.text(i + (0.35 if i == 3 else 0), val * 100 + 1.4, f"{val:.1%}", ha="center", fontsize=10, color=C["ink"], fontweight="bold")
b.axhline(50, color=C["ink"], lw=0.8, ls=":")
b.axvline(2.67, color=C["muted"], lw=0.8, ls="--")
b.set_xticks([0, 1, 2, 3.35])
b.set_xticklabels([x[0] for x in bars], fontsize=7.4)
b.set_ylim(0, 108)
b.set_xlim(-0.55, 3.85)
b.set_ylabel(T("一个学生至少被判错一次的概率（%）", "P(a student is wrong at least once) (%)"))
b.set_title(T("(b) 合起来：一个学生走完流水线，至少被判错一次", "(b) together: wrong at least once"), fontsize=9.8)
b.text(-0.45, 99, T(f"四个环节判错率\n{v['kt_state_err']:.1%}、{v['crit_err']:.1%}、{v['warn_err']:.1%}、{v['grade_err']:.1%}\n四步全对的只有 {v['joint_all_correct']:.1%}\n去掉预警仍有 {v['joint_no_warn']:.1%}",
                  f"stage error rates\n{v['kt_state_err']:.1%}, {v['crit_err']:.1%}, {v['warn_err']:.1%}, {v['grade_err']:.1%}\nall four right: only {v['joint_all_correct']:.1%}\nwithout the warning: {v['joint_no_warn']:.1%}"),
       fontsize=7.6, color=C["ink"], va="top", ha="left", bbox=dict(fc="white", ec=C["muted"], lw=0.5, alpha=0.93, pad=2.5))
b.grid(axis="y", alpha=0.25, lw=0.5)
b.set_axisbelow(True)
fig.text(0.5, -0.035, T(f"规模：一门课 {v['n_students']} 个合成学生 × {v['seq_len']} 题 × 8 个知识点，预警一届 {v['n_students']} 人，批改 {v['n_students']} 篇；\n四件事按独立相乘，知识追踪与判据一对上量得相关 +{v['dep_phi']:.2f}（独立给高了约 {100 * (v['dep_union_indep'] - v['dep_union_actual']):.1f} 个点）。不是问渠平台的验收结果。",
                       f"Scale: {v['n_students']} synthetic students x {v['seq_len']} items x 8 skills, {v['n_students']} students in the warning cohort, {v['n_students']} essays;\nfour stages multiplied as independent; "
                       f"on the one pair measured, correlation +{v['dep_phi']:.2f} (independence overstates by about {100 * (v['dep_union_indep'] - v['dep_union_actual']):.1f} points). Not WenQuest's acceptance result."),
         ha="center", fontsize=7.2, color=C["muted"], wrap=True)
fig.tight_layout()
figure(fig, "fig29_6_1")
