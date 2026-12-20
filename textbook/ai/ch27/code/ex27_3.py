"""算例 27.3.1：回测的四个陷阱，一个一个打开（27.3 节）。

一件事：**同一份数据、同一条规则，四个开关每打开一个，回测结果就往好里走一截；
四个一起打开，结果好得面目全非——而这四件事都不用改一个数字，只用改口径。**

四个开关：

1. **前视偏差**：决定今天持不持仓时，把**今天收盘才知道的收益**也算进信号里（一行代码的事）；
2. **幸存者偏差**：只保留“活到最后”的那一半标的（事后才知道谁活下来了）；
3. **不计交易成本**：把换手要付的那一点点抹掉；
4. **多次尝试里挑最好的**：在同一族规则里试 300 条，报样本内最好的那一条。

**本算例不报任何收益率、夏普比率或净值绝对值。** 报出来的只有两种东西：
“某个口径下的终值倍数**是基准口径的多少倍**”（无量纲的比值），以及“命中率差了多少个
**百分点**”。数据是合成的随机游走加一个很弱的可预测成分，规则是**随机挑出来的**，
不是策略建议。
"""
import numpy as np

from _ch27 import hit_rate, price_paths, random_rules, rule_signal, wealth_multiple
from bookout import T, out

N_ASSETS, N_STEPS, SEED = 60, 1500, 4
PREDICTABLE, DRIFT, COST, N_TRY = 0.06, 0.0002, 0.0008, 300
v = {"n_assets": N_ASSETS, "n_steps": N_STEPS, "predictable_ar1": PREDICTABLE,
     "drift_per_step": DRIFT, "cost_per_turn": COST, "n_try": N_TRY}

R = price_paths(N_ASSETS, N_STEPS, seed=SEED, predictable=PREDICTABLE, drift=DRIFT)
rules = random_rules(N_TRY, seed=SEED)
base_rule = rules[0]
v["rule_lookback"], v["rule_dir"] = base_rule["L"], base_rule["s"]
print(f"**显式假设**：{N_ASSETS} 条合成序列、{N_STEPS} 期；随机游走加一个很弱的一阶自回归"
      f"成分（系数 {PREDICTABLE}）；每换一次手扣 {COST * 1e4:.0f} 个基点。")
print(f"基准口径的那条规则是**随机挑的**（回看 {v['rule_lookback']} 期），不是推荐。")

