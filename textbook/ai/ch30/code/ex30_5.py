"""算例 30.2.1：几个点就能认出一个人吗（30.2 节，本章最有力的一算）。

一件事：**轨迹数据的可识别性——要几个已知的（时间，地点）点才能在一城人里唯一锁定一个人；
降分辨率能救回多少；k-匿名在轨迹上还成不成立；差分隐私加噪之后统计量还能不能用。**

一城人（`make_mobility`）：20000 人、400 个格子、14 天 × 24 小时；每人一个家、一个工作地，
白天在工作地、夜里在家，6% 的时刻去随机的第三个地方。
“已知 n 个点”= 随机抽 n 个（小时, 地点）；唯一识别比例 = 全城里只有他一个人和这 n 个点吻合的比例。

**硬规矩**：每一个可识别性的数，都同时报空间分辨率（几个格子并成一个）与时间分辨率（几小时并成一格）。

写在跑之前的打算（跑完后哪些被推翻，在输出里逐条写明）：
  (1) 已知 4 个点，就能唯一锁定一大半的人（“几个点就认出一个人”）；
  (2) 降分辨率（空间并格、时间并格）能把唯一比例大幅救回来；
  (3) k-匿名在轨迹上几乎不成立；
  (4) 同一个 ε，对客流大的格子几乎无损，对小格子全是噪声。
"""
import numpy as np

from _ch30 import coarsen, dp_counts, k_anonymity, make_mobility, pct_change, uniqueness
from bookout import out

mob = make_mobility()
N, T, NC = mob["n_people"], mob["T"], mob["n_cells"]
v = {"n_people": N, "n_hours": T, "n_cells": NC, "days": mob["days"], "random_roam_pct": 6}
TRIALS = 20
v["trials"] = TRIALS
base = coarsen(mob, 1, 1)
print(f"一城人：{N} 人、{NC} 个格子、{mob['days']} 天（{T} 个小时点），每人一个家、一个工作地（工作地集中在 {len(set(mob['work'].tolist()))} 个中心格子），"
      f"{v['random_roam_pct']}% 的时刻去随机的第三个地方。每次抽点重复 {TRIALS} 次取平均。\n")

# ---------- (1) 已知点数 1—6（再往上延伸到 32），分辨率 空间×1、时间×1
PTS = (1, 2, 3, 4, 5, 6)
EXT = (8, 12, 16, 24, 32)
print("--- (1) 唯一识别比例 vs 已知点数（空间并格 ×1、时间并格 ×1 小时，即原始分辨率）---")
print("已知点数   唯一识别比例   和他一样的人（中位数）   分辨率（空间×,时间×）")
for k in PTS + EXT:
    u = uniqueness(base, k, trials=TRIALS)
    v[f"u_{k}"], v[f"med_{k}"] = u["unique_frac"], u["median_group"]
    print(f"{k:>6}{u['unique_frac']:15.1%}{u['median_group']:20.0f}                  (1, 1)")
v["pts_90"] = next((k for k in PTS + EXT if v[f"u_{k}"] >= 0.9), None)
v["pts_50"] = next((k for k in PTS + EXT if v[f"u_{k}"] >= 0.5), None)
print(f"\n**原本打算（1）**：已知 4 个点就能唯一锁定一大半的人。**实测**：4 个点只能锁定 {v['u_4']:.1%}，6 个点 {v['u_6']:.1%}；"
      f"要过半需要 {v['pts_50']} 个点，要到 90% 需要 {v['pts_90']} 个点。**这个方向（点越多越唯一）成立，但“几个点就认出一个人”在这座玩具城市里不成立。**")
print(f"**原因就在城市的构造**：每人 {T} 个小时点里，约 {100 - v['random_roam_pct']}% 落在“家”或“工作地”，抽到的点大多只是重复告诉你“他的家在哪”或“他的工作地在哪”，"
      f"信息量很低；只有落在第三个地方的点才有区分度。**这是随机抽点的结果；知道对方行踪里“反常”的几个点，要比随机点强得多（本算例没有算）。**")
