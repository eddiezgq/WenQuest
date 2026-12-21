"""算例 30.1.3：主路通了，支路堵了（30.1 节）。

一件事：**总平均延误最低的方案，不一定是对每一组都好的方案——要分开报主路与支路。**

同一个十字路口、同一串随机到达（共用随机数），五种控制：
  * 定时·韦伯斯特：周期用 `webster_cycle`，绿信比按主支流量比分配（不需要任何实时数据，是比较的起点）；
  * 定时·偏主路 0.8、偏主路 0.9：同一周期，把绿灯多给主路；
  * 感应：绿灯至少开 min_green，来车间隔小于 gap_out 就延长；
  * 自适应：每个周期按两股当前排队长度分配绿灯。
饱和度扫六档：主路 600—1500 辆/小时，支路固定为主路的 0.3 倍；每档 60 分钟、8 个随机种子汇总。
每档分别报主路延误、支路延误、总平均延误、最大排队。

写在跑之前的打算（跑完后哪些被推翻，在输出里逐条写明）：
  (1) 总平均延误最低的方案，在支路上是所有方案里最差的（总平均被主路的车数压着，藏住了支路）；
      即“总平均最低”与“最差那一组最低”是两个不同的方案；
  (2) 偏向主路的绿信比让主路赚、支路赔，而且支路赔得比主路赚得多（相对量）；
  (3) 感应控制介于定时与自适应之间，对支路最友好。
"""
import numpy as np

from _ch30 import arrival_series, pct_change, simulate_intersection, webster_cycle
from bookout import out

MAINS = (600, 800, 1000, 1200, 1350, 1500)
SIDE_RATIO = 0.3
SEEDS = tuple(range(8))
MINUTES = 60
SAT = 1800.0
v = {"mains": list(MAINS), "side_ratio": SIDE_RATIO, "n_seeds": len(SEEDS), "minutes": MINUTES, "sat_flow": SAT}
POLS = ["fixed_web", "fixed_80", "fixed_90", "actuated", "adaptive"]
NAME = {"fixed_web": "定时·韦伯斯特", "fixed_80": "定时·偏主路0.8", "fixed_90": "定时·偏主路0.9",
        "actuated": "感应", "adaptive": "自适应"}


def run(main, pol):
    side = SIDE_RATIO * main
    a, b = arrival_series(main, side, MINUTES)
    ym, ys = main / SAT, side / SAT
    C = webster_cycle([ym, ys])
    share = ym / (ym + ys)
    kw = {"fixed_web": dict(policy="fixed", cycle=C, split=share),
          "fixed_80": dict(policy="fixed", cycle=C, split=0.8),
          "fixed_90": dict(policy="fixed", cycle=C, split=0.9),
          "actuated": dict(policy="actuated"), "adaptive": dict(policy="adaptive")}[pol]
    dm = ds = vm = vs = 0.0
    qm = qs = 0.0
    for sd in SEEDS:
        r = simulate_intersection(a, b, seed=sd, **kw)
        dm += r["delay_main"]; ds += r["delay_side"]; vm += r["veh_main"]; vs += r["veh_side"]
        qm = max(qm, r["maxq_main"]); qs = max(qs, r["maxq_side"])
    return {"main": dm / vm, "side": ds / vs, "all": (dm + ds) / (vm + vs), "qm": qm, "qs": qs,
            "veh_side_share": vs / (vm + vs)}, C, share


R = {}
v["cycle_web"], v["share_web"], v["sat_x"] = [], [], []
for m in MAINS:
    for p in POLS:
        r, C, share = run(m, p)
        R[(m, p)] = r
    v["cycle_web"].append(float(C)); v["share_web"].append(float(share))
    v["sat_x"].append(float(m * (1 + SIDE_RATIO) / SAT))
v["side_veh_share_pct"] = float(R[(MAINS[0], "adaptive")]["veh_side_share"] * 100)

print(f"路口：支路到达率 = 主路 × {SIDE_RATIO}（支路的车占全部的 {v['side_veh_share_pct']:.0f}%），饱和流量 {SAT:.0f} 辆/小时，"
      f"每档 {MINUTES} 分钟 × {len(SEEDS)} 个随机种子（共用随机数）。延误单位 秒/辆。")
