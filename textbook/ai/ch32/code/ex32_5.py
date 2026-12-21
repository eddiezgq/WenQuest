"""算例 32.3.1：判据决定答案（32.3 节）。

本算例**不回答“通用人工智能到了没有”**，也不给任何时间。它只做一件可算的事：
**同一组能力数据，用不同的“可操作判据”各判一次，看结论分不分叉、在哪里分叉。**

【先写下打算证明什么（跑之前写的）】
  P1  在同一个合成的能力剖面上，不同判据**会给出不同的结论**（有的判“是”，有的判“否”）。
  P2  沿同一个能力轴往上扫，各条判据**不在同一个点翻转**；翻转点的跨度超过 1 个单位（对应 e≈2.7 倍的水平差）。
  P3  这种分叉**不是因为我拟的那几条判据的门槛定得随意**：只用“能核到出处的两条定义”（Legg–Hutter、Chollet），
      它们之间就已经分叉。——这一条我心里没底，所以要专门去验。
  跑出来不一样就改结论不改数。

【哪些定义做成了判据，哪些没有（资料卡 D 节）】
  做成判据的只有两条，因为它们**自己带了可测的办法**：
    * Legg 与 Hutter 2007：形式化度量 Υ（对一族环境按复杂度加权的期望回报）；作者写明 Kolmogorov 复杂度不可计算；
    * Chollet 2019：技能获取效率 + 配套基准 ARC。
  **没有做成判据的**，只在下面列名字与出处：
    * OpenAI Charter —— 描述性定义，“多数有经济价值的工作上胜过人”，没有门槛，没有测法；
    * Morris 等 2023 —— 分级框架（作者自己写 we do not propose a benchmark），各级怎么测要别处另定；
    * Bubeck 等 2023 —— 作者自己写这个定义没有给出测量办法；
    * ISO/IEC 22989 术语条 —— “广泛任务上表现令人满意”，没有门槛数。
  不做的原因：**要把它们变成判据，门槛和测法都得由本书来补，那样判出来的就是“本书的看法”，不是“那条定义的结论”**。
  另外补了四条**本书为了演示而拟的**判据（B1—B4），**不是任何人的定义**。

【口径】能力剖面是**合成**的：100 类任务，每类有复杂度、经济权重、是否“新题”；agent 与人的水平差由
  一个能力轴 a（对数比值，a=0 是“平均与人持平”）、一个偏科度 j、一个新题短板 novel_gap 决定。
  **轴上的数没有时间含义**：本算例不把能力轴换算成任何年份。
"""
import math

import numpy as np

from bookout import out
from future_facts import AGI_DEFINITIONS
from _ch32 import evaluate_criteria, profile_sweep

v = {}

# ---------------------------------------------------------------- 一、核得到出处的定义：哪些做、哪些不做
print("【六条有出处的定义，哪些能做成判据】")
LISTED = [
    ("legg_hutter_2007", "做成判据 C1", "自带形式化度量，作者写明 K 不可计算，只能近似"),
    ("chollet_2019", "做成判据 C2", "自带配套基准（ARC）"),
    ("openai_charter", "只列名", "描述性定义，无可测判据"),
    ("morris_2023", "只列名", "分级框架，作者写明不提供基准"),
    ("bubeck_2023", "只列名", "作者写明没有给出测量办法"),
    ("iso_22989", "只列名", "术语条，没有门槛数"),
]
for key, act, why in LISTED:
    src = AGI_DEFINITIONS[key]["source"]
    print(f"  {act:<8}{src[:58]:<60}{why}")
v["n_defs_listed"] = len(LISTED)
v["n_defs_made_criteria"] = sum(1 for x in LISTED if x[1].startswith("做成"))
assert v["n_defs_made_criteria"] == 2

# ---------------------------------------------------------------- 二、合成的能力剖面
N_CLASS = 100


