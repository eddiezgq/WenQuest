"""算例 32.4.1：有多少成果报了分母（32.4 节）。

【显眼处的限制——先读这一条】
  **这份清单是从本书自己第 18、19、20 章的三份资料卡整理的，没有回到原论文逐条核。**
  所以下面所有的比例量的是：**“本书收录的那些说法里，有多少报了分母”**——
  **不是**“这个领域里有多少论文报了分母”。收录本身就有选择（本书挑的多是有名的工作、
  有数字可核的说法），所以这个比例既不能外推到整个领域，也不能当作对任何一篇论文的评价。

【先写下打算证明什么（跑之前写的）】
  P1  细则里的说法是“**分母普遍不报**”。打算验：给了分母的说法占比**低于三成**。
  P2  湿实验那两章（18、20）报分母的比例**低于**天气那一章（19）。（直觉：湿实验成本高、尝试数少，更愿意只报成功。）
  P3  没有分母就没法比较：同一个“成功了 N 个”，换几种可能的分母，成功率能差**十倍以上**。
  跑出来不一样，就改结论、不改数。
"""
import re

import numpy as np

from bookout import out
from future_facts import (META_ANALYSIS_INDEPENDENT_REVIEWS,
                          META_ANALYSIS_ITEMS, META_ANALYSIS_NO_BASELINE)

v = {}
items = list(META_ANALYSIS_ITEMS)
print("【限制，放在最前面】这份清单整理自本书第 18、19、20 章的三份资料卡，**没有回到原论文逐条核**；")
print("  它量的是“本书收录的那些说法里有多少报了分母”，**不是**“这个领域有多少论文报了分母”。\n")

n = len(items)
st = {"given": 0, "partial": 0, "not_given": 0}
for _, _, _, s in items:
    st[s] += 1
v["n_items"] = n
v["n_given"], v["n_partial"], v["n_not_given"] = st["given"], st["partial"], st["not_given"]
v["share_given"] = st["given"] / n
v["share_given_or_partial"] = (st["given"] + st["partial"]) / n
assert n == 34 and st["given"] == 18

# Wilson 区间（n 很小，区间要报）
def wilson(k, m, z=1.96):
    p = k / m
    d = 1 + z * z / m
    c = (p + z * z / (2 * m)) / d
    h = z * np.sqrt(p * (1 - p) / m + z * z / (4 * m * m)) / d
    return c - h, c + h


lo, hi = wilson(st["given"], n)
v["wilson_lo"], v["wilson_hi"] = float(lo), float(hi)
print(f"【总数】共 {n} 条说法：给了分母 {st['given']} 条（{v['share_given']:.1%}），只给部分口径 {st['partial']} 条，没给 {st['not_given']} 条。")
print(f"  把“部分口径”也算上是 {v['share_given_or_partial']:.1%}。n 只有 {n}，95% 区间（Wilson）{lo:.0%}—{hi:.0%}——"
      "**连“过半还是不到一半”这件事，这个样本也说不死**。")

# ---------------------------------------------------------------- 分章
print("\n【分章】")
print(f"{'章':<6}{'条数':>6}{'给了分母':>10}{'比例':>8}{'部分':>6}{'没给':>6}")
by = {}
for ch in (18, 19, 20):
    its = [x for x in items if x[1] == ch]
    g = sum(1 for x in its if x[3] == "given")
    pr = sum(1 for x in its if x[3] == "partial")
    ng = sum(1 for x in its if x[3] == "not_given")
    by[ch] = (len(its), g)
    v[f"ch{ch}_n"], v[f"ch{ch}_given"], v[f"ch{ch}_share"] = len(its), g, g / len(its)
    print(f"第{ch}章{len(its):>6}{g:>10}{g / len(its):>8.1%}{pr:>6}{ng:>6}")
wet_n = by[18][0] + by[20][0]
wet_g = by[18][1] + by[20][1]
v["wet_n"], v["wet_given"], v["wet_share"] = wet_n, wet_g, wet_g / wet_n
v["ch19_share"] = by[19][1] / by[19][0]
wl, wh = wilson(wet_g, wet_n)
v["wet_wilson_lo"], v["wet_wilson_hi"] = float(wl), float(wh)
print(f"\n湿实验那两章（18 蛋白设计与虚拟筛选、20 材料自驱动实验室）合起来：{wet_g}/{wet_n} = {v['wet_share']:.1%}"
      f"（95% 区间 {wl:.0%}—{wh:.0%}）；第 19 章（天气，不是湿实验）：{by[19][1]}/{by[19][0]} = {v['ch19_share']:.1%}。")

