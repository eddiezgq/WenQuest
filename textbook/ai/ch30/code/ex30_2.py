"""算例 30.1.2：预测准不等于控制好（30.1 节）。

一件事：**流量预测的误差降了一成，接到信号控制上，延误降多少？**

做法：把 ex30_1 里的几个预测器（同星期几历史平均、纯学习模型、学习+历史平均、完美预测）
各自接到同一个十字路口上：每个信号周期开始时，按预测的“下一段”主路、支路流量之比分配绿灯。
再加两个参照：**根本不预测、只看当前排队**的自适应控制，与不看任何实时数据的定时控制。
所有控制器吃同一串随机到达（共用随机数），差别只来自控制器。

路口、到达、周期用 `_ch30` 里的 `simulate_intersection`；它的自适应控制不接受外部预测，
所以“按预测分配绿灯”那一档在本文件里用一个很薄的包装重写了绿灯分配那几行，
并在开头用断言证明：当预测给出恒定的 0.65 时，这个包装与 `simulate_intersection(policy='fixed')` 逐位相同。

写在跑之前的打算（跑完后哪些被推翻，在输出里逐条写明）：
  (1) 历史平均 → 学习+历史平均，预测 MAE 降 5% 上下，延误几乎不动（降幅远小于 MAE 的降幅）；
  (2) 完美预测的延误比任何实用预测器都低，但比“只看当前排队”好不了多少；
  (3) 给完美预测加噪声，延误随 MAE 单调上升，且斜率小：MAE 降一成，延误降不到一成。
"""
import numpy as np

from _ch30 import (DAY_STEPS, STEP_MIN, historical_average, mae, make_corridor, make_xy,
                   pct_change, ridge_fit, ridge_predict, simulate_intersection, split_by_time)
from bookout import out

H, LAGS = 3, 12
SLOT_S = STEP_MIN * 60                       # 一个流量读数管 300 秒
WIN_M0, WIN_M1 = 450, 510                    # 早高峰一小时 7:30—8:30（距零点的分钟数）
SCALE_MAIN, SCALE_SIDE = 0.58, 0.30          # 走廊流量缩成路口到达率的系数（本算例的显式假设）
PAIRS = ((4, 8), (2, 9), (6, 1), (10, 3), (0, 7), (8, 5))   # (主路用哪个检测器的流量, 支路用哪个)
CYCLE = 90.0
v = {"horizon_min": H * STEP_MIN, "win_min0": WIN_M0, "win_min1": WIN_M1, "scale_main": SCALE_MAIN,
     "scale_side": SCALE_SIDE, "cycle_s": CYCLE, "n_pairs": len(PAIRS)}


def sim_forecast(arr_m, arr_s, fm, fs, mode="ratio", horizon_s=60.0, cycle=CYCLE,
                 sat_flow=1800.0, seed=0, lo=0.2, hi=0.8, min_green=8.0, max_green=60.0):
    """两种“用预测分配绿灯”的控制器，其余（泊松到达、排队、放行、延误记账）与
    `simulate_intersection` 逐行相同：

      * ``ratio``（A 类）：每个周期开始时取预测的主路、支路流量 fm、fs（逐秒数组），
        主路绿信比 = fm/(fm+fs)，夹在 [lo, hi]；周期固定。**不看排队**。
      * ``queue_plus``（B 类）：与 simulate_intersection 的自适应同一条规则（按权重分配、绿灯夹在
        [min_green, max_green]），只是权重由“当前排队”改成“当前排队 + 预测的未来 horizon_s 秒到达数”。
        `horizon_s=0` 时就是原来的自适应（只看当前排队）。
    """
    rng = np.random.default_rng(seed + 7001)
    n = arr_m.size
    q = np.zeros(2); delay = np.zeros(2); served = np.zeros(2); maxq = np.zeros(2)
    sat_per_s = sat_flow / 3600.0
    phase, t_in_phase = 0, 0.0
    split = float(np.clip(fm[0] / max(fm[0] + fs[0], 1e-9), lo, hi))
    for t in range(n):
        a = np.array([arr_m[t], arr_s[t]])
        arrivals = rng.poisson(a / 3600.0)
        q += arrivals
        s = min(q[phase], sat_per_s)
        q[phase] -= s
        served[phase] += s
        delay += q
        maxq = np.maximum(maxq, q)
        t_in_phase += 1.0
        if mode == "ratio":
            lim = cycle * split if phase == 0 else cycle * (1 - split)
            if t_in_phase >= lim:
                phase, t_in_phase = 1 - phase, 0.0
                if phase == 0 and t + 1 < n:
                    split = float(np.clip(fm[t + 1] / max(fm[t + 1] + fs[t + 1], 1e-9), lo, hi))
        else:
            wgt = q + np.array([fm[t], fs[t]]) * horizon_s / 3600.0
            want = max(min_green, min(max_green, cycle * wgt[phase] / (wgt.sum() + 1e-9)))
            if t_in_phase >= want:
                phase, t_in_phase = 1 - phase, 0.0
    return {"delay_main": float(delay[0]), "delay_side": float(delay[1]),
            "veh_main": float(served[0]), "veh_side": float(served[1]),
            "avg_delay_all": float(delay.sum() / max(served.sum(), 1)),
            "avg_delay_main": float(delay[0] / max(served[0], 1)),
            "avg_delay_side": float(delay[1] / max(served[1], 1)),
            "maxq_main": float(maxq[0]), "maxq_side": float(maxq[1])}