print(f"**分辨率之外还有一个口径：抽点的方式。** 同样是“已知 4 个点”，随机抽点的唯一比例是 {v['u_4']:.1%}，"
      f"“已知 {v['pts_90']} 个点”的才是 90%，数字相差 {v['pts_90'] / 4:.0f} 倍的点数。脱离抽点方式与分辨率，“几个点”没有意义。")
assert v["u_1"] < 0.01 < v["u_4"] < 0.5, "4 个随机点：唯一比例应在 1%—50% 之间（实测 28% 上下）"
assert v["u_6"] > v["u_4"] > v["u_2"], "点数越多越唯一"
assert v["pts_90"] is not None and v["pts_90"] > 8, "90% 需要远多于 8 个点"

# ---------- (2) 分辨率扫描
SPACE, TIME = (1, 2, 4, 8), (1, 3, 6)
print("\n--- (2) 分辨率 × 已知点数 → 唯一比例（括号里是“和他一样的人”的中位数）---")
print("            已知点数：" + "".join(f"{k:>16}" for k in (2, 4, 6, 12)))
G = {}
for sf in SPACE:
    for th in TIME:
        tr = coarsen(mob, sf, th)
        row = []
        for k in (2, 4, 6, 12):
            u = uniqueness(tr, k, trials=TRIALS)
            G[(sf, th, k)] = u
            v[f"ug_s{sf}_t{th}_k{k}"], v[f"mg_s{sf}_t{th}_k{k}"] = u["unique_frac"], u["median_group"]
            row.append(f"{u['unique_frac']:9.1%}({u['median_group']:>4.0f})")
        print(f"空间×{sf} 时间×{th}h  " + "".join(f"{c:>16}" for c in row))