alive = np.argsort(-R.sum(axis=0))[:N_ASSETS // 2]        # “活到最后”的那一半（事后才知道）
ALL = np.arange(N_ASSETS)
v["n_survivors"] = len(alive)


def run(sel, rule, look: bool, cost: float) -> tuple[float, float]:
    """返回（终值倍数的几何平均，命中率）。**终值倍数是中间量，只拿去做比值。**"""
    sub = R[:, sel]
    pos = rule_signal(sub, rule, lookahead=look)
    w = wealth_multiple(sub, pos, cost)
    hr = float(np.nanmean([hit_rate(sub[:, j], pos[:, j]) for j in range(sub.shape[1])]))
    return float(np.exp(np.mean(np.log(w)))), hr


def best_of(sel, look: bool, cost: float) -> tuple[float, float, int]:
    ws = np.array([run(sel, r, look, cost)[0] for r in rules])
    k = int(np.argmax(ws))
    w, hr = run(sel, rules[k], look, cost)
    return w, hr, k


w_base, hr_base = run(ALL, base_rule, False, COST)      # 基准：四个开关全关

# ---------- 一、四个开关各自贡献多少
SW = [("lookahead", T("① 前视偏差（用了当天收盘才知道的量）",
                      "① look-ahead (uses what is known only at today's close)")),
      ("survivor", T("② 幸存者偏差（只留活到最后的一半标的）",
                     "② survivorship (keep only the half that survived)")),
      ("nocost", T("③ 不计交易成本", "③ no trading costs")),
      ("bestof", T(f"④ 在 {N_TRY} 条规则里挑样本内最好的",
                   f"④ best in-sample of {N_TRY} rules"))]
print(f"\n开关                                       终值倍数是基准的   命中率变化")
for key, name in SW:
    if key == "lookahead":
        w, hr = run(ALL, base_rule, True, COST)
    elif key == "survivor":
        w, hr = run(alive, base_rule, False, COST)
    elif key == "nocost":
        w, hr = run(ALL, base_rule, False, 0.0)
    else:
        w, hr, k = best_of(ALL, False, COST)
        v["bestof_rule_idx"] = k
    v[f"ratio_{key}"] = w / w_base
    v[f"hit_pp_{key}"] = (hr - hr_base) * 100
    print(f"{name:<42}{v[f'ratio_{key}']:12.2f} 倍{v[f'hit_pp_{key}']:+13.1f} 个百分点")

for key, name in SW:
    assert v[f"ratio_{key}"] > 1.0, f"{name} 必须把结果往好里修，否则这一条被推翻了"
v["ratio_single_max"] = max(v[f"ratio_{k}"] for k, _ in SW)
v["worst_switch"] = min(SW, key=lambda s: v[f"ratio_{s[0]}"])[1]
v["ratio_single_min"] = min(v[f"ratio_{k}"] for k, _ in SW)
print(f"**四个开关单独打开，每一个都把结果往好里修**，"
      f"最狠的一个 {v['ratio_single_max']:.2f} 倍，最轻的一个也有 {v['ratio_single_min']:.2f} 倍。")

# ---------- 二、四个一起
w_all, hr_all, k_all = best_of(alive, True, 0.0)
v["ratio_all_four"] = w_all / w_base
v["hit_pp_all_four"] = (hr_all - hr_base) * 100
v["allfour_rule_idx"] = k_all
v["ratio_all_over_single"] = v["ratio_all_four"] / v["ratio_single_max"]
print(f"\n四个一起打开：终值倍数是基准的 **{v['ratio_all_four']:.0f} 倍**，"
      f"命中率 {v['hit_pp_all_four']:+.1f} 个百分点")
assert v["ratio_all_four"] > v["ratio_single_max"], \
    "全开的差距必须大于任一单项，否则这一条被推翻了"
print(f"  比最狠的单项还大 {v['ratio_all_over_single']:.0f} 倍——"
      f"**四个陷阱是相乘的，不是相加的**")

# ---------- 三、换个顺序打开，看“归因”靠不靠谱
print(f"\n同样四个开关，按顺序一个个加上去（累计是基准的多少倍）：")
seq = [("①", lambda: run(ALL, base_rule, True, COST)),
       ("①②", lambda: run(alive, base_rule, True, COST)),
       ("①②③", lambda: run(alive, base_rule, True, 0.0)),
       ("①②③④", lambda: best_of(alive, True, 0.0)[:2])]
prev = 1.0
for tag, fn in seq:
    w, _hr = fn()
    r = w / w_base
    v[f"cum_{len(tag)}"] = r
    print(f"  {tag:<6}累计 {r:12.2f} 倍（这一步又乘了 {r / prev:.2f} 倍）")
    prev = r
v["sum_of_singles"] = sum(v[f"ratio_{k}"] for k, _ in SW)
v["attrib_error"] = v["ratio_all_four"] / v["sum_of_singles"]
print(f"  四项单独贡献加起来是 {v['sum_of_singles']:.1f}，全开却是 {v['ratio_all_four']:.0f}——"
      f"差 {v['attrib_error']:.0f} 倍。**“这几项各占多少”这种归因在这里根本不成立。**")

print("\n这个算例回答不了什么：它不说“修掉这四件事以后策略行不行”——本书不给策略，"
      "也不报任何收益率；真实回测里还有停牌、涨跌停、成交量约束、分红除权、数据修订，"
      "每一样都能再造一个同样量级的偏差；合成数据里的那点可预测成分是我们自己放进去的，"
      "真市场里它存不存在、存多久，这个算例一个字也答不了。")

out(**v)