# ---------- 断言：两种模式都与原仿真器一致
_n = 1800
_am, _as = np.full(_n, 900.0), np.full(_n, 500.0)
_ref = simulate_intersection(_am, _as, "fixed", cycle=CYCLE, split=0.65, seed=5)
_mine = sim_forecast(_am, _as, np.full(_n, 0.65), np.full(_n, 0.35), seed=5, lo=0.0, hi=1.0)
_ref2 = simulate_intersection(_am, _as, "adaptive", cycle=CYCLE, seed=5)
_mine2 = sim_forecast(_am, _as, np.zeros(_n), np.zeros(_n), mode="queue_plus", horizon_s=0.0, seed=5)
v["wrapper_matches_fixed"] = bool(abs(_ref["delay_main"] - _mine["delay_main"]) < 1e-9
                                  and abs(_ref["delay_side"] - _mine["delay_side"]) < 1e-9)
v["wrapper_matches_adaptive"] = bool(abs(_ref2["delay_main"] - _mine2["delay_main"]) < 1e-9
                                     and abs(_ref2["delay_side"] - _mine2["delay_side"]) < 1e-9)
assert v["wrapper_matches_fixed"] and v["wrapper_matches_adaptive"], "包装必须与 simulate_intersection 一致"
print("自检：ratio 模式在恒定预测 0.65 时与 simulate_intersection(fixed, split=0.65) 逐位相同；"
      "queue_plus 模式在预测窗口为 0 时与 simulate_intersection(adaptive) 逐位相同")

# ---------- 预测器：只取测试期（最后 7 天），都是 15 分钟时域
d = make_corridor(seed=0)
ds = make_xy(d, H, LAGS)
te = split_by_time(ds, d)
tr = ~te
cut = int(ds["t"][te].min())
y = ds["y"]
ha_all = historical_average(d, ds, np.ones(y.size, bool), "same_slot_weekday", cut_t=cut)
ha_slot = historical_average(d, ds, np.ones(y.size, bool), "same_slot", cut_t=cut)
p_nb = ridge_fit(ds["nb"][tr], y[tr])
X2 = np.hstack([ds["nb"], ha_all[:, None]])
p_nbha = ridge_fit(X2[tr], y[tr])
pred_rows = {"ha": ha_all, "ha_slot": ha_slot, "nb": ridge_predict(ds["nb"], p_nb),
             "nbha": ridge_predict(X2, p_nbha)}
steps, m = d["steps"], d["n_det"]
FC = {}
for k, pr in pred_rows.items():
    M = np.full((steps, m), np.nan)
    M[ds["t"] + H, ds["det"]] = np.maximum(pr, 0.0)
    FC[k] = M
FC["perfect"] = d["flow"].copy()
NAMES = {"ha": "历史平均（同星期几）", "ha_slot": "历史平均（不分星期几）", "nb": "学习模型（看邻居）",
         "nbha": "学习+历史平均", "perfect": "完美预测（用真实流量）"}