def make_profile(seed=0, a=0.0, j=0.5, novel_gap=0.5, novel_share=0.3, w_base=2.0):
    g = np.random.default_rng(seed + 3201)
    c = np.sort(g.integers(1, 7, N_CLASS))                    # 复杂度 1..6（K 的代用品，**本书的选择**）
    g.shuffle(c)
    p = {
        "seed": seed, "w_base": float(w_base), "a": float(a), "j": float(j), "novel_gap": float(novel_gap),
        "c": c, "z": g.normal(0, 1, N_CLASS),
        "novel": g.random(N_CLASS) < novel_share,
        "econ": g.dirichlet(np.full(N_CLASS, 0.8)),
        "horizon": 1.0 * 2.0 ** c * np.exp(g.normal(0, 0.3, N_CLASS)),   # 每类任务的典型时长（小时）：1、2、4…64 小时
    }
    return p


def ratio(p):
    """agent 在每一类任务上的水平 ÷ 人的水平。越复杂越吃亏、新题再扣一块、偏科度放大类间差。"""
    x = p["a"] + p["j"] * p["z"] - 0.5 * (p["c"] - 3.5) - p["novel_gap"] * p["novel"]
    return np.exp(x)


def autonomy_hours(p):
    r = ratio(p) >= 1.0
    return float(np.percentile(p["horizon"][r], 75)) if r.any() else 0.0


# 判据 ---------------------------------------------------------------
def c1_legg_hutter(p, thr=0.5):
    """Υ 的有限近似：权重 2^(-复杂度)（K 的代用品）；每类的回报 V = r/(1+r)（与人持平为 0.5）；
    判据：Υ_agent ≥ Υ_人（=0.5）。**“与人持平”这个门槛是本书补的，论文只给度量，没给门槛。**"""
    w = p["w_base"] ** (-p["c"].astype(float))
    w = w / w.sum()
    r = ratio(p)
    return float((w * r / (1 + r)).sum()) >= thr


def c2_chollet(p):
    """只看“新题”：新题类上 agent 的中位水平 ≥ 人。**这是对 ARC 思路的一个操作化，不是 ARC 的得分。**"""
    return float(np.median(ratio(p)[p["novel"]])) >= 1.0


def make_b1(share=0.8):
    return lambda p: float((ratio(p) >= 1.0).mean()) >= share


def make_b2(share=0.5):
    return lambda p: float(p["econ"][ratio(p) >= 1.0].sum()) >= share


def make_b3(hours=8.0):
    return lambda p: autonomy_hours(p) >= hours


def make_b4(floor=0.5):
    return lambda p: float(np.percentile(ratio(p), 10)) >= floor


CRIT = {
    "C1 Legg–Hutter 近似": c1_legg_hutter,
    "C2 Chollet·新题": c2_chollet,
    "B1 覆盖(≥80%类持平)": make_b1(0.8),
    "B2 经济权重(≥50%)": make_b2(0.5),
    "B3 自主(≥8小时)": make_b3(8.0),
    "B4 无短板(最差10%≥0.5)": make_b4(0.5),
}
v["n_criteria"] = len(CRIT)
v["n_book_made"] = sum(1 for k in CRIT if k.startswith("B"))
print(f"\n最后做成判据的：{v['n_criteria']} 条——2 条来自有出处的定义（C1、C2），{v['n_book_made']} 条是**本书为了演示而拟的**（B1—B4，"
      "**不是谁的定义**，门槛是我定的）。")

# ---------------------------------------------------------------- 三、同一个剖面各判一次
print("\n【同一个能力轴位置 a=0（平均与人持平），三种不同的剖面各判一次】")
archetypes = {"均衡型(偏科小、新题短板小)": dict(j=0.3, novel_gap=0.3),
              "偏科型(类间差大)": dict(j=1.5, novel_gap=0.3),
              "新题弱型(新题短板大)": dict(j=0.3, novel_gap=1.5)}