print("“饱和度 x”= (主路+支路流量)/饱和流量；两相位轮流放行，x ≥ 1 就是排队只增不减。")
for i, m in enumerate(MAINS):
    v[f"x_{m}"] = v["sat_x"][i]
print("\n主路 饱和度  控制                  主路延误  支路延误  总平均  支路/主路  最大排队(主/支)")
for i, m in enumerate(MAINS):
    for p in POLS:
        r = R[(m, p)]
        v[f"main_{m}_{p}"], v[f"side_{m}_{p}"], v[f"all_{m}_{p}"] = r["main"], r["side"], r["all"]
        v[f"qm_{m}_{p}"], v[f"qs_{m}_{p}"] = r["qm"], r["qs"]
        v[f"ratio_{m}_{p}"] = r["side"] / max(r["main"], 1e-9)
        head = f"{m:>5} {v['sat_x'][i]:6.2f}  " if p == POLS[0] else " " * 13
        print(f"{head}{NAME[p]:<14}{r['main']:9.1f}{r['side']:10.1f}{r['all']:9.1f}{v[f'ratio_{m}_{p}']:9.1f}"
              f"{r['qm']:9.0f} /{r['qs']:3.0f}")
    print()

# ---------- 每档：谁总平均最低？谁的“最差那一组”最低？
print("--- 每档：总平均最低的方案，与“最差那一组”最低的方案（五种里挑）---")
print("主路 饱和度  总平均最低(秒)          最差组最低(最差组延误)     支路延误最低       支路延误最高")
n_diff = 0
for i, m in enumerate(MAINS):
    tb = min(POLS, key=lambda p: R[(m, p)]["all"])
    wb = min(POLS, key=lambda p: max(R[(m, p)]["main"], R[(m, p)]["side"]))
    sb = min(POLS, key=lambda p: R[(m, p)]["side"])
    sw = max(POLS, key=lambda p: R[(m, p)]["side"])
    v[f"totbest_{m}"], v[f"worstbest_{m}"], v[f"sidebest_{m}"], v[f"sideworst_{m}"] = tb, wb, sb, sw
    n_diff += int(tb != wb)
    print(f"{m:>5} {v['sat_x'][i]:6.2f}  {NAME[tb]:<8}{R[(m, tb)]['all']:8.1f}   {NAME[wb]:<8}{max(R[(m, wb)]['main'], R[(m, wb)]['side']):9.1f}"
          f"      {NAME[sb]:<8}{R[(m, sb)]['side']:6.1f}    {NAME[sw]:<12}{R[(m, sw)]['side']:7.1f}")
v["n_levels_totbest_ne_worstbest"] = n_diff
v["n_levels"] = len(MAINS)
v["adapt_best_levels"] = [m for m in MAINS if v[f"totbest_{m}"] == "adaptive"]

# ---------- “总平均”会藏住谁：支路延误 / 总平均
print("\n--- 总平均藏住了谁：支路延误 ÷ 总平均延误（1 表示没藏）---")
print("主路  " + "".join(f"{NAME[p]:>14}" for p in POLS))
for m in MAINS:
    row = []
    for p in POLS:
        v[f"hide_{m}_{p}"] = R[(m, p)]["side"] / R[(m, p)]["all"]
        row.append(f"{v[f'hide_{m}_{p}']:14.2f}")
    print(f"{m:>5} " + "".join(row))
v["hide_web_min"] = float(min(v[f"hide_{m}_fixed_web"] for m in MAINS[:4]))
v["hide_web_max"] = float(max(v[f"hide_{m}_fixed_web"] for m in MAINS[:4]))
v["hide_adapt_max"] = float(max(v[f"hide_{m}_adaptive"] for m in MAINS))

# ---------- 偏向主路：主路赚多少、支路赔多少（相对按流量比分配）
print("\n--- 偏向主路的绿信比：相对“按流量比分配”（韦伯斯特），主路赚多少、支路赔多少 ---")
print("主路  按流量比的主路绿信比   偏向   主路延误变化   支路延误变化   总平均变化")
for i, m in enumerate(MAINS):
    for p, sp in (("fixed_80", 0.8), ("fixed_90", 0.9)):
        a_, w_ = R[(m, p)], R[(m, "fixed_web")]
        v[f"bias_main_{m}_{sp}"] = pct_change(a_["main"], w_["main"])
        v[f"bias_side_{m}_{sp}"] = pct_change(a_["side"], w_["side"])
        v[f"bias_all_{m}_{sp}"] = pct_change(a_["all"], w_["all"])
        print(f"{m:>5}{v['share_web'][i]:12.3f}{sp:12.1f}{v[f'bias_main_{m}_{sp}']:+13.0f}%{v[f'bias_side_{m}_{sp}']:+13.0f}%"
              f"{v[f'bias_all_{m}_{sp}']:+11.0f}%")