test_days = [dd for dd in range(d["days"] - 7, d["days"]) if dd % 7 < 5]       # 测试期里的工作日
v["n_test_weekdays"] = len(test_days)
s0, s1 = WIN_M0 // STEP_MIN, WIN_M1 // STEP_MIN                       # 一天里窗口的起止读数


def expand(vec_slots):
    return np.repeat(vec_slots, SLOT_S)


def window(day, j):
    lo = day * DAY_STEPS + s0
    return slice(lo, lo + (s1 - s0))


runs = [(dd, pm, ps) for dd in test_days for (pm, ps) in PAIRS]
v["n_runs"] = len(runs)
v["sim_seconds_per_run"] = (WIN_M1 - WIN_M0) * 60


def run_policy(fc_key=None, policy=None, split=0.65, mode="ratio", horizon_s=60.0, fc_override=None):
    """在全部 (日, 路口) 组合上跑一遍；返回汇总指标与预测在这些时段上的 MAE（辆/小时，路口量纲）。
    fc_override：每次仿真一对逐读数（每 5 分钟）预测数组，用来喂“完美预测加噪声”。"""
    tot = {"dm": 0.0, "ds": 0.0, "vm": 0.0, "vs": 0.0, "qm": 0.0, "qs": 0.0}
    err, nerr = 0.0, 0
    per_run = []
    for i, (dd, pm, ps) in enumerate(runs):
        w = window(dd, pm)
        tm = d["flow"][w, pm] * SCALE_MAIN
        ts = d["flow"][w, ps] * SCALE_SIDE
        am, as_ = expand(tm), expand(ts)
        sd = 100 * i + 3
        if policy is None:
            if fc_override is not None:
                fm, fs = fc_override[i]
            else:
                fm = FC[fc_key][w, pm] * SCALE_MAIN
                fs = FC[fc_key][w, ps] * SCALE_SIDE
            err += np.abs(fm - tm).sum() + np.abs(fs - ts).sum()
            nerr += tm.size + ts.size
            r = sim_forecast(am, as_, expand(fm), expand(fs), mode=mode, horizon_s=horizon_s, seed=sd)
        else:
            r = simulate_intersection(am, as_, policy, cycle=CYCLE, split=split, seed=sd)
        tot["dm"] += r["delay_main"]; tot["ds"] += r["delay_side"]
        tot["vm"] += r["veh_main"]; tot["vs"] += r["veh_side"]
        tot["qm"] = max(tot["qm"], r["maxq_main"]); tot["qs"] = max(tot["qs"], r["maxq_side"])
        per_run.append(r["avg_delay_all"])
    return {"avg_delay": (tot["dm"] + tot["ds"]) / (tot["vm"] + tot["vs"]),
            "avg_delay_main": tot["dm"] / tot["vm"], "avg_delay_side": tot["ds"] / tot["vs"],
            "maxq_main": tot["qm"], "maxq_side": tot["qs"],
            "mae": (err / nerr) if nerr else float("nan"), "per_run": np.array(per_run)}


# 预测窗口 W（B 类把“预测未来 W 秒的到达数”加进排队里当权重）是个旋钮：先扫，选对完美预测最好的那一档
print("预测窗口 W 的扫描（B 类；W = 0 就是只看当前排队）：")
print("  W(秒)   完美预测的平均延误   历史平均(同星期几)的平均延误")
WGRID = (0.0, 0.5, 1.0, 2.0, 5.0, 10.0, 60.0)
v["win_sweep_s"], v["win_sweep_perfect"], v["win_sweep_ha"] = [], [], []
for W in WGRID:
    rp = run_policy(fc_key="perfect", mode="queue_plus", horizon_s=W)["avg_delay"]
    rh = run_policy(fc_key="ha", mode="queue_plus", horizon_s=W)["avg_delay"]
    v["win_sweep_s"].append(W); v["win_sweep_perfect"].append(rp); v["win_sweep_ha"].append(rh)
    print(f"  {W:5.1f}{rp:18.3f}{rh:22.3f}")
