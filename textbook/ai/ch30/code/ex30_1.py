"""算例 30.1.1：打不打得过“上周同一时刻”（30.1 节）。

一件事：**交通预测的学习模型，先要打赢历史平均；而历史平均有三种定义，差好几倍。**

在同一条合成走廊上（12 个检测器、28 天、每 5 分钟一个读数，最后 7 天当测试集，按时间划分）并排：
  * 三种历史平均：同星期几同时段 / 同时段（不分星期几）/ 总平均；
  * 学习模型两档：只看自己（self）、看上下游邻居（nb），各取 6/12/24 个滞后；
  * 第三档：把“同星期几同时段的历史平均”当成一个特征喂进去；
  * 预测时域两档：15 分钟（3 步）与 60 分钟（12 步）。
再单独报两件事：提升落在哪些时段；数据是插补过的——不插补、把缺失行剔掉，成绩差多少。

写在跑之前的打算（本算例要钉住的三句话；跑完后哪些被推翻，在输出里逐条写明）：
  (1) 纯学习模型（self、nb）打不过“同星期几同时段”的历史平均；
  (2) 把历史平均放进特征里，才在它之上多赚几个百分点——两个时域都赚；
  (3) 插补过的数据比不插补更好预测，论文成绩里有一部分是插补送的。
"""
import numpy as np

from _ch30 import (DAY_STEPS, historical_average, mae, make_corridor, make_xy, mape,
                   pct_change, ridge_fit, ridge_predict, rmse, split_by_time)
from bookout import out

SEEDS = (0, 1, 2)
HORIZONS = (3, 12)
LAGS = (6, 12, 24)
MODES = ("same_slot_weekday", "same_slot", "overall")
v = {"n_seeds": len(SEEDS), "test_days": 7, "step_min": 5}


def evaluate(d, H, lags, mask_rows=None):
    """返回测试集上的真值与各预测器的预测（都是同一批行）。"""
    ds = make_xy(d, H, lags)
    te = split_by_time(ds, d)
    tr = ~te
    cut = int(ds["t"][te].min())
    y = ds["y"]
    P = {}
    for m in MODES:
        P["ha_" + m] = historical_average(d, ds, te, m)
    ha_all = historical_average(d, ds, np.ones(y.size, bool), "same_slot_weekday", cut_t=cut)
    for f in ("self", "nb"):
        p = ridge_fit(ds[f][tr], y[tr])
        P[f] = ridge_predict(ds[f][te], p)
        X = np.hstack([ds[f], ha_all[:, None]])
        p2 = ridge_fit(X[tr], y[tr])
        P[f + "_ha"] = ridge_predict(X[te], p2)
    return ds, te, y[te], P


# ---------------------------------------------------------------- 主表（seed 0）
d0 = make_corridor(seed=0)
v["n_det"], v["days"], v["n_rows_total"] = d0["n_det"], d0["days"], int(d0["steps"] * d0["n_det"])
v["missing_rate_pct"] = float(d0["missing"].mean() * 100)
res = {}      # (H, lags) -> {名: MAE}
store = {}
for H in HORIZONS:
    for L in LAGS:
        ds, te, y, P = evaluate(d0, H, L)
        store[(H, L)] = (ds, te, y, P)
        res[(H, L)] = {k: mae(y, p) for k, p in P.items()}
        v[f"n_test_h{H}"] = int(y.size)
        v[f"n_train_h{H}"] = int((~te).sum())

print(f"合成走廊：{v['n_det']} 个检测器、{v['days']} 天、每 {v['step_min']} 分钟一个读数，"
      f"缺数 {v['missing_rate_pct']:.1f}%（默认线性插补）；最后 {v['test_days']} 天当测试集（按时间划分），"
      f"训练行 {v['n_train_h3']}、测试行 {v['n_test_h3']}")
print("MAE 单位：辆/小时，对的是**真实流量**（不是插补后的读数）；seed 0")

print("\n--- 三种历史平均并排（它们都叫“历史平均”）---")
print("预测时域    同星期几同时段   同时段(不分星期)   总平均   最弱/最强")
for H in HORIZONS:
    r = res[(H, 12)]
    a, b, c = r["ha_same_slot_weekday"], r["ha_same_slot"], r["ha_overall"]
    v[f"ha_wd_h{H}"], v[f"ha_slot_h{H}"], v[f"ha_all_h{H}"] = a, b, c
    v[f"ha_spread_h{H}"] = c / a
    v[f"ha_slot_over_wd_h{H}"] = b / a
    print(f"{H * 5:>4} 分钟 {a:14.1f}{b:18.1f}{c:12.1f}{c / a:10.1f} 倍")