v["n_cells_coarse8"] = int(NC // 8)
print(f"（空间×{SPACE[-1]} 即 {NC} 个格子并成 {v['n_cells_coarse8']} 个；时间×{TIME[-1]} 即 {T} 个小时点并成 {T // TIME[-1]} 个。）")
print("**注**：`coarsen` 的时间并格实现的是取每个时间段的第一小时，不是取待得最久的格子——它等价于降采样，不是聚合；上表的“时间×h”读作“每 h 小时只留一个点”。")
for k in (4, 6, 12):
    f, c = G[(1, 1, k)], G[(8, 6, k)]
    v[f"rescue_abs_k{k}"] = (f["unique_frac"] - c["unique_frac"]) * 100
    v[f"rescue_rel_k{k}"] = -pct_change(c["unique_frac"], f["unique_frac"])
    v[f"med_ratio_k{k}"] = c["median_group"] / f["median_group"]
v["space_only_k4"], v["time_only_k4"] = G[(8, 1, 4)]["unique_frac"], G[(1, 6, 4)]["unique_frac"]
print(f"\n**两个维度不对等**：已知 4 个点，只把空间并到 ×{SPACE[-1]}：{v['space_only_k4']:.1%}；只把时间并到 ×{TIME[-1]}：{v['time_only_k4']:.1%}"
      f"（原始 {G[(1, 1, 4)]['unique_frac']:.1%}）。**时间分辨率几乎不起作用，起作用的是空间分辨率**——这座城里的人每天在固定的两个地方之间往返，"
      f"一个点“几点”并不泄露多少，“在哪”才泄露。")
assert abs(v["time_only_k4"] - G[(1, 1, 4)]["unique_frac"]) < 0.03 < G[(1, 1, 4)]["unique_frac"] - v["space_only_k4"], "时间并格几乎无效、空间并格有效"
print(f"\n**原本打算（2）**：降分辨率能把唯一比例大幅救回来。**实测**：从最细（1,1）降到最粗（空间×{SPACE[-1]}、时间×{TIME[-1]}）——"
      f"4 个点：{G[(1, 1, 4)]['unique_frac']:.1%} → {G[(8, 6, 4)]['unique_frac']:.1%}（少 {v['rescue_abs_k4']:.0f} 个百分点、相对少 {v['rescue_rel_k4']:.0f}%）；"
      f"12 个点：{G[(1, 1, 12)]['unique_frac']:.1%} → {G[(8, 6, 12)]['unique_frac']:.1%}（少 {v['rescue_abs_k12']:.0f} 个百分点）。")
print(f"**但“和他一样的人”的中位数涨得多**：4 个点 {G[(1, 1, 4)]['median_group']:.0f} → {G[(8, 6, 4)]['median_group']:.0f} 人（{v['med_ratio_k4']:.0f} 倍）。"
      f"**改成这样写**：降分辨率对“被唯一锁定的比例”只是削掉一部分，对“藏在多大一群人里”的帮助更大——两个口径给出的‘救回多少’不一样，要同时报。"
      f"而且代价是统计也变粗了：空间 ×{SPACE[-1]} 之后一个格子是原来的 {SPACE[-1]} 倍大。")
v["rescue_full_12"] = G[(8, 6, 12)]["unique_frac"]
assert G[(8, 6, 4)]["unique_frac"] < G[(1, 1, 4)]["unique_frac"], "降分辨率应降低唯一比例"
assert v["rescue_full_12"] > 0.3, "12 个点时，最粗分辨率下仍有三成以上被唯一锁定（实测）"

# ---------- (3) k-匿名
KS = (2, 5, 10)
SEEDS = 20
print(f"\n--- (3) k-匿名：满足 k 的人占多少（分辨率 (1,1)；每格取 {SEEDS} 种抽点的平均）---")
print("已知点数   " + "".join(f"{'k = ' + str(k):>10}" for k in KS))
v["kseeds"] = SEEDS
for p in (1, 2, 4, 6, 12, 24):
    row = []
    for k in KS:
        vals = [k_anonymity(base, p, k, seed=s) for s in range(SEEDS)]
        v[f"k{k}_p{p}"] = float(np.mean(vals))
        v[f"k{k}_p{p}_min"] = float(np.min(vals))
        row.append(f"{v[f'k{k}_p{p}']:10.1%}")
    print(f"{p:>6}     " + "".join(row))
print(f"**原本打算（3）**：k-匿名在轨迹上几乎不成立。**实测**：点数少的时候不是——已知 {2} 个点，满足 k = 2 的人有 {v['k2_p2']:.0%}；"
      f"但随点数增加迅速崩塌：已知 {12} 个点，k = 2 只剩 {v['k2_p12']:.0%}、k = 5 只剩 {v['k5_p12']:.1%}、k = 10 只剩 {v['k10_p12']:.1%}；"
      f"已知 {24} 个点，k = 2 只剩 {v['k2_p24']:.0%}。")
print("**改成这样写**：k-匿名不是“在轨迹上不成立”，而是**它的保证只在攻击者知道很少几个点时才成立**；"
      "一条轨迹有几百个点，保证随攻击者知道的点数单调下降。声明“满足 k-匿名”而不声明“针对几个已知点”，没有意义。")
assert v["k2_p24"] < 0.3 and v["k5_p12"] < 0.1, "已知点多时 k-匿名崩塌"
assert v["k2_p2"] > 0.5, "只知道 2 个点时，多数人仍满足 k = 2（实测）"
assert v["k2_p1"] >= v["k2_p6"] >= v["k2_p12"], "k = 2 满足比例随点数不增"

# ---------- (4) 差分隐私
cnt = np.zeros((NC, T), dtype=float)
for t in range(T):
    cnt[:, t] = np.bincount(base[:, t], minlength=NC)
big = cnt >= 500
small = (cnt >= 1) & (cnt <= 10)
mid = (cnt > 10) & (cnt < 500)
v["n_big"], v["n_mid"], v["n_small"] = int(big.sum()), int(mid.sum()), int(small.sum())
v["big_thr"], v["small_max"] = 500, 10
v["n_cellhours"] = int(cnt.size)
v["max_cellcount"] = float(cnt.max())
print(f"\n--- (4) 差分隐私：{NC} 个格子 × {T} 个小时 = {v['n_cellhours']} 个‘格子-小时’计数；"
      f"大格子（人数 ≥ {v['big_thr']}）{v['n_big']} 个，中等 {v['n_mid']} 个，小格子（1—{v['small_max']} 人）{v['n_small']} 个；最大的格子 {v['max_cellcount']:.0f} 人 ---")


def rel_err(noisy, true, mask):
    return float(np.mean(np.abs(noisy - true)[mask] / true[mask]))


print("敏感度  ε      噪声尺度(人)   大格子相对误差   中等格子   小格子相对误差   平均误差≤10% 的格子占比")
for sens, nm in ((1.0, "一条记录"), (float(T), f"一个人的全部 {T} 个小时点")):
    kk = "1" if sens == 1.0 else "T"
    for eps in (0.1, 1.0, 10.0):
        noisy = dp_counts(cnt, eps, sensitivity=sens, seed=1)
        b = sens / eps
        eb, em, es = rel_err(noisy, cnt, big), rel_err(noisy, cnt, mid), rel_err(noisy, cnt, small)
        nz = cnt >= 1
        usable = float(np.mean(cnt[nz] >= 10 * b))
        key = f"s{kk}_e{str(eps).replace('.', 'p')}"
        v[f"dp_scale_{key}"], v[f"dp_big_{key}"], v[f"dp_mid_{key}"], v[f"dp_small_{key}"], v[f"dp_usable_{key}"] = b, eb, em, es, usable
        print(f"{sens:>6.0f}  {eps:>4.1f}{b:14.1f}{eb:17.1%}{em:12.1%}{es:16.1%}{usable:16.1%}   （保护对象：{nm}）")
print(f"\n**原本打算（4）**：同一个 ε，对大格子几乎无损，对小格子全是噪声。**实测（一条记录、ε = 1）**：大格子相对误差 {v['dp_big_s1_e1p0']:.2%}，"
      f"小格子 {v['dp_small_s1_e1p0']:.0%}。方向成立，而且比预想的更尖锐：同样的噪声，大小格子的相对误差差 {v['dp_small_s1_e1p0'] / v['dp_big_s1_e1p0']:.0f} 倍。")
print(f"**要害是保护对象**：`dp_counts` 默认的敏感度 1 保护的是“某一个人在某一个小时点上的那一条记录”。"
      f"可一个人在这张表里出现 {T} 次（每小时一次），要保护“这个人整段行踪是否在数据里”，敏感度要取 {T}，同样的 ε = 1，噪声尺度就是 {v['dp_scale_sT_e1p0']:.0f} 人——"
      f"比整张表里最大的格子（{v['max_cellcount']:.0f} 人）还大，大格子的相对误差 {v['dp_big_sT_e1p0']:.0%}，**统计量实际上全废**。")
print(f"“平均误差 ≤ 10%”的格子占比（一条记录，ε = 0.1 / 1 / 10）：{v['dp_usable_s1_e0p1']:.0%} / {v['dp_usable_s1_e1p0']:.0%} / {v['dp_usable_s1_e10p0']:.0%}；"
      f"（一个人的全部点，ε = 10）：{v['dp_usable_sT_e10p0']:.0%}。")
print("**所以“加了差分隐私”不等于“统计还能用”**：能不能用，取决于三个数——ε、敏感度（保护的是一条记录还是一个人）、被统计的格子本来有多大。")
assert v["dp_big_s1_e1p0"] < 0.01 and v["dp_small_s1_e1p0"] > 0.1, "ε = 1：大格子误差应 <1%，小格子应 >10%"
assert v["dp_big_s1_e1p0"] < v["dp_small_s1_e1p0"] / 20, "大小格子的相对误差差二十倍以上"
assert v["dp_big_sT_e1p0"] > 0.1, "敏感度取 T、ε = 1：连大格子误差也超过一成"
assert v["dp_usable_s1_e0p1"] < v["dp_usable_s1_e1p0"] < v["dp_usable_s1_e10p0"], "ε 越大可用格子越多"

print("\n这个算例回答不了什么：这是一座**两个锚点**（家、工作地）加 6% 随机漫游的玩具城，真实人的行踪规律更多样，"
      "可识别性的高低不能从这里的数搬到真实数据上——这里的曲线只证明形状：点越多越唯一、分辨率越粗越难认、k-匿名随已知点数崩塌、差分隐私对小计数不友好；"
      "抽点是随机的，攻击者若能挑出最有区分度的点，结论会严重得多；"
      "差分隐私只试了拉普拉斯加噪与两种敏感度，没有做后处理（取整、截负），没有在同一份数据上反复发布的预算累加（那会让每次的有效 ε 更小）；"
      "也没有讨论与别的数据集链接之后的再识别。")

out(**{k.replace(".", "p"): x for k, x in v.items()})