QW = float(WGRID[int(np.argmin(v["win_sweep_perfect"]))])
v["queue_plus_window_s"] = QW
v["delay_queue_only_sweep"] = v["win_sweep_perfect"][0]
assert abs(v["win_sweep_perfect"][0] - v["win_sweep_ha"][0]) < 1e-9, "W=0 时预测不起作用，两者应相同"
R = {}
for key in ("ha_slot", "ha", "nb", "nbha", "perfect"):
    R["A_" + key] = run_policy(fc_key=key, mode="ratio")
    R["B_" + key] = run_policy(fc_key=key, mode="queue_plus", horizon_s=QW)
# 对照：无信息预测——主路、支路都取同一个常数（两路真实流量的平均），不含任何关于“哪一路更忙”的信息
ov_const = []
for i, (dd, pm, ps) in enumerate(runs):
    w = window(dd, pm)
    tm = d["flow"][w, pm] * SCALE_MAIN
    ts = d["flow"][w, ps] * SCALE_SIDE
    c = np.full(tm.size, float((tm.mean() + ts.mean()) / 2))
    ov_const.append((c, c.copy()))
R["B_const"] = run_policy(fc_override=ov_const, mode="queue_plus", horizon_s=QW)
R["queue"] = run_policy(policy="adaptive")
R["actuated"] = run_policy(policy="actuated")
R["fixed65"] = run_policy(policy="fixed", split=0.65)

v["main_peak_veh_h"] = float(np.mean([d["flow"][window(dd, pm), pm].max() * SCALE_MAIN for dd, pm, ps in runs]))
v["side_peak_veh_h"] = float(np.mean([d["flow"][window(dd, ps), ps].max() * SCALE_SIDE for dd, pm, ps in runs]))
print(f"\n路口：主路到达率取走廊检测器的真实流量 ×{SCALE_MAIN}、支路 ×{SCALE_SIDE}（平均峰值 {v['main_peak_veh_h']:.0f}、{v['side_peak_veh_h']:.0f} 辆/小时），"
      f"早高峰 {WIN_M0 // 60}:{WIN_M0 % 60:02d}—{WIN_M1 // 60}:{WIN_M1 % 60:02d}（{v['sim_seconds_per_run']} 秒），{v['n_test_weekdays']} 个测试工作日 × {v['n_pairs']} 个路口 = {v['n_runs']} 次仿真，周期 {CYCLE:.0f} 秒")
print("预测对的是**下一个五分钟的流量**，由 15 分钟前的信息做出；延误单位 秒/辆；各控制器共用同一串随机到达。")
print("A 类：按预测的流量之比分配绿信比、周期固定、不看排队。B 类：与自适应同一条规则，权重 = 当前排队 + 预测未来 "
      f"{QW:.1f} 秒的到达数（W 的选法见上）。\n")

label = {"ha_slot": "历史平均（不分星期几）", "ha": "历史平均（同星期几）", "nb": "学习模型（看邻居）",
         "nbha": "学习+历史平均", "perfect": "完美预测（用真实流量）"}
print("控制器                             预测MAE   平均延误   主路延误   支路延误   最大排队(主/支)")
rows = [(f"A_{k}", f"A 流量比 · {label[k]}") for k in label] + [(f"B_{k}", f"B 排队+预测 · {label[k]}") for k in label] + \
       [("B_const", "B 排队+无信息常数预测"), ("queue", "不预测，只看当前排队（自适应）"), ("actuated", "感应控制"), ("fixed65", "定时 绿信比 0.65")]
for k, name in rows:
    r = R[k]
    v[f"delay_{k}"], v[f"delay_main_{k}"], v[f"delay_side_{k}"] = r["avg_delay"], r["avg_delay_main"], r["avg_delay_side"]
    v[f"maxq_main_{k}"], v[f"maxq_side_{k}"] = r["maxq_main"], r["maxq_side"]
    if not np.isnan(r["mae"]):
        v[f"mae_{k}"] = r["mae"]
        mtxt = f"{r['mae']:8.1f}"
    else:
        mtxt = f"{'—':>8}"
    print(f"{name:<30}{mtxt}{r['avg_delay']:11.2f}{r['avg_delay_main']:11.2f}{r['avg_delay_side']:11.2f}"
          f"{r['maxq_main']:9.0f} /{r['maxq_side']:3.0f}")