mh = MAINS[-1]
v["hi_main"] = mh
print(f"\n**总平均说“好”、支路说“糟”的一个实例（主路 {mh}，饱和度 {v['sat_x'][-1]:.2f}，偏向 0.8）**：总平均延误 "
      f"{R[(mh, 'fixed_web')]['all']:.1f} → {R[(mh, 'fixed_80')]['all']:.1f}（{v[f'bias_all_{mh}_0.8']:+.1f}%），主路 {v[f'bias_main_{mh}_0.8']:+.0f}%，"
      f"**支路 {R[(mh, 'fixed_web')]['side']:.0f} → {R[(mh, 'fixed_80')]['side']:.0f} 秒/辆（{v[f'bias_side_{mh}_0.8']:+.0f}%）**，支路最大排队 "
      f"{R[(mh, 'fixed_web')]['qs']:.0f} → {R[(mh, 'fixed_80')]['qs']:.0f} 辆。只报总平均的话，这个改动看上去是个小改进。")
print(f"（过饱和档的数取决于仿真时长，只比方案之间的高低；但同样的方向在没饱和的档上也在：主路 1200 偏向 0.8，"
      f"总平均 {v['bias_all_1200_0.8']:+.0f}%、主路 {v['bias_main_1200_0.8']:+.0f}%、支路 {v['bias_side_1200_0.8']:+.0f}%。）")

# ---------- 原本打算 vs 实测
print("\n--- 原本打算写什么、实测是什么 ---")
v["act_side_best_levels"] = [m for m in MAINS if v[f"sidebest_{m}"] == "actuated"]
v["act_main_starved_levels"] = [m for m in MAINS if R[(m, "actuated")]["main"] > 3 * R[(m, "adaptive")]["main"]]
for sp in (0.8, 0.9):
    v[f"bias_{sp}_main_mean"] = float(np.mean([v[f"bias_main_{m}_{sp}"] for m in MAINS[:4]]))
    v[f"bias_{sp}_side_mean"] = float(np.mean([v[f"bias_side_{m}_{sp}"] for m in MAINS[:4]]))
    v[f"bias_{sp}_all_mean"] = float(np.mean([v[f"bias_all_{m}_{sp}"] for m in MAINS[:4]]))
print(f"(1) 原打算：总平均延误最低的方案，在支路上是所有方案里最差的。实测：**不成立**——总平均最低的方案在 "
      f"{len(v['adapt_best_levels'])}/{len(MAINS)} 档都是自适应，它同时也是“最差那一组”最低的方案"
      f"（二者不同的档数 {n_diff}）；它的支路延误排在五种里的第 {1 + sum(R[(MAINS[0], p)]['side'] < R[(MAINS[0], 'adaptive')]['side'] for p in POLS)} 好（最轻一档）。")
print(f"    **改成这样写**：在这个路口、这五种方案里，“总平均最低”与“最差组最低”不冲突，因为自适应是按排队分配的，"
      f"两股的队一长它就把绿灯给过去。冲突出现在**别的比较里**：(a) 同一套定时方案内部，总平均动得小、支路动得大（偏向 0.8 时前四档平均：总平均 {v['bias_0.8_all_mean']:+.0f}%、支路 {v['bias_0.8_side_mean']:+.0f}%；过饱和档总平均反而 {v[f'bias_all_{mh}_0.8']:+.0f}%、支路 {v[f'bias_side_{mh}_0.8']:+.0f}%）；(b) 只看总平均会选错感应控制（见 (3)）。"
      f"定时·韦伯斯特的支路延误是总平均的 {v['hide_web_min']:.1f}—{v['hide_web_max']:.1f} 倍（前四档，饱和度 x < 0.9），自适应不超过 {v['hide_adapt_max']:.2f} 倍。")