assert v["ha_wd_h3"] < v["ha_slot_h3"] < v["ha_all_h3"]
print(f"**同样叫“历史平均基线”，MAE 最强与最弱差 {v['ha_spread_h3']:.1f} 倍**；"
      f"仅仅不分星期几，就比分星期几差 {v['ha_slot_over_wd_h3']:.1f} 倍——"
      f"一篇论文若拿“不分星期几”那个当基线，学习模型赢一大截不奇怪")

print("\n--- 学习模型与历史平均（同星期几同时段）---")
v["mape_floor"] = 50
print(f"时域   模型           滞后   MAE     RMSE    MAPE(流量≥{v['mape_floor']})  相对同星期几历史平均")
for H in HORIZONS:
    for L in LAGS:
        ds, te, y, P = store[(H, L)]
        ha = res[(H, L)]["ha_same_slot_weekday"]
        for name, key in (("只看自己", "self"), ("看邻居", "nb"),
                          ("自己+历史平均", "self_ha"), ("邻居+历史平均", "nb_ha")):
            m = res[(H, L)][key]
            v[f"mae_{key}_h{H}_l{L}"] = m
            v[f"rel_{key}_h{H}_l{L}"] = pct_change(m, ha)
            if L == 12:
                v[f"rmse_{key}_h{H}"] = rmse(y, P[key])
                v[f"mape_{key}_h{H}"] = mape(y, P[key])
                extra = f"{v[f'rmse_{key}_h{H}']:8.1f}{v[f'mape_{key}_h{H}']:11.1f}%   "
            else:
                extra = " " * 8 + " " * 11 + "    "
            print(f"{H * 5:>3}分  {name:<10}{L:>6}{m:9.1f}{extra}{v[f'rel_{key}_h{H}_l{L}']:+8.1f}%")
        if L == 12:
            v[f"rmse_ha_h{H}"] = rmse(y, P["ha_same_slot_weekday"])
            v[f"mape_ha_h{H}"] = mape(y, P["ha_same_slot_weekday"])
            print(f"{H * 5:>3}分  {'历史平均(同星期几)':<8}{L:>3}{ha:9.1f}{v[f'rmse_ha_h{H}']:8.1f}"
                  f"{v[f'mape_ha_h{H}']:11.1f}%   {0.0:+8.1f}%")

# ---------- 结论 (1)：纯学习模型打不过
for H in HORIZONS:
    for L in LAGS:
        r = res[(H, L)]
        assert r["self"] > r["ha_same_slot_weekday"], "纯学习（只看自己）应当输给同星期几历史平均"
        assert r["nb"] > r["ha_same_slot_weekday"], "纯学习（看邻居）应当输给同星期几历史平均"
v["best_pure_h3"] = min(res[(3, L)][k] for L in LAGS for k in ("self", "nb"))
v["best_pure_h12"] = min(res[(12, L)][k] for L in LAGS for k in ("self", "nb"))
v["best_pure_vs_ha_h3_pct"] = pct_change(v["best_pure_h3"], v["ha_wd_h3"])
v["best_pure_vs_ha_h12_pct"] = pct_change(v["best_pure_h12"], v["ha_wd_h12"])
v["n_pure_models"] = len(HORIZONS) * len(LAGS) * 2
print(f"\n**(1) 成立**：{v['n_pure_models']} 组纯学习模型里没有一组打得过同星期几的历史平均。"
      f"最好的一组在 15 分钟时域比它差 {v['best_pure_vs_ha_h3_pct']:+.0f}%，在 60 分钟时域差 {v['best_pure_vs_ha_h12_pct']:+.0f}%。"
      f"一个解释：走廊的周期性占了绝大部分变化，线性模型手里只有时刻的正弦余弦，画不出一天里那两个峰的形状（把历史平均喂进去，差距就没了）。")

# ---------- 结论 (2)：把历史平均放进去
print("\n--- 把历史平均当特征：到底在“谁”之上多赚了多少？---")
print("“提升”必须说是相对哪个基线。同一个模型（邻居+历史平均，滞后 12）：")
for H in HORIZONS:
    r = res[(H, 12)]
    v[f"gain_vs_ha_h{H}"] = -pct_change(r["nb_ha"], r["ha_same_slot_weekday"])
    v[f"gain_vs_pure_h{H}"] = -pct_change(r["nb_ha"], r["nb"])
    v[f"gain_vs_slot_h{H}"] = -pct_change(r["nb_ha"], r["ha_same_slot"])
    v[f"gain_vs_all_h{H}"] = -pct_change(r["nb_ha"], r["ha_overall"])
    print(f"  {H * 5:>2} 分钟：MAE {r['nb_ha']:.1f}；相对同星期几历史平均少 {v[f'gain_vs_ha_h{H}']:.1f}%；"
          f"相对纯学习（看邻居）少 {v[f'gain_vs_pure_h{H}']:.1f}%；"
          f"相对不分星期几的历史平均少 {v[f'gain_vs_slot_h{H}']:.1f}%；相对总平均少 {v[f'gain_vs_all_h{H}']:.1f}%")

