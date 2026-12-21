"""算例 32.5.1：暴露度不等于替代（32.5 节）。

一件事：**从"这个岗位有六成任务能被自动化"到"这个岗位会少六成人"，中间还缺四条假设；
而这四条每一条都足以把结论翻过来。**

本章口径第六条：不印任何"多少岗位会消失"的数。本算例因此**不预测任何岗位**，
它只做一件可做的事——**把那四条假设摆出来，并量出每一条各值多少**。

四条假设（都写在 `_ch32.displacement` 里）：
  1. **可分离性**：这项任务能不能真的从岗位里切出去单独交给机器；
  2. **质量门槛**：机器现在的水平够不够得着这项任务的要求；
  3. **需求弹性**：成本降了，这件事会不会有人做得更多（取 0 就是"需求不变"——
     这是最常被默认、也最可疑的一条）；
  4. **组织摩擦**：流程、合规、培训让这件事推不动的那一部分。

本算例全部用合成岗位。真实的任务构成、可分离性与质量门槛都要靠实地调查，
本书没有这样的数据，也不去估。
"""
import numpy as np

from _ch32 import displacement, exposure, make_occupation
from bookout import out

SEEDS = (0, 1, 2, 3, 4, 5, 6, 7)
v = {"n_occupations": len(SEEDS)}

occs = [make_occupation(s) for s in SEEDS]
exps = np.array([exposure(o) for o in occs])
v["n_tasks"] = occs[0]["n_tasks"]
v["exposure_mean"] = float(exps.mean())
v["exposure_min"] = float(exps.min())
v["exposure_max"] = float(exps.max())

print(f"{v['n_occupations']} 个合成岗位，每个 {v['n_tasks']} 项任务。")
print(f"**暴露度**（能被自动化的任务占工时的比例）平均 {v['exposure_mean']:.1%}，"
      f"区间 {v['exposure_min']:.1%}—{v['exposure_max']:.1%}。")
print("  到此为止，这个数是**可算的**：它只用到任务构成与"
      "“这项任务能不能被自动化”两样。下面每往前走一步，都要新加一条假设。")

# ================================================================ 一、四条假设，一条一条加上去
print("\n【四条假设，一条一条加上去（八个岗位取平均）】")
steps = [
    ("只看暴露度（什么假设都不加）", dict(sep_thr=0.0, quality_thr=1.0,
                                          demand_elasticity=0.0, friction=0.0)),
    ("＋ 可分离性：切不出去的不算", dict(sep_thr=0.5, quality_thr=1.0,
                                        demand_elasticity=0.0, friction=0.0)),
    ("＋ 质量门槛：够不着的不算", dict(sep_thr=0.5, quality_thr=0.5,
                                      demand_elasticity=0.0, friction=0.0)),
    ("＋ 组织摩擦：推不动的那一部分", dict(sep_thr=0.5, quality_thr=0.5,
                                          demand_elasticity=0.0, friction=0.35)),
    ("＋ 需求弹性：成本降了有人做得更多", dict(sep_thr=0.5, quality_thr=0.5,
                                              demand_elasticity=0.6, friction=0.35)),
]
print("加到第几条                              省下的工时      折成岗位变化")
prev = None
for i, (name, kw) in enumerate(steps):
    r = [displacement(o, **kw) for o in occs]
    saved = float(np.mean([x["after_friction"] - x["demand_rebound"] for x in r]))
    pct = float(np.mean([x["jobs_change_pct"] for x in r]))
    v[f"step{i}_saved"] = saved
    v[f"step{i}_jobs_pct"] = pct
    print(f"{name:<36}{saved:12.3f}{pct:16.1f}%")
    prev = pct
v["step_drop_total"] = v["step0_jobs_pct"] - v["step4_jobs_pct"]
v["step_ratio"] = abs(v["step0_jobs_pct"]) / max(abs(v["step4_jobs_pct"]), 1e-9)
print(f"\n从“只看暴露度”走到“四条都加上”，这个数从 {v['step0_jobs_pct']:.1f}% 变成 "
      f"{v['step4_jobs_pct']:.1f}%——**差 {v['step_ratio']:.1f} 倍**。")
print("  四条假设没有一条是可以略去的；而它们每一条在真实世界里都要靠调查才知道取多少。")
assert v["step_ratio"] > 2.0, "四条假设加完应当把结论改变一个量级左右"