for k in label:
    v[f"mae_{k}"] = v[f"mae_A_{k}"]            # 预测 MAE 与控制器类别无关
assert v["mae_perfect"] < 1e-6


def drop(a_key, b_key):
    return -pct_change(v[f"delay_{b_key}"], v[f"delay_{a_key}"])      # 从 a 换到 b，延误降百分之几


# ---------- (1) MAE 降一成换多少延误
v["mae_drop_pct"] = -pct_change(v["mae_nbha"], v["mae_ha"])
print("\n--- (1) 历史平均 → 学习+历史平均：预测 MAE 降了，延误降多少？ ---")
for cls, nm in (("A", "A 流量比"), ("B", "B 排队+预测")):
    dd_ = drop(f"{cls}_ha", f"{cls}_nbha")
    v[f"delay_drop_pct_{cls}"] = dd_
    v[f"ratio_{cls}"] = dd_ / max(v["mae_drop_pct"], 1e-9)
    diff = R[f"{cls}_ha"]["per_run"] - R[f"{cls}_nbha"]["per_run"]
    v[f"diff_mean_{cls}"] = float(diff.mean())
    v[f"diff_se_{cls}"] = float(diff.std(ddof=1) / np.sqrt(diff.size))
    v[f"diff_z_{cls}"] = v[f"diff_mean_{cls}"] / v[f"diff_se_{cls}"]
    print(f"{nm}：预测 MAE 降 {v['mae_drop_pct']:.1f}%（{v['mae_ha']:.1f} → {v['mae_nbha']:.1f}）；平均延误 "
          f"{v[f'delay_{cls}_ha']:.2f} → {v[f'delay_{cls}_nbha']:.2f} 秒/辆，降 {dd_:.1f}%（延误降幅是 MAE 降幅的 {v[f'ratio_{cls}']:.2f} 倍）；"
          f"逐次配对差 {v[f'diff_mean_{cls}']:.3f} ± {v[f'diff_se_{cls}']:.3f} 秒（z = {v[f'diff_z_{cls}']:.1f}，共 {v['n_runs']} 次）")

# ---------- (2) 完美预测 vs 只看排队
v["B_perfect_vs_queue_pct"] = drop("queue", "B_perfect")
v["B_ha_vs_queue_pct"] = drop("queue", "B_ha")
v["A_perfect_vs_Aha_pct"] = drop("A_ha", "A_perfect")
v["queue_vs_Aha_pct"] = drop("A_ha", "queue")
print("\n--- (2) 预测这条路的上限 ---")
print(f"A 类（流量比、不看排队）：完美预测只比历史平均少 {v['A_perfect_vs_Aha_pct']:.1f}%（{v['delay_A_ha']:.2f} → {v['delay_A_perfect']:.2f}）；"
      f"而**不预测、只看当前排队**的自适应是 {v['delay_queue']:.2f}，比 A 类历史平均少 {v['queue_vs_Aha_pct']:.1f}%——"
      f"差距来自“看不看排队”，不是“预测准不准”")

v["win_best_vs_queue_pct"] = -pct_change(v["delay_B_perfect"], v["delay_queue"])
v["win_best_ha_vs_queue_pct"] = -pct_change(v["delay_B_ha"], v["delay_queue"])
v["win_best_perfect_vs_ha_pct"] = -pct_change(v["delay_B_perfect"], v["delay_B_ha"])
print(f"\n选定 W = {QW:.1f} 秒后：只看排队 {v['delay_queue']:.3f}；加完美预测 {v['delay_B_perfect']:.3f}（比只看排队少 {v['win_best_vs_queue_pct']:.1f}%）；"
      f"加历史平均 {v['delay_B_ha']:.3f}（少 {v['win_best_ha_vs_queue_pct']:.1f}%）；完美预测相对历史平均只再少 {v['win_best_perfect_vs_ha_pct']:.2f}%")