# ---------------------------------------------------------------- 换一种数法：按系统（一条说法不是一个独立样本）
print("\n【换一种数法：按“系统/工作”数，不按“说法”数】")
print("  同一篇工作常有好几条说法（RFdiffusion 8 条，ProteinMPNN 7 条）；按说法数，会让条目多的工作占的分量大。")
groups = {}
for iid, ch, desc, s in items:
    key = desc.split()[0]
    groups.setdefault(key, []).append(s)
all_given = sum(1 for g in groups.values() if all(s == "given" for s in g))
any_given = sum(1 for g in groups.values() if any(s == "given" for s in g))
v["n_groups"] = len(groups)
v["groups_all_given"], v["groups_any_given"] = all_given, any_given
v["groups_all_share"], v["groups_any_share"] = all_given / len(groups), any_given / len(groups)
print(f"  共 {len(groups)} 个系统/工作：**每条说法都给了分母**的 {all_given} 个（{v['groups_all_share']:.0%}）；"
      f"**至少有一条给了**的 {any_given} 个（{v['groups_any_share']:.0%}）。")
print(f"  同一份清单，数法不同，“给了分母的比例”从 {v['groups_all_share']:.0%} 到 {v['groups_any_share']:.0%}（按系统）、{v['share_given']:.0%}（按说法）——"
      "**这个比例本身就依赖怎么数**。")
print("  还要说一句：**同一个系统里，成功的说法常常有分母，失败或没做的那部分没有**（例如 A-Lab 的 36/57 有分母，主动学习那一条没有），"
      "所以“有没有分母”不是系统的属性，是每一条说法的属性。")

# ---------------------------------------------------------------- 没有分母就没法比较
print("\n【更要紧的一算：同一个“成功了 N 个”，分母不同，成功率差多少】")
pairs = []
for iid, ch, desc, s in items:
    if s != "given":
        continue
    m = re.search(r"(\d+)/(\d+)", desc)
    if m:
        k, t = int(m.group(1)), int(m.group(2))
        if 0 < t < 100000 and k <= t:
            pairs.append((iid, k, t))
ts = np.array([t for _, _, t in pairs], float)
rates = np.array([k / t for _, k, t in pairs])
v["n_pairs"] = len(pairs)
v["den_min"], v["den_max"] = float(ts.min()), float(ts.max())
v["den_ratio"] = float(ts.max() / ts.min())
v["rate_min"], v["rate_max"] = float(rates.min()), float(rates.max())
v["rate_ratio"] = float(rates.max() / rates.min())
q25, q50, q75 = (float(np.percentile(ts, q)) for q in (25, 50, 75))
v["den_q25"], v["den_q50"], v["den_q75"] = q25, q50, q75
print(f"清单里 {len(pairs)} 条给了“成功数/分母”的说法（取每条里写出的第一对数），分母从 {ts.min():.0f} 到 {ts.max():.0f}"
      f"（差 {v['den_ratio']:.0f} 倍；25%/50%/75% 分位 {q25:.0f}/{q50:.0f}/{q75:.0f}），"
      f"成功率从 {rates.min():.1%} 到 {rates.max():.0%}（差 {v['rate_ratio']:.0f} 倍）。")
print("  **这是“报了分母的”这一部分的真实散布；没报的那部分，我们连这个散布都看不到。**")
N_SUCC = 10
print(f"\n现在拿一个**没有分母**的说法（例如清单里 ProteinMPNN“环状结构 10 个”这一条，只知道成功了 {N_SUCC} 个），"
      "用上面真实出现过的分母去换算：")
print(f"{'假设的分母':<22}{'分母':>8}{'成功率':>10}")
lines = [("最小的那个", ts.min()), ("25% 分位", q25), ("中位", q50), ("75% 分位", q75), ("最大的那个", ts.max())]
rr = []
for name, t in lines:
    t = max(t, N_SUCC)
    rr.append(N_SUCC / t)
    print(f"{name:<22}{t:8.0f}{N_SUCC / t:10.1%}")
v["unknown_rate_hi"], v["unknown_rate_lo"] = float(max(rr)), float(min(rr))
v["unknown_rate_q25"], v["unknown_rate_q50"], v["unknown_rate_q75"] = (float(rr[1]), float(rr[2]), float(rr[3]))
v["unknown_ratio"] = float(max(rr) / min(rr))
print(f"\n同一句“成功了 {N_SUCC} 个”，成功率可以从 {min(rr):.1%} 到 {max(rr):.0%}，**差 {v['unknown_ratio']:.0f} 倍**。")
print("  这就是“没有分母就没法比较”：一条没分母的说法，可以对应一个很高的成功率，也可以对应一个很低的；"
      "拿它去和别家比“谁的方法更好”，比出来的只是各自分母的差别。")
assert v["unknown_ratio"] > 10

