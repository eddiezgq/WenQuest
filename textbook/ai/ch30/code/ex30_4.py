"""算例 30.1.4：修路治得了堵吗（30.1 节）。

一件事：**把“治堵”的账算到需求诱导这一层：时间省了多少，车多了多少。**

模型就是 `_ch30.induced_demand` 的两条关系反复代入：
  行程时间 t = t0 (1 + α (v/c)^β)（美国公路局的经典公式，t0 = 10 分钟，α = 0.15，β = 4）；
  需求 v = v0 (t/t0)^e，e 为需求对行程时间的弹性（e = 0 即没有诱导）。

**起点要对齐**：不同弹性的 v0 不同，直接拿同一个 v0 比较，等于比较的是不同的“今天”。
这里先让四档弹性在**今天**（容量 1600 辆/小时）都落在同一个观测点（流量 2000 辆/小时、同一个行程时间），
再各自往容量上扫。v0 按 v0 = v_obs × (t_obs/t0)^(−e) 反推，并用 `induced_demand` 本身核对（断言）。

容量从 1600 扫到 3200，弹性取 0、−0.3、−0.6、−0.9，报均衡流量与行程时间；再二分查找：
要把行程时间降到某个目标，各档弹性分别需要多大容量。

写在跑之前的打算（跑完后哪些被推翻，在输出里逐条写明）：
  (1) e = 0：修路立竿见影，流量不变、时间大降；
  (2) e 一大：行程时间几乎回到原处，但路上的车多了（“时间省的、车多的”两列并排）；
  (3) 要降到同一个目标，弹性越大需要的容量越大，有的档在容量翻倍以内根本达不到。
"""
import numpy as np

from _ch30 import induced_demand, pct_change
from bookout import out

C0 = 1600.0
V_OBS = 2000.0
T0, ALPHA, BETA = 10.0, 0.15, 4.0           # induced_demand 的默认值，这里显式写出来
ELAST = (0.0, -0.3, -0.6, -0.9)
CAPS = tuple(float(c) for c in range(1600, 3201, 200))
v = {"c0": C0, "v_obs": V_OBS, "t0": T0, "alpha": ALPHA, "beta": BETA, "cap_max": CAPS[-1],
     "elasticities": list(ELAST), "caps": list(CAPS)}

t_obs = induced_demand(C0, V_OBS, elasticity=0.0)["time"]       # 流量 2000 时今天的行程时间（与弹性无关）
v["t_obs"] = t_obs
v["vc_obs"] = V_OBS / C0
v0 = {e: V_OBS * (t_obs / T0) ** (-e) for e in ELAST}
for e in ELAST:
    b = induced_demand(C0, v0[e], elasticity=e)
    assert abs(b["volume"] - V_OBS) < 0.5 and abs(b["time"] - t_obs) < 0.01, "每档弹性在今天都应落在同一个观测点"
    v[f"v0_e{int(round(-e * 10))}"] = v0[e]
print(f"今天：容量 {C0:.0f} 辆/小时，流量 {V_OBS:.0f} 辆/小时（v/c = {v['vc_obs']:.2f}），行程时间 {t_obs:.2f} 分钟（自由流 {T0:.0f} 分钟）")
print("四档弹性的 v0 已反推，使得它们在今天都落在这一点（断言已核对）。\n")


def eq(c, e):
    return induced_demand(c, v0[e], free_time=T0, alpha=ALPHA, beta=BETA, elasticity=e)


tag = lambda e: f"e{int(round(-e * 10))}"
R = {(e, c): eq(c, e) for e in ELAST for c in CAPS}
print("--- 容量扫描：每个格子是（均衡流量 辆/小时，行程时间 分钟）---")
print("容量   " + "".join(f"{'e = ' + format(e, '+.1f'):>22}" for e in ELAST))
for c in CAPS:
    print(f"{c:5.0f}  " + "".join(f"{R[(e, c)]['volume']:12.0f}{R[(e, c)]['time']:10.2f}  " for e in ELAST))