v["win60_delay"] = v["win_sweep_perfect"][-1]
v["win60_vs_queue_pct"] = pct_change(v["win60_delay"], v["delay_queue"])
v["const_vs_queue_pct"] = -pct_change(v["delay_B_const"], v["delay_queue"])
v["const_vs_perfect_gap_pct"] = pct_change(v["delay_B_const"], v["delay_B_perfect"])
print(f"**原本打算**把 W 取 {WGRID[-1]:.0f} 秒（预测下一分钟到达数）。实测完美预测的延误是 {v['win60_delay']:.2f}，比只看排队**差 {v['win60_vs_queue_pct']:.0f}%**："
      f"预测项盖过了排队本身，B 类退化成 A 类。**改成**先扫 W、取对完美预测最好的一档（W = {QW:.1f} 秒，几乎等于不预测）。注意这一档是在同一批数据上挑出来的，略偏乐观。")
print(f"**对照：无信息预测**（主路、支路取同一个常数，不含谁更忙的任何信息）：延误 {v['delay_B_const']:.3f}，比只看排队少 {v['const_vs_queue_pct']:.1f}%，"
      f"与完美预测只差 {v['const_vs_perfect_gap_pct']:+.2f}%。**也就是说，B 类比只看排队好的那一点点，不能算在“预测”头上**——给一个不含信息的常数，也得到同样的好处。")
print("W 大了（几十秒）预测项会盖过排队本身，预测在这里是一个要小心调的小修正，不是主角。\n")

# ---------- (3) 给完美预测加噪声，扫 MAE（B 类）
print("\n--- (3) 给完美预测加噪声：B 类延误随预测 MAE 怎么变 ---")
print("噪声标准差(辆/小时,路口量纲)   预测MAE    平均延误    比完美预测多")
rngn = np.random.default_rng(2)
sweep = []
for sg in [0.0, 40, 160, 320, 640]:
    ov = []
    for i, (dd, pm, ps) in enumerate(runs):
        w = window(dd, pm)
        tm = d["flow"][w, pm] * SCALE_MAIN
        ts = d["flow"][w, ps] * SCALE_SIDE
        ov.append((np.maximum(tm + rngn.normal(0, sg, tm.size), 0), np.maximum(ts + rngn.normal(0, sg, ts.size), 0)))
    r = run_policy(fc_override=ov, mode="queue_plus", horizon_s=QW)
    sweep.append((sg, r["mae"], r["avg_delay"]))
base = sweep[0][2]
for sg, mm, dl in sweep:
    print(f"{sg:>20.0f}{mm:14.1f}{dl:11.2f}{pct_change(dl, base):+14.1f}%")
v["sweep_sigma"] = [float(x[0]) for x in sweep]
v["sweep_mae"] = [float(x[1]) for x in sweep]
v["sweep_delay"] = [float(x[2]) for x in sweep]
sw_mae, sw_d = np.array(v["sweep_mae"]), np.array(v["sweep_delay"])
v["curve_delay_at_ha_mae"] = float(np.interp(v["mae_ha"], sw_mae, sw_d))
v["curve_delay_at_ha_mae_minus10"] = float(np.interp(v["mae_ha"] * 0.9, sw_mae, sw_d))
v["curve_drop_pct_for_10pct_mae"] = -pct_change(v["curve_delay_at_ha_mae_minus10"], v["curve_delay_at_ha_mae"])
v["curve_total_drop_pct"] = -pct_change(float(sw_d[0]), v["curve_delay_at_ha_mae"])
v["curve_worst_vs_perfect_pct"] = pct_change(float(sw_d[-1]), float(sw_d[0]))
v["curve_worst_mae"] = float(sw_mae[-1])
v["curve_worst_vs_queue_pct"] = pct_change(float(sw_d[-1]), v["delay_queue"])
print(f"\n在这条曲线上，MAE 等于历史平均那一档（{v['mae_ha']:.1f}）时延误 {v['curve_delay_at_ha_mae']:.2f}；"
      f"MAE 再降一成（到 {v['mae_ha'] * 0.9:.1f}）延误 {v['curve_delay_at_ha_mae_minus10']:.2f}，延误变化 **{v['curve_drop_pct_for_10pct_mae']:+.2f}%**（正为降）；"
      f"MAE 一路降到 0，延误总共降 {v['curve_total_drop_pct']:.1f}%。")