# 分母本身的含糊：同一条说法，有两个分母
print("\n【就算报了分母，也有“哪个分母”的问题】")
amb = [("AmpC", 5, 44, 51), ("D4", 122, 549, 589), ("褪黑素受体", 15, 38, 40)]
for nm, k, t1, t2 in amb:
    print(f"  虚拟筛选 {nm}：{k}/{t1} = {k / t1:.1%}（测了的）；{k}/{t2} = {k / t2:.1%}（选了的）；相差 {abs(k / t1 - k / t2) / (k / t2):.0%}")
v["amb_max_rel"] = float(max(abs(k / t1 - k / t2) / (k / t2) for _, k, t1, t2 in amb))
print("  这一类差别不大，但它说明：**“分母”要说明是哪一步之后的分母**（选了的、做了的、测成功了的），"
      "报一个数字不报它是哪一步的，也等于没报。")

# 报了分母，但数后来被独立复核改了
print("\n【报了分母，也不等于数可靠：独立复核】")
print(f"  清单另有 {len(META_ANALYSIS_INDEPENDENT_REVIEWS)} 条独立复核（单列，不并入 34 条），每一条都给了分母。")
r0, r1 = 36 / 57, 3 / 58
v["alab_orig_rate"], v["alab_review_rate"], v["alab_ratio"] = float(r0), float(r1), float(r0 / r1)
print(f"  A-Lab：原报 36/57 = {r0:.0%}；复核者重算为 3/58 ≈ {r1:.0%}——**同一个系统，分母几乎没变，成功率差 {r0 / r1:.0f} 倍**，"
      "变的是“什么算成功”（分子的判据）。")
print("  所以分母只是必要条件：**报了分母，还要报“成功”是怎么判的、有没有人独立判过**。")
print(f"  清单另记了三处没有基线：{'；'.join(META_ANALYSIS_NO_BASELINE)}。（基线是比较的另一半，与分母是两件事。）")
v["n_no_baseline"] = len(META_ANALYSIS_NO_BASELINE)
v["n_reviews"] = len(META_ANALYSIS_INDEPENDENT_REVIEWS)

# ---------------------------------------------------------------- 原本打算 / 实测
print("\n【原本打算写的 / 实测 / 所以改成怎么写】")
p1 = v["share_given"] < 0.30
print(f"P1  原本打算：给了分母的占比低于三成（“普遍不报”）。实测 {v['share_given']:.1%}（{st['given']}/{n}）。"
      + ("站住了。" if p1 else "**被推翻了**：过半的说法给了分母，“普遍不报”这个说法**这份清单撑不住**。"))
if not p1:
    print("    所以改成怎么写：**不写“分母普遍不报”**。写成：“本书收录的 34 条说法里，18 条给了分母、15 条没给、1 条只给部分口径；"
          f"没给的占 {v['n_not_given'] / n:.0%}。样本小（区间 {lo:.0%}—{hi:.0%}），数法一换比例也跟着动。”")
    print("    而第 32.4 节想说的那一句——“这个问题目前还没法被回答”——**还站得住，但理由要换**：不是因为多数不报，"
          f"而是因为**要回答“AI 做科学行不行”需要的是同一个领域里、统一判据下、全部尝试的分母，而这里连‘报了的那一半’的分母也各自对应不同的步骤与不同的成功判据**。"
          f"（上面两段：分母的步骤不一、A-Lab 的成功率被复核改了 {v['alab_ratio']:.0f} 倍。）")
p2 = v["wet_share"] < v["ch19_share"]
print(f"P2  原本打算：湿实验两章 < 天气章。实测 {v['wet_share']:.1%} 对 {v['ch19_share']:.1%}。"
      + ("站住了。" if p2 else "**被推翻了**：方向反过来，湿实验两章报分母的比例**更高**。") +
      (f"（区间 {wl:.0%}—{wh:.0%}；天气章只有 {by[19][0]} 条，差别也可能只是样本小。）"))
if not p2:
    print("    所以改成怎么写：**不写“湿实验更不愿意报分母”**。能写的只有：这份清单里，天气那一章没给分母的多是“个例数或事件数”"
          "（热带气旋、大气河、极端事件）——这是对清单条目的描述，不是对原因的断言。")
print(f"P3  原本打算：同一个“成功了 N 个”换分母差十倍以上。实测差 {v['unknown_ratio']:.0f} 倍。站住了。")

print("\n**这个算例回答不了什么**：它回答不了“这个领域有多少论文报了分母”——清单是从本书自己的三份资料卡整理的，"
      "没有回到原论文逐条核，收录本身就有选择，所以只量得了“本书收录的说法”。"
      "它也回答不了“AI 做科学行不行”：这个问题需要的是全部尝试的分母、统一的成功判据与人类或随机搜索的基线，清单里三样都不齐。"
      "它更不对任何一篇论文做评价：一条说法没有分母，可能是论文没写，也可能是资料卡整理时没记。")

out(**v)