print("\n--- 时间省了多少 与 车多了多少（相对今天，容量 1600）---")
print("容量涨幅   弹性    行程时间变化    流量变化    总行程时间变化(车·分)   总延误变化(车·分)   留住的时间收益(相对 e=0)")
for c in CAPS[1:]:
    for e in ELAST:
        r = R[(e, c)]
        dt = pct_change(r["time"], t_obs)
        dv = pct_change(r["volume"], V_OBS)
        dly = pct_change(r["volume"] * (r["time"] - T0), V_OBS * (t_obs - T0))
        dtot = pct_change(r["volume"] * r["time"], V_OBS * t_obs)
        keep = dt / pct_change(R[(0.0, c)]["time"], t_obs)
        k = f"{tag(e)}_c{int(c)}"
        v[f"dt_{k}"], v[f"dv_{k}"], v[f"ddelay_{k}"], v[f"keep_{k}"] = dt, dv, dly, keep
        v[f"dtotal_{k}"] = dtot
        v[f"time_{k}"], v[f"vol_{k}"] = r["time"], r["volume"]
        head = f"{pct_change(c, C0):+7.0f}%" if e == ELAST[0] else " " * 8
        print(f"{head}  {e:+5.1f}{dt:+12.1f}%{dv:+12.1f}%{dtot:+19.1f}%{dly:+17.1f}%{keep:14.2f}")
    print()

# ---------- (1)
c2 = int(CAPS[-1])
v["double_c"] = c2
print(f"**(1) e = 0**：容量翻倍（{C0:.0f} → {c2}），流量 {v[f'dv_e0_c{c2}']:+.1f}%（不变），行程时间 {v[f'dt_e0_c{c2}']:+.1f}%，"
      f"总延误 {v[f'ddelay_e0_c{c2}']:+.1f}%。立竿见影，成立。")
assert abs(v[f"dv_e0_c{c2}"]) < 1e-6 and v[f"dt_e0_c{c2}"] < -20.0

# ---------- (2) 原本打算 vs 实测
print("\n**(2) 原本打算写**：弹性一大，行程时间几乎回到原处，但车多了。")
print(f"**实测**：容量翻倍时，e = −0.9：行程时间 {v[f'dt_e9_c{c2}']:+.1f}%（e = 0 时 {v[f'dt_e0_c{c2}']:+.1f}%，留住 {v[f'keep_e9_c{c2}']:.0%} 的收益），"
      f"流量 {v[f'dv_e9_c{c2}']:+.1f}%。**“时间回到原处”这一半不成立**；“车多了”成立。")
v["vc_double_e9"] = R[(-0.9, CAPS[-1])]["vc"]
print(f"一个解释：行程时间公式在 v/c 低于 1 之后很平。容量翻倍、e = −0.9 时 v/c 是 {v['vc_double_e9']:.2f}（今天是 {v['vc_obs']:.2f}），"
      f"流量涨了 {v[f'dv_e9_c{c2}']:.0f}% 也没有把翻倍的路重新填满，所以时间只被拿回去一小部分。")
print("**改成这样写**：在“弹性是对行程时间”的这个模型里，诱导需求**吃掉的是新车道的一部分空间，不是时间收益的全部**；"
      "“人均行程时间”这一列修路仍然大降。但同一个修路方案换一把尺子——**全体车辆花在路上的总时间**——结论就变了（见下）。")
# 该弹性多大才会“回到原处”：翻倍容量下留住的收益 ≤ 一半
lo, hi = -12.0, 0.0
for _ in range(60):
    mid = (lo + hi) / 2
    v0m = V_OBS * (t_obs / T0) ** (-mid)
    r = induced_demand(c2, v0m, elasticity=mid, iters=400)
    keep = pct_change(r["time"], t_obs) / pct_change(R[(0.0, c2)]["time"], t_obs)
    if keep > 0.5:
        hi = mid
    else:
        lo = mid