# 多个 seed 看稳不稳
g3, g12, gs3 = [], [], []
for sd in SEEDS:
    d = make_corridor(seed=sd)
    for H, store_g in ((3, g3), (12, g12)):
        ds, te, y, P = evaluate(d, H, 12)
        store_g.append(-pct_change(mae(y, P["nb_ha"]), mae(y, P["ha_same_slot_weekday"])))
        if H == 3:
            gs3.append(pct_change(mae(y, P["nb"]), mae(y, P["ha_same_slot_weekday"])))
v["seed_gain_h3_mean"], v["seed_gain_h3_min"], v["seed_gain_h3_max"] = float(np.mean(g3)), float(min(g3)), float(max(g3))
v["seed_gain_h12_mean"], v["seed_gain_h12_min"], v["seed_gain_h12_max"] = float(np.mean(g12)), float(min(g12)), float(max(g12))
v["seed_pure_gap_h3_min"] = float(min(gs3))
print(f"换 {len(SEEDS)} 个随机种子重造走廊：15 分钟时域提升 {v['seed_gain_h3_mean']:.1f}%"
      f"（{v['seed_gain_h3_min']:.1f}%—{v['seed_gain_h3_max']:.1f}%）；"
      f"60 分钟时域提升 {v['seed_gain_h12_mean']:.1f}%（{v['seed_gain_h12_min']:.1f}%—{v['seed_gain_h12_max']:.1f}%）")
assert min(g3) > 0, "把历史平均放进去，15 分钟时域在每个种子上都应小有提升"

# ---------- 原本打算 vs 实测：时域
v["horizon_collapse_ratio"] = v["gain_vs_ha_h12"] / max(v["gain_vs_ha_h3"], 1e-9)
print(f"\n**原本打算写（结论 2）**：把历史平均放进特征，两个时域都比它多赚几个百分点。")
print(f"**实测**：15 分钟时域多赚 {v['gain_vs_ha_h3']:.1f}%，成立；"
      f"但 60 分钟时域只多赚 {v['gain_vs_ha_h12']:.1f}%（三个种子 {v['seed_gain_h12_min']:.1f}%—{v['seed_gain_h12_max']:.1f}%），"
      f"是 15 分钟时域的 {v['horizon_collapse_ratio']:.2f} 倍——**几乎没有**。")
print(f"**改成这样写**：时域越长，近几步的读数对预测越没用（60 分钟之后的流量，"
      f"当前读数几乎说明不了什么），学习模型能贡献的只剩周期本身，而周期历史平均已经给全了。"
      f"同时纯学习模型的差距反而拉大：15 分钟差 {v['best_pure_vs_ha_h3_pct']:+.0f}%，60 分钟差 {v['best_pure_vs_ha_h12_pct']:+.0f}%。"
      f"**所以“时空模型赢了”只可能在短时域成立，而且赢的是“历史平均 + 一点点”。**")
assert v["gain_vs_ha_h12"] < v["gain_vs_ha_h3"], "时域拉长后相对历史平均的提升应当缩小"
assert v["gain_vs_ha_h12"] < 1.0, "60 分钟时域提升应小于 1%（实测如此）"