print(f"{'剖面':<28}" + "".join(f"{k[:2]:>6}" for k in CRIT) + "   几条判“是”")
splits = []
for name, kw in archetypes.items():
    p = make_profile(0, a=0.0, **kw)
    r = evaluate_criteria(p, CRIT)
    splits.append(r["split"])
    print(f"{name:<28}" + "".join(f"{'是' if r['verdicts'][k] else '否':>6}" for k in CRIT)
          + f"   {r['n_yes']}/{r['n_total']}  {'一致' if r['agree'] else '分歧'}")
v["arch_split_max"] = float(max(splits))
v["arch_n_disagree"] = int(sum(1 for s in splits if s > 0))
print(f"三个剖面里 {v['arch_n_disagree']} 个出现分歧。（列名只取前两个字：C1 C2 B1…B4。）")

# ---------------------------------------------------------------- 四、沿能力轴扫：各条判据在哪一档翻
AXIS = [round(x, 2) for x in np.arange(-4.0, 4.01, 0.25)]


def flips(base):
    sw = profile_sweep(CRIT, "a", AXIS, base)
    out_ = {}
    for k in CRIT:
        first = next((s["a"] for s in sw if s["verdicts"][k]), None)
        out_[k] = first
    return sw, out_


base = make_profile(0, a=0.0, j=0.5, novel_gap=0.5)
sw, fl = flips(base)
print("\n【沿能力轴 a 从 -4 扫到 +4（步长 0.25），各条判据第一次判“是”的位置】")
print("（a 是对数比值：每 +1 约等于水平高 2.7 倍；**没有时间含义**）")
for k, a in fl.items():
    print(f"  {k:<26}{'a = %+.2f' % a if a is not None else '扫不到'}")
vals = [a for a in fl.values() if a is not None]
v["flip_min"], v["flip_max"] = float(min(vals)), float(max(vals))
v["flip_span"] = float(max(vals) - min(vals))
v["flip_span_factor"] = float(math.exp(v["flip_span"]))
print(f"\n最早翻的在 a={v['flip_min']:+.2f}，最晚翻的在 a={v['flip_max']:+.2f}，**相差 {v['flip_span']:.2f} 个单位**"
      f"（水平差约 {v['flip_span_factor']:.1f} 倍）。")
dis = [s["a"] for s in sw if not s["agree"]]
v["n_axis_pts"] = len(AXIS)
v["n_axis_disagree"] = len(dis)
v["axis_disagree_share"] = len(dis) / len(AXIS)
print(f"扫过的 {len(AXIS)} 个点里，判据**意见不一**的有 {len(dis)} 个（{v['axis_disagree_share']:.0%}），"
      f"从 a={min(dis):+.2f} 到 a={max(dis):+.2f}。")
v["c1_flip"] = float(fl["C1 Legg–Hutter 近似"]) if fl["C1 Legg–Hutter 近似"] is not None else float("nan")
v["c2_flip"] = float(fl["C2 Chollet·新题"]) if fl["C2 Chollet·新题"] is not None else float("nan")
v["c1c2_gap"] = abs(v["c1_flip"] - v["c2_flip"])
print(f"只看**有出处的两条**：C1 在 a={v['c1_flip']:+.2f} 翻，C2 在 a={v['c2_flip']:+.2f} 翻，差 {v['c1c2_gap']:.2f} 个单位。")

# ---------------------------------------------------------------- 五、换一批合成剖面，这个结论稳不稳
print("\n【换 200 个随机合成剖面（种子、偏科度 0.2—1.5、新题短板 0—1.5 都在变），分叉还在吗】")
g = np.random.default_rng(32005)
spans, c1c2, firsts, lasts = [], [], [], []
notfound = 0
names = list(CRIT)
for i in range(200):
    p = make_profile(100 + i, a=0.0, j=float(g.uniform(0.2, 1.5)), novel_gap=float(g.uniform(0.0, 1.5)))
    _, f = flips(p)
    nf = [k for k, x in f.items() if x is None]
    notfound += len(nf)
    vv = {k: x for k, x in f.items() if x is not None}                    # 扫不到的不进跨度，单独数
    spans.append(max(vv.values()) - min(vv.values()))
    if names[0] in vv and names[1] in vv:
        c1c2.append(abs(vv[names[0]] - vv[names[1]]))
    firsts.append(min(vv, key=vv.get))
    lasts.append(max(vv, key=vv.get))