v["elasticity_half_saving"] = float((lo + hi) / 2)
r_half = induced_demand(c2, V_OBS * (t_obs / T0) ** (-v["elasticity_half_saving"]), elasticity=v["elasticity_half_saving"], iters=400)
v["half_volume_gain_pct"] = pct_change(r_half["volume"], V_OBS)
print(f"反过来问：要让翻倍容量的时间收益被吃掉一半，弹性要到 e = {v['elasticity_half_saving']:.1f}（此时流量 {v['half_volume_gain_pct']:+.0f}%）——"
      f"比上面最大的一档（−0.9）还大得多。这个弹性是显式假设，本程序没有任何数据支持任何一个具体数值。")
assert v[f"keep_e9_c{c2}"] > 0.8, "实测：e = −0.9 在翻倍容量下仍留住八成以上的时间收益"
assert v[f"dv_e9_c{c2}"] > 20.0, "e = −0.9，容量翻倍：流量应涨两成以上"

# ---------- 换一把尺子：总行程时间（车·分钟）
v["dtot_e0_double"], v["dtot_e9_double"] = v[f"dtotal_e0_c{c2}"], v[f"dtotal_e9_c{c2}"]
v["dtot_e6_double"] = v[f"dtotal_e6_c{c2}"]
print(f"\n**换一把尺子：全体车辆花在路上的总时间（流量 × 行程时间）**。容量翻倍：e = 0 时 {v['dtot_e0_double']:+.1f}%；"
      f"e = −0.6 时 {v['dtot_e6_double']:+.1f}%；e = −0.9 时 {v['dtot_e9_double']:+.1f}%。"
      f"同一次扩容，人均时间降 {-v[f'dt_e9_c{c2}']:.1f}%，而总时间只降 {-v['dtot_e9_double']:.1f}%——**省下的时间，大半被多出来的车和多出来的出行换走了**。")
print(f"总延误（只算超出自由流的那部分）也是同样的方向：e = 0 时 {v[f'ddelay_e0_c{c2}']:+.0f}%，e = −0.9 时 {v[f'ddelay_e9_c{c2}']:+.0f}%，"
      f"相差 {v[f'ddelay_e9_c{c2}'] - v[f'ddelay_e0_c{c2}']:.0f} 个百分点；而人均时间只差 {v[f'dt_e9_c{c2}'] - v[f'dt_e0_c{c2}']:.1f} 个百分点。")
v["ddelay_gap_pts"] = v[f"ddelay_e9_c{c2}"] - v[f"ddelay_e0_c{c2}"]
v["dt_gap_pts"] = v[f"dt_e9_c{c2}"] - v[f"dt_e0_c{c2}"]
assert v["dtot_e9_double"] > v["dtot_e0_double"] + 15.0, "e = −0.9 的总行程时间降幅应比 e = 0 小很多"
assert v["dtot_e9_double"] > -10.0, "e = −0.9、容量翻倍：总行程时间几乎不降（实测不到 10%）"

# ---------- (3) 要降到目标，需要多大容量
print("\n--- 要把行程时间降到目标，各档弹性需要多大容量（二分查找；超出扫描范围 3200 的单独标出）---")
TARGETS = (12.0, 11.0, 10.5, 10.2)
v["targets"] = list(TARGETS)
CAP_LIMIT_SEARCH = 64000.0
v["search_cap_limit"] = CAP_LIMIT_SEARCH


def need_cap(target, e):
    if eq(C0, e)["time"] <= target:
        return C0
    lo_, hi_ = C0, CAP_LIMIT_SEARCH
    if eq(hi_, e)["time"] > target:
        return float("inf")
    for _ in range(60):
        mid = (lo_ + hi_) / 2
        if eq(mid, e)["time"] > target:
            lo_ = mid
        else:
            hi_ = mid
    return hi_