# ---------- 提升落在哪些时段
ds, te, y, P = store[(3, 12)]
tt = ds["t"][te]
jj = ds["det"][te]
H = 3
slot_t = (tt + H) % DAY_STEPS
hour_t = slot_t * 5 / 60.0
peak = ((hour_t >= 7) & (hour_t < 10)) | ((hour_t >= 17) & (hour_t < 20))
night = (hour_t < 5) | (hour_t >= 22)
inc = d0["incident"][tt + H, jj]
we = ((tt + H) // DAY_STEPS) % 7 >= 5
groups = {"早晚高峰(7-10,17-20 点)": peak, "夜间(22-5 点)": night,
          "出事故的行": inc, "没出事故的行": ~inc, "周末": we}
print("\n--- 提升落在哪些时段（15 分钟时域，邻居+历史平均 对 同星期几历史平均）---")
print("分组                      行数    历史平均MAE   邻居+HA MAE   提升")
keys = {"早晚高峰(7-10,17-20 点)": "peak", "夜间(22-5 点)": "night", "出事故的行": "inc",
        "没出事故的行": "noinc", "周末": "weekend"}
for name, msk in groups.items():
    a = mae(y[msk], P["ha_same_slot_weekday"][msk])
    b = mae(y[msk], P["nb_ha"][msk])
    k = keys[name]
    v[f"grp_{k}_n"], v[f"grp_{k}_ha"], v[f"grp_{k}_nbha"] = int(msk.sum()), a, b
    v[f"grp_{k}_gain"] = -pct_change(b, a)
    print(f"{name:<22}{int(msk.sum()):8d}{a:13.1f}{b:14.1f}{v[f'grp_{k}_gain']:+8.1f}%")
print(f"事故行的 MAE 是没事故行的 {v['grp_inc_ha'] / v['grp_noinc_ha']:.1f} 倍（历史平均），"
      f"邻居+HA 的提升在事故行是 {v['grp_inc_gain']:.1f}%、在没事故行是 {v['grp_noinc_gain']:.1f}%。")
v["inc_over_noinc_ha"] = v["grp_inc_ha"] / v["grp_noinc_ha"]
v["inc_share_pct"] = float(inc.mean() * 100)
assert v["grp_inc_ha"] > v["grp_noinc_ha"], "事故行应更难预测"
if v["grp_inc_gain"] > v["grp_noinc_gain"] + 1.0:
    v["gain_concentrated_in_incidents"] = True
    print(f"**提升集中在事故行**：事故行只占测试行的 {v['inc_share_pct']:.1f}%，"
          f"可见“多赚的那几个点”主要来自事故——这恰好是近几步读数有用（周期里没有）的地方。")
else:
    v["gain_concentrated_in_incidents"] = False
    print(f"提升在事故行与没事故行上差别不大（事故行占 {v['inc_share_pct']:.1f}%）。")

# ---------- 插补送了多少
print("\n--- 数据是插补过的：不插补、把缺失行剔掉，成绩差多少？---")
H, L = 3, 12
d_imp = make_corridor(seed=0, impute=True)
d_raw = make_corridor(seed=0, impute=False)
miss = d_imp["missing"]
assert np.array_equal(miss, d_raw["missing"]) and np.array_equal(d_imp["flow"], d_raw["flow"])
dsr = make_xy(d_raw, H, L)
dsi = make_xy(d_imp, H, L)
te = split_by_time(dsi, d_imp)
tr = ~te
tt, jj = dsi["t"], dsi["det"]


def window_has_missing(scope):
    """这一行的特征窗口（本检测器，scope='nb' 时含上下游邻居）里有没有被插补过的读数。"""
    bad = np.zeros(tt.size, bool)
    for k in range(L):
        for dj in ((0,) if scope == "self" else (-1, 0, 1)):
            j2 = jj + dj
            ok = (j2 >= 0) & (j2 < d_imp["n_det"])
            bad[ok] |= miss[tt[ok] - k, j2[ok]]
    return bad


v["window_lags"] = L
v["n_window_det"] = 3
for scope, name in (("self", "只看自己"), ("nb", "看邻居")):
    bad = window_has_missing(scope)
    clean_raw = ~np.isnan(dsr[scope]).any(axis=1)
    assert np.array_equal(clean_raw, ~bad), "不插补的数据里 NaN 的行应与插补掩码一致"
    y_all = dsi["y"]
    # 甲：插补，训练与测试都用全部行
    pa = ridge_fit(dsi[scope][tr], y_all[tr])
    pred_a = ridge_predict(dsi[scope][te], pa)
    ha_te = historical_average(d_imp, dsi, te, "same_slot_weekday")
    mae_a = mae(y_all[te], pred_a)
    mae_bad = mae(y_all[te][bad[te]], pred_a[bad[te]])
    mae_clean = mae(y_all[te][~bad[te]], pred_a[~bad[te]])
    ha_bad = mae(y_all[te][bad[te]], ha_te[bad[te]])
    ha_clean = mae(y_all[te][~bad[te]], ha_te[~bad[te]])
    # 乙：不插补，把有缺失的行从训练与测试里都剔掉
    keep_tr, keep_te = tr & clean_raw, te & clean_raw
    pc = ridge_fit(dsr[scope][keep_tr], y_all[keep_tr])
    mae_raw = mae(y_all[keep_te], ridge_predict(dsr[scope][keep_te], pc))
    v[f"imp_{scope}_all"], v[f"imp_{scope}_bad"], v[f"imp_{scope}_clean"] = mae_a, mae_bad, mae_clean
    v[f"raw_{scope}_clean"] = mae_raw
    v[f"imp_{scope}_ha_clean"], v[f"imp_{scope}_ha_bad"] = ha_clean, ha_bad
    v[f"imp_{scope}_dropped_te_pct"] = float(bad[te].mean() * 100)
    v[f"imp_{scope}_dropped_tr_pct"] = float((~clean_raw[tr]).mean() * 100)
    v[f"imp_{scope}_same_rows_diff_pct"] = pct_change(mae_clean, mae_raw)
    v[f"imp_{scope}_rowset_diff_pct"] = pct_change(mae_a, mae_raw)
    v[f"imp_{scope}_ratio_bad"], v[f"imp_{scope}_ratio_clean"] = mae_bad / ha_bad, mae_clean / ha_clean
    print(f"【{name}，滞后 {L}】不插补就得剔掉窗口里有缺口的行：测试行剔掉 {v[f'imp_{scope}_dropped_te_pct']:.1f}%、"
          f"训练行剔掉 {v[f'imp_{scope}_dropped_tr_pct']:.1f}%")
    print(f"   同一批干净测试行上：插补版模型 MAE {mae_clean:.2f}，不插补版模型 MAE {mae_raw:.2f}，"
          f"差 {v[f'imp_{scope}_same_rows_diff_pct']:+.1f}%")
    print(f"   换成插补版的全部测试行：MAE {mae_a:.2f}，比不插补剔缺失行的 {mae_raw:.2f} 高 {v[f'imp_{scope}_rowset_diff_pct']:+.1f}%"
          f"（行不是同一批）")
    print(f"   窗口含插补读数的行：模型 {mae_bad:.2f}、历史平均 {ha_bad:.2f}（模型/历史平均 {v[f'imp_{scope}_ratio_bad']:.3f}）；"
          f"干净行：模型 {mae_clean:.2f}、历史平均 {ha_clean:.2f}（{v[f'imp_{scope}_ratio_clean']:.3f}）")
    assert abs(v[f"imp_{scope}_same_rows_diff_pct"]) < 2.0, "同一批行上，插补与否对 MAE 的影响应小于 2%（实测如此）"

print("\n**原本打算写（结论 3）**：插补过的数据比不插补更好预测，论文成绩里有一部分是插补送的。")
print(f"**实测**：在**同一批干净行**上，插补版与不插补版的 MAE 只差 {v['imp_self_same_rows_diff_pct']:+.1f}%（只看自己）、"
      f"{v['imp_nb_same_rows_diff_pct']:+.1f}%（看邻居），插补并没有把成绩抬高；"
      f"窗口里含插补读数的行反而更难（模型相对历史平均是 {v['imp_nb_ratio_bad']:.3f}，干净行 {v['imp_nb_ratio_clean']:.3f}），"
      f"没有看到“插补里混进了未来信息所以变好预测”的迹象。")
print(f"**改成这样写**：这套合成数据里，{v['missing_rate_pct']:.0f}% 的随机短缺口，线性插补**没有**送分。真正会变的是**行数**："
      f"把窗口（{v['window_lags']} 个滞后 × 上下游共 {v['n_window_det']} 个检测器）里有缺口的行剔掉，测试行只剩 {100 - v['imp_nb_dropped_te_pct']:.0f}%（看邻居）；"
      f"只看自己也剔掉 {v['imp_self_dropped_te_pct']:.0f}%。**所以“剔掉缺失行”首先是把测试集砍小、换了一批行**"
      f"（历史平均在干净行上 {v['imp_nb_ha_clean']:.1f}、在缺口行上 {v['imp_nb_ha_bad']:.1f}，难度只差 "
      f"{pct_change(v['imp_nb_ha_bad'], v['imp_nb_ha_clean']):.1f}%，这里并不是主要问题；"
      f"但剔掉的比例一旦到九成，剩下的行在一天里、在事故上的分布就很可能和全体不同）。"
      f"论文报成绩时必须写明：缺失怎么处理、剔掉了多少行、评的是哪一批行。")
v["raw_vs_imp_abs_diff"] = abs(v["imp_nb_all"] - v["raw_nb_clean"])

print("\n这个算例回答不了什么：数据是合成的，周期是三个高斯峰加周末系数，所以历史平均天然很强；"
      "真实路网（METR-LA、PEMS 等）有天气、节假日、施工，历史平均弱得多，提升的数不能搬过去。"
      "模型只是岭回归，不是时空图神经网络——这里证明的是“基线必须先算”，不是“图模型没用”；"
      "本算例也没有换更强的学习模型去试能否反超，没有算计算成本，更没有碰到预测之后的决策（见算例 30.1.2）。")

out(**v)