spans = np.array(spans)
c1c2 = np.array(c1c2)
v["rob_span_median"] = float(np.median(spans))
v["rob_span_p10"] = float(np.percentile(spans, 10))
v["rob_span_p90"] = float(np.percentile(spans, 90))
v["rob_share_span_gt1"] = float((spans > 1.0).mean())
v["rob_c1c2_median"] = float(np.median(c1c2))
v["rob_c1c2_share_gt05"] = float((c1c2 > 0.5).mean())
v["rob_c1c2_share_eq0"] = float((c1c2 < 1e-9).mean())
v["rob_notfound"] = int(notfound)
print(f"（6 条判据 × 200 个剖面里，在 a∈[-4,4] 内扫不到翻转点的有 {notfound} 个，不进跨度。）")
print(f"翻转点跨度：中位 {v['rob_span_median']:.2f}，10%—90% 分位 {v['rob_span_p10']:.2f}—{v['rob_span_p90']:.2f}；"
      f"跨度大于 1 的占 {v['rob_share_span_gt1']:.0%}。")
print(f"只看 C1 与 C2：差的中位数 {v['rob_c1c2_median']:.2f}；差超过 0.5 的占 {v['rob_c1c2_share_gt05']:.0%}；"
      f"两条同点翻转的占 {v['rob_c1c2_share_eq0']:.0%}。")
from collections import Counter
fc, lc = Counter(firsts), Counter(lasts)
v["first_mode"], v["last_mode"] = fc.most_common(1)[0][0], lc.most_common(1)[0][0]
print(f"最先翻的最常是：{v['first_mode']}（{fc.most_common(1)[0][1]}/200）；最后翻的最常是：{v['last_mode']}（{lc.most_common(1)[0][1]}/200）。")
print("  **但“谁先谁后”依赖我怎么造这个合成世界**（例如新题短板、复杂度怎么拖水平）——"
      "能说的只是：翻转点普遍不重合；说不了“真实的 agent 会先过哪一条”。")

# ---------------------------------------------------------------- 六、门槛是我定的：挪一挪，跨度变多少
print("\n【我自己拟的门槛挪一挪，翻转点动多少】（用上面的基准剖面）")
def flip_of(f):
    sw2 = profile_sweep({"x": f}, "a", AXIS, base)
    return next((s["a"] for s in sw2 if s["verdicts"]["x"]), float('nan'))
shifts = {}
for label, mk, vals_ in (("B1 覆盖门槛", make_b1, (0.5, 0.8, 0.95)),
                         ("B2 经济权重门槛", make_b2, (0.3, 0.5, 0.8)),
                         ("B3 自主小时", make_b3, (2.0, 8.0, 32.0)),
                         ("B4 最差10%下限", make_b4, (0.2, 0.5, 1.0))):
    fs = [flip_of(mk(x)) for x in vals_]
    shifts[label] = float(np.nanmax(fs) - np.nanmin(fs))
    print(f"  {label:<14}{str(vals_):<20}翻转点 {['%+.2f' % f for f in fs]}，挪动 {shifts[label]:.2f}（nan＝扫不到）")
v["thr_shift_max"] = float(max(shifts.values()))
v["thr_shift_min"] = float(min(shifts.values()))
print(f"  我拟的四条判据，门槛在“讲得通”的范围内挪一挪，翻转点能挪 {v['thr_shift_min']:.2f}—{v['thr_shift_max']:.2f} 个单位，"
      f"与判据之间的跨度（{v['flip_span']:.2f}）同量级。**所以 B 类判据之间的分叉，有一部分是我自己的门槛造成的**；"
      "C1 与 C2 的门槛都取“与人持平”，没有可拧的门槛旋钮，但它们仍受“怎么操作化”的影响（见下一段）。")