print(f"(2) 原打算：偏向主路让主路赚、支路赔，支路赔得更多（相对量）。实测：成立，而且**不对称得多**。"
      f"没饱和的前四档平均：偏向 0.8——主路 {v['bias_0.8_main_mean']:+.0f}%、支路 {v['bias_0.8_side_mean']:+.0f}%、总平均 {v['bias_0.8_all_mean']:+.0f}%；"
      f"偏向 0.9——主路 {v['bias_0.9_main_mean']:+.0f}%、支路 {v['bias_0.9_side_mean']:+.0f}%、总平均 {v['bias_0.9_all_mean']:+.0f}%。"
      f"注意本路口按流量比分配的主路绿信比约 {v['share_web'][0]:.2f}，0.8 只是轻微偏向，0.9 才是明显偏向。")
m_ = 1000
print(f"(3) 原打算：感应控制介于定时与自适应之间，对支路最友好。实测：**支路确实最友好**（五种里支路延误最低的档数 {len(v['act_side_best_levels'])}/{len(MAINS)}），"
      f"可它**把代价压在主路上**：主路延误超过自适应 3 倍的档有 {len(v['act_main_starved_levels'])} 档（主路 {v['act_main_starved_levels']}）。")
print(f"    主路 {m_} 的例子：感应的主路延误 {v[f'main_{m_}_actuated']:.1f}、支路 {v[f'side_{m_}_actuated']:.1f}；自适应的主路 {v[f'main_{m_}_adaptive']:.1f}、支路 {v[f'side_{m_}_adaptive']:.1f}。"
      f"**改成这样写**：感应控制不是“介于中间”，它是把绿灯让给支路的一种极端：主路车辆间隔常大于 gap_out，绿灯被“间隔判定”提前切走，主路的队攒起来。"
      f"“最差那一组”换成了主路——谁被牺牲取决于参数，所以必须分开报。")
print(f"    反过来看：对支路最好的方案（感应），总平均在主路 {m_} 时是 {v[f'all_{m_}_actuated']:.1f}，是自适应（{v[f'all_{m_}_adaptive']:.1f}）的 "
      f"{v[f'all_{m_}_actuated'] / v[f'all_{m_}_adaptive']:.1f} 倍。")

# ---------- 断言
assert v["adapt_best_levels"] == list(MAINS), "自适应应在每一档上总平均最低（实测如此）"
assert n_diff <= 1, "总平均最低与最差组最低的方案应基本一致（实测如此）"
assert v["hide_web_min"] > 2.0, "定时·韦伯斯特的支路延误应超过总平均的 2 倍"
assert v["hide_adapt_max"] < 1.35, "自适应的支路延误不应超过总平均的 1.35 倍"
assert v[f"bias_all_{mh}_0.8"] < 0 and v[f"bias_side_{mh}_0.8"] > 50, "过饱和档：偏向 0.8 总平均略降、支路大涨"
assert v["bias_0.9_main_mean"] < 0 < v["bias_0.9_side_mean"], "偏向 0.9：主路赚、支路赔"
assert abs(v["bias_0.9_side_mean"]) > 10 * abs(v["bias_0.9_main_mean"]), "偏向 0.9：支路赔的相对量应比主路赚的大一个量级"
assert len(v["act_side_best_levels"]) >= 5 and len(v["act_main_starved_levels"]) >= 3, "感应：支路最好、主路被压"
x_over = [m for m in MAINS if m * (1 + SIDE_RATIO) / SAT >= 1.0]
v["oversat_levels"] = x_over
print(f"\n过饱和的档（x ≥ 1，主路 {x_over}）：延误随仿真时长一路涨，数字取决于 {MINUTES} 分钟这个时长，只能比方案之间的高低，不能当稳态延误引用。")

print("\n这个算例回答不了什么：只有一个路口、两个相位、没有转向与行人、没有换相损失时间——没有损失时间，自适应可以随意切换而没有代价，"
      "这是它在这里处处最优的原因，真实路口不会这么占便宜；到达是恒定速率的泊松过程，没有高峰的起落；"
      "感应控制用的是一组默认参数（min_green、gap_out），换一组参数它会落在别处，所以“感应压主路”只对这组参数成立；"
      "干线上多个路口的联动（绿波）没有做，这里说的是单点的取舍，不是整条干线；支路固定为主路的 0.3 倍，其他比例没有试。")

out(**{k.replace(".", "p"): x for k, x in v.items()})   # 占位符名里不要有小数点
