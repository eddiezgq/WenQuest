"""算例 27.4.1：在**纯随机**的数据上，总能挑出一条“很好”的规则（27.4 节）。

一件事：**“样本内最好的那一条”这句话里，“最好”是试出来的，不是学出来的。
试的次数越多，样本内看着越好；样本外一分钱也不多。**

本算例的数据是**纯随机游走**（可预测成分设为 0，漂移设为 0，交易成本设为 0）——
也就是说，**任何规则的期望表现都一模一样**，差别全部来自运气。可只要在一族随机规则里
挑样本内最好的那条，它在样本内就会明显好过同族的平均水平。

为了不被单次运气骗（挑出来的那条在样本外也可能碰巧好），本算例独立重做
40 次，报的是 40 次的平均。所有的数都是**无量纲的倍数**：
“这条规则的终值倍数 ÷ 同族 600 条规则终值倍数的几何平均”。**不报任何收益率。**
"""
import numpy as np

from _ch27 import price_paths, random_rules, rule_signal, wealth_multiple
from bookout import out

N_REP, N_ASSETS, N_IN, N_OUT, N_RULES = 40, 6, 800, 800, 600
KS = [5, 10, 25, 50, 100, 200, 400, 600]
v = {"n_rep": N_REP, "n_assets": N_ASSETS, "n_in": N_IN, "n_out": N_OUT,
     "n_rules": N_RULES, "predictable_ar1": 0.0, "drift_per_step": 0.0,
     "cost_per_turn": 0.0}
print(f"**显式假设**：数据是纯随机游走（自回归系数 0、漂移 0、交易成本 0），"
      f"所以**任何规则的期望表现都一样**；{N_RULES} 条随机规则，"
      f"样本内 {N_IN} 期、样本外 {N_OUT} 期，独立重做 {N_REP} 次。")


def family(R: np.ndarray, rules: list[dict]) -> np.ndarray:
    """一族规则在一段数据上的终值倍数（**中间量，只拿去做比值**）。"""
    return np.array([float(np.exp(np.mean(np.log(
        wealth_multiple(R, rule_signal(R, r), 0.0))))) for r in rules])


best_in, best_out = [], []
curve_in = {k: [] for k in KS}
curve_out = {k: [] for k in KS}
for rep in range(N_REP):
    R = price_paths(N_ASSETS, N_IN + N_OUT, seed=4100 + rep, predictable=0.0, drift=0.0)
    rules = random_rules(N_RULES, seed=4200 + rep)
    w_in = family(R[:N_IN], rules)
    w_out = family(R[N_IN:], rules)
    base_in = float(np.exp(np.mean(np.log(w_in))))      # 同族的平均水平 = 基准
    base_out = float(np.exp(np.mean(np.log(w_out))))
    r_in, r_out = w_in / base_in, w_out / base_out
    for k in KS:
        j = int(np.argmax(w_in[:k]))
        curve_in[k].append(r_in[j])
        curve_out[k].append(r_out[j])
    j = int(np.argmax(w_in))
    best_in.append(r_in[j])
    best_out.append(r_out[j])

v["is_best_ratio"] = float(np.mean(best_in))
v["oos_ratio"] = float(np.mean(best_out))
v["is_edge_pct"] = (v["is_best_ratio"] - 1) * 100
v["oos_edge_pct"] = (v["oos_ratio"] - 1) * 100
v["edge_kept_pct"] = 100.0 * v["oos_edge_pct"] / v["is_edge_pct"]
v["oos_sd"] = float(np.std(best_out))
print(f"\n在 {N_RULES} 条随机规则里挑样本内最好的那条（{N_REP} 次平均）：")
print(f"  样本内：同族平均水平的 {v['is_best_ratio']:.3f} 倍"
      f"（高出 {v['is_edge_pct']:.1f}%）")
print(f"  样本外：同族平均水平的 {v['oos_ratio']:.3f} 倍"
      f"（高出 {v['oos_edge_pct']:.1f}%，单次的标准差 {v['oos_sd']:.3f}）")
assert v["is_best_ratio"] > 1.05, "样本内必须明显好过基准，否则这个演示不成立"
assert abs(v["oos_edge_pct"]) < 0.35 * v["is_edge_pct"], \
    "样本外的优势必须基本消失，否则这一条被推翻了"
print(f"  **样本内那点优势，样本外只剩 {abs(v['edge_kept_pct']):.0f}%"
      f"{'（而且方向还反了）' if v['oos_edge_pct'] < 0 else ''}——基本全没了。**"
      f"数据里本来就没有任何可预测的东西，所以这点优势从头到尾都是运气。")

# ---------- 试的次数与“样本内最好值”的关系
print(f"\n试了多少条规则   样本内最好值（倍）   同一条在样本外（倍）")
for k in KS:
    v[f"is_best_k{k}"] = float(np.mean(curve_in[k]))
    v[f"oos_k{k}"] = float(np.mean(curve_out[k]))
    print(f"{k:>12}{v[f'is_best_k{k}']:18.3f}{v[f'oos_k{k}']:20.3f}")
v["is_growth"] = v[f"is_best_k{KS[-1]}"] / v[f"is_best_k{KS[0]}"]
v["oos_spread"] = max(v[f"oos_k{k}"] for k in KS) - min(v[f"oos_k{k}"] for k in KS)
assert v[f"is_best_k{KS[-1]}"] > v[f"is_best_k{KS[0]}"], \
    "试得越多，样本内最好值必须越高——这就是多重比较"
print(f"**从试 {KS[0]} 条到试 {KS[-1]} 条，样本内最好值一路往上长"
      f"（{v['is_growth']:.2f} 倍）；样本外那一列从头到尾在 1 附近横着走"
      f"（上下只差 {v['oos_spread']:.3f}）。**")
print("这条线之所以往上，和模型好不好毫无关系：600 个随机数里的最大值，本来就比 5 个里的大。")

# ---------- 把它折成一句能用的话
v["n_single_test"] = 1
v["is_edge_single"] = float(np.mean(curve_in[5])) - 1
print(f"\n所以“这条规则样本内比基准好 {v['is_edge_pct']:.0f}%”这句话，"
      f"在没说清**试过多少条**之前，一点信息量都没有。"
      f"报回测必须同时报搜索次数——这与 27.1 节“报指标必须同时报阈值”是同一件事。")

print("\n这个算例回答不了什么：它证明不了“真实市场里没有可预测成分”——它只说明，"
      "在**确实没有**的数据上，这套挑选流程照样能挑出好看的东西，所以好看本身不是证据；"
      "要把运气和真本事分开，需要的是预先登记的假设、样本外与样本内同等规模的检验，"
      "以及对搜索次数的显式校正，这些都超出本算例的范围。")

out(**v)