print("目标时间(分)  " + "".join(f"{'e = ' + format(e, '+.1f'):>14}" for e in ELAST))
for T in TARGETS:
    row = []
    for e in ELAST:
        c = need_cap(T, e)
        v[f"need_{tag(e)}_T{int(round(T * 10))}"] = c if np.isfinite(c) else None
        if not np.isfinite(c):
            row.append(f"{'达不到':>14}")
        elif c > CAPS[-1]:
            row.append(f"{c:9.0f}（超）")
        else:
            row.append(f"{c:14.0f}")
    print(f"{T:10.1f}    " + "".join(row))
print(f"（“超”= 超出扫描范围 {CAPS[-1]:.0f}，即容量翻倍以上；“达不到”= 容量加到 {CAP_LIMIT_SEARCH:.0f} 仍不行。行程时间的下限是自由流 {T0:.0f} 分钟。）")
need = lambda T, e: v[f"need_{tag(e)}_T{int(round(T * 10))}"]
v["T_hard"] = 10.5
v["need_ratio_hard"] = need(10.5, -0.9) / need(10.5, 0.0)
v["need_ratio_mid"] = need(11.0, -0.9) / need(11.0, 0.0)
v["n_beyond_double"] = int(sum(1 for T in TARGETS for e in ELAST if need(T, e) is not None and need(T, e) > CAPS[-1]))
v["n_unreachable"] = int(sum(1 for T in TARGETS for e in ELAST if need(T, e) is None))
print(f"同一个目标，弹性越大需要的容量越大：目标 {11.0:.1f} 分钟，e = −0.9 需要的容量是 e = 0 的 {v['need_ratio_mid']:.2f} 倍；"
      f"目标 {v['T_hard']:.1f} 分钟，是 {v['need_ratio_hard']:.2f} 倍。")
print(f"{len(TARGETS) * len(ELAST)} 个（目标 × 弹性）里，需要超过容量翻倍的有 {v['n_beyond_double']} 个，**加到 {CAP_LIMIT_SEARCH:.0f} 都达不到**的有 {v['n_unreachable']} 个。")
v["over_pct_min"] = float(min(pct_change(need(T, e), CAPS[-1]) for T in TARGETS for e in ELAST if need(T, e) > CAPS[-1]))
v["over_pct_max"] = float(max(pct_change(need(T, e), CAPS[-1]) for T in TARGETS for e in ELAST if need(T, e) > CAPS[-1]))
print(f"**原本打算写（3）**：有的档在容量翻倍以内根本达不到。**实测**：在“容量翻倍以内”这个限定下成立——"
      f"有 {v['n_beyond_double']} 个（目标 × 弹性）要超出翻倍 {v['over_pct_min']:.0f}%—{v['over_pct_max']:.0f}%；"
      f"但没有哪一档是“绝对达不到”：容量加到够大，时间总会降到目标，因为 v/c 一小，时间公式就趋向自由流。"
      f"**所以正文说“达不到”要加限定：容量翻倍以内，且目标贴近自由流。**")
# 单调性核对
for T in TARGETS:
    ns = [need(T, e) if need(T, e) is not None else 1e18 for e in ELAST]
    assert all(ns[i] <= ns[i + 1] + 1e-6 for i in range(len(ns) - 1)), "同一目标，弹性越大需要的容量应不减"
assert v["need_ratio_hard"] > 1.15
assert v["n_beyond_double"] >= 3

print("\n这个算例回答不了什么：弹性取的是显式假设值（0、−0.3、−0.6、−0.9），本程序没有任何数据说明哪一个更接近真实城市；"
      "需求只对**行程时间**有弹性，真实的诱导还包括出行目的地改变、方式转换（从公交转到小汽车）、居住与就业地点的长期搬迁，"
      "这些反应更慢、也更大，这里的“均衡”只是短期的路径与出行次数选择；行程时间公式是单条路的，没有路网、没有路口处的瓶颈转移；"
      "“人均时间”“总延误”也没有换算成钱，没有算施工本身的成本与排放。")

out(**{k.replace(".", "p"): x for k, x in v.items()})