# ================================================================ 二、单看需求弹性这一条
print("\n【单看需求弹性这一条：它能把结论从“少人”翻成“不少反增”】")
print("  需求弹性    折成岗位变化")
flip = None
for e in (0.0, 0.3, 0.6, 0.9, 1.2, 1.5):
    pct = float(np.mean([displacement(o, sep_thr=0.5, quality_thr=0.5,
                                      demand_elasticity=e, friction=0.35)["jobs_change_pct"]
                         for o in occs]))
    v[f"elast_{int(round(e * 10)):02d}"] = pct
    if flip is None and pct >= 0:
        flip = e
    print(f"{e:10.1f}{pct:16.1f}%")
v["elast_flip"] = float(flip) if flip is not None else float("nan")
print(f"\n弹性取到 {v['elast_flip']:.1f} 时，岗位变化由负转正。")
print("  **而需求弹性恰恰是最难测、也最常被默认成 0 的那一条。** "
      "默认它为 0，等于默认“这件事的总量不会因为变便宜而变多”——"
      "这在历史上常常不成立，但在哪些行业成立、哪些不成立，本书没有数据，不下断言。")

# ================================================================ 三、同样的暴露度，不同的结局
print("\n【同样的暴露度，结局可以完全不同】")
# 挑暴露度最接近的两个岗位，给它们两组不同但都讲得通的假设
order = np.argsort(exps)
i1, i2 = int(order[len(order) // 2]), int(order[len(order) // 2 + 1])
v["pair_exposure_1"] = float(exps[i1])
v["pair_exposure_2"] = float(exps[i2])
cases = {
    "乐观一组（切得出去、质量够、摩擦小、需求涨）":
        dict(sep_thr=0.3, quality_thr=0.7, demand_elasticity=0.9, friction=0.15),
    "悲观一组（切得出去、质量够、摩擦小、需求不变）":
        dict(sep_thr=0.3, quality_thr=0.7, demand_elasticity=0.0, friction=0.15),
    "审慎一组（切不太出去、质量差口气、摩擦大）":
        dict(sep_thr=0.7, quality_thr=0.35, demand_elasticity=0.3, friction=0.55),
}
print(f"两个暴露度几乎一样的岗位（{v['pair_exposure_1']:.1%} 与 {v['pair_exposure_2']:.1%}）：")
print("假设组                                              岗位变化")
for name, kw in cases.items():
    a = displacement(occs[i1], **kw)["jobs_change_pct"]
    b = displacement(occs[i2], **kw)["jobs_change_pct"]
    key = {"乐观": "opt", "悲观": "pes", "审慎": "cau"}[name[:2]]
    v[f"case_{key}_1"] = float(a)
    v[f"case_{key}_2"] = float(b)
    print(f"{name:<44}{a:8.1f}% / {b:8.1f}%")
v["case_span"] = max(v["case_opt_1"], v["case_pes_1"], v["case_cau_1"]) - \
    min(v["case_opt_1"], v["case_pes_1"], v["case_cau_1"])
print(f"\n同一个岗位，三组都讲得通的假设，结论横跨 {v['case_span']:.1f} 个百分点。")
assert v["case_span"] > 10.0, "不同假设应当给出明显不同的结论"

# ================================================================ 四、这一节的处方
print("\n【所以这一节的处方】")
print("看到一个“某职业暴露度 X%”的数，该问的不是“准不准”，而是这四句：")
print("  1. 这些任务**切得出去**吗（能单独交给机器，还是和别的任务缠在一起）？")
print("  2. 机器现在**够得着**这些任务的质量要求吗（够不着的那部分，暴露度算进去了）？")
print("  3. 成本降了，这件事会不会**有人做得更多**（需求弹性是不是真的为 0）？")
print("  4. 组织上**推得动**吗（流程、合规、培训要多久）？")
print("四句都没答，那个暴露度就只是一个上界，离“会少多少人”还隔着四层。")

print("\n**这个算例回答不了什么**：它用的是合成岗位，任务构成、可分离性、质量门槛"
      "全是抽出来的；它**没有、也不打算**给出任何真实职业的数。"
      "四条假设的取值在真实世界里要靠实地调查，本书没有这样的数据。"
      "它也没有算第五层——**被替代的人去了哪里**，那是另一个问题，"
      "而且它比前四层更难回答。")

out(**v)