print(f"噪声大到 MAE {v['curve_worst_mae']:.0f} 时，延误比完美预测高 {v['curve_worst_vs_perfect_pct']:.1f}%，"
      f"相对“只看排队”{v['curve_worst_vs_queue_pct']:+.1f}%（负为更好）。")

# ---------- 变差的方向
for k in ("ha_slot", "nb"):
    v[f"mae_up_{k}_pct"] = pct_change(v[f"mae_{k}"], v["mae_ha"])
    v[f"delayB_up_{k}_pct"] = pct_change(v[f"delay_B_{k}"], v["delay_B_ha"])
    v[f"delayA_up_{k}_pct"] = pct_change(v[f"delay_A_{k}"], v["delay_A_ha"])
print(f"\n再看变差的方向（正为变差，负为反而更好——都在随机波动里）：不分星期几的历史平均 MAE 比同星期几高 {v['mae_up_ha_slot_pct']:.0f}%，A 类延误变化 {v['delayA_up_ha_slot_pct']:+.1f}%、B 类 {v['delayB_up_ha_slot_pct']:+.1f}%；"
      f"纯学习模型 MAE 高 {v['mae_up_nb_pct']:.0f}%，A 类延误变化 {v['delayA_up_nb_pct']:+.1f}%、B 类 {v['delayB_up_nb_pct']:+.1f}%。")

# ---------- 原本打算 vs 实测
print("\n--- 原本打算写什么、实测是什么 ---")
print(f"(1) 原打算：MAE 降 5% 上下，延误几乎不动。实测：MAE 降 {v['mae_drop_pct']:.1f}%，A 类延误降 {v['delay_drop_pct_A']:.1f}%（z = {v['diff_z_A']:.1f}）、"
      f"B 类降 {v['delay_drop_pct_B']:.1f}%（z = {v['diff_z_B']:.1f}）。")
print(f"(2) 原打算：完美预测比任何实用预测器都低，但比只看排队好不了多少。实测（W 取扫描里对完美预测最好的一档）：B 类完美预测 {v['delay_B_perfect']:.2f}，只看排队 {v['delay_queue']:.2f}，"
      f"相对降 {v['B_perfect_vs_queue_pct']:.1f}%；A 类完美预测 {v['delay_A_perfect']:.2f}，而只看排队比 A 类历史平均低 {v['queue_vs_Aha_pct']:.0f}%。")
print(f"(3) 原打算：MAE 降一成，延误降不到一成。实测：曲线上延误降幅 {v['curve_drop_pct_for_10pct_mae']:+.2f}%（几乎为零）。")

# ---------- 钉住的结论
assert v["delay_queue"] < 0.5 * v["delay_A_ha"], "只看排队应远好于按流量比分配（差距来自看不看排队）"
assert abs(v["delay_drop_pct_A"]) < v["mae_drop_pct"], "MAE 降一截，A 类延误降幅应小于 MAE 降幅"
assert abs(v["delay_drop_pct_B"]) < v["mae_drop_pct"], "MAE 降一截，B 类延误降幅应小于 MAE 降幅"
assert abs(v["curve_drop_pct_for_10pct_mae"]) < 2.0, "MAE 降一成，延误变化应在 2% 以内"
assert abs(v["const_vs_perfect_gap_pct"]) < 3.0, "无信息常数预测应与完美预测相差不到 3%"
assert v["win60_vs_queue_pct"] > 50.0, "W 取 60 秒时应远差于只看排队"

print("\n这个算例回答不了什么：路口是单点、两相位、没有换相损失时间和行人、没有转向，而且仿真器里排队反馈几乎是理想的"
      "（绿灯一开就按饱和流量放行、没有损失时间，短周期没有代价），所以“只看排队”被抬得很高；真实自适应系统有检测盲区、"
      "有切换损失，预测的价值可能大一些。绿灯分配规则只试了两种（按流量比；排队加预测到达），换成预测排队长度或预测车队到达时刻的规则，"
      "预测的价值会不一样；预测窗口 W 是挑出来的；也没有算预测之外的成本（传感器、通信、维护）。"
      "这里只回答：在这个玩具路口，预测误差降一点，延误降多少。")

out(**v)