# C1、C2 的操作化方式换一换
print("\n【C1、C2 的操作化方式换一换：复杂度权重的底、“新题”占多大比例】")
gaps = []
for wb in (1.5, 2.0, 3.0):
    for ns in (0.15, 0.3, 0.5):
        pp = make_profile(0, a=0.0, j=0.5, novel_gap=0.5, novel_share=ns, w_base=wb)
        _, ff = flips(pp)
        f1, f2 = ff["C1 Legg–Hutter 近似"], ff["C2 Chollet·新题"]
        gaps.append(abs(f1 - f2) if f1 is not None and f2 is not None else float("nan"))
        print(f"  权重底 {wb}，新题占 {ns:.0%}：C1 翻在 {f1}，C2 翻在 {f2}")
v["c1c2_gap_min"] = float(np.nanmin(gaps))
v["c1c2_gap_max"] = float(np.nanmax(gaps))
print(f"  九种操作化下 C1 与 C2 的差在 {v['c1c2_gap_min']:.2f}—{v['c1c2_gap_max']:.2f} 个单位。")

# ---------------------------------------------------------------- 七、原本打算 / 实测
print("\n【原本打算写的 / 实测 / 所以改成怎么写】")
print(f"P1  原本打算：同一剖面会有分歧。实测：三个剖面里 {v['arch_n_disagree']} 个有分歧。"
      f"{'**站住了。**' if v['arch_n_disagree'] > 0 else '**被推翻了。**'}")
print(f"P2  原本打算：翻转点跨度超过 1 个单位。实测：基准剖面跨度 {v['flip_span']:.2f}；200 个随机剖面里跨度大于 1 的占 {v['rob_share_span_gt1']:.0%}。"
      f"{'**站住了**（在这个合成世界里）。' if v['flip_span'] > 1.0 else '**被推翻**：跨度没到 1。'}")
p3_ok = v["rob_c1c2_share_gt05"] > 0.5
print(f"P3  原本打算：只看有出处的两条，它们之间也分叉。实测：差超过 0.5 的占 {v['rob_c1c2_share_gt05']:.0%}，"
      f"两条同点翻转的占 {v['rob_c1c2_share_eq0']:.0%}。"
      + ("**站住了**——但这两条的“分叉”大小取决于我怎么把它们做成可算的形式（复杂度的代用品、“新题”的比例），"
         "要写进正文：这是**操作化的分歧**，不是两位作者之间的分歧。" if p3_ok else
         "**这一条站不住**：多数合成剖面里 C1 与 C2 几乎同时翻转，分叉主要来自我拟的那几条。正文不能写“定义本身就分叉”。"))
v["p3_holds"] = bool(p3_ok)

print("\n【结论只有一句】这个问题取决于用哪条判据。")
print("  本算例没有、也不打算把能力轴换算成年份：轴上的位置是合成的，判据的门槛是操作化时补的，两者都不来自观测。")

print("\n**这个算例回答不了什么**：它回答不了任何真实系统在哪个位置——能力剖面是合成的，一个真实系统的“各类任务上与人的比值”本书没有、也不可能有一个公认的测法。"
      "它也回答不了哪条判据“才对”：C1、C2 是对两条有出处的定义做的**操作化**，操作化的方式不止一种；B1—B4 是本书拟的，不代表任何人。"
      "没有做成判据的定义（OpenAI Charter、Morris 等、Bubeck 等、ISO 术语条），并不是不重要，而是**没有可测办法，轮不到本算例来判**。"
      "它更没有回答“该不该用这个词”这类价值判断：争论里至少有一部分争的是定义、一部分是证据标准、一部分是价值，本算例只演示了第一部分。")

out(**v)
