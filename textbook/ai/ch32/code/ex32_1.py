"""算例 32.1.1：外推的误差有多宽，以及双对数纸怎么骗人（32.1 节）。

三件事：

  1. **对数纸上多直都不算数。** 同一组数据，对数空间的决定系数 0.99 开外，
     换成线性空间的相对误差就不是那么回事。
  2. **外推的区间随跨度张开，但张得慢得吓人**——跨度从 10 倍拉到 1000 倍，
     区间只宽了两成。这不是好消息：它意味着那个算得出来的不确定度，
     **只覆盖"假设这条规律继续成立"这一种不确定**；规律本身会不会拐弯，它一点也盖不住。
  3. **拟合窗口换一段，外推差几倍。** 同一条曲线，用前半段拟和用后半段拟，
     外推到同一个点能差出一个量级——而两段的决定系数都很好看。

本算例全部用合成数据：一条带噪声的幂律，以及一条**在中途拐了弯**的同族曲线。
拐弯这件事是现实的常态（32.1 节用真实年表证明），这里先把机理说清楚。
"""
import numpy as np

from _ch32 import (bend, curve, extrapolate, fit_loglinear, loglog_vs_linear,
                   synth_powerlaw)
from bookout import out

SEED = 0
v = {}

# ================================================================ 一、对数纸会骗人
x, y = synth_powerlaw(SEED, n=14, x0=1e2, x1=1e5, noise_log=0.10)
f = fit_loglinear(x, y)
d = loglog_vs_linear(x, y, f)

v["n_points"] = f["n"]
v["x_min"] = f["x_min"]
v["x_max"] = f["x_max"]
v["x_decades"] = float(np.log10(f["x_max"] / f["x_min"]))
v["exponent"] = f["b"]
v["r2_log"] = d["r2_log"]
v["mean_rel_err"] = d["mean_rel_err"]
v["max_rel_err"] = d["max_rel_err"]
v["worst_factor"] = d["worst_factor"]

print(f"一条带噪声的幂律：{v['n_points']} 个点，x 跨 {v['x_decades']:.0f} 个数量级，"
      f"拟出来的指数 {v['exponent']:+.3f}。")
print(f"**对数空间的决定系数 {v['r2_log']:.4f}**——在双对数纸上，这条线直得没话说。")
print(f"换成线性空间：平均相对误差 {v['mean_rel_err']:.1%}，最大 {v['max_rel_err']:.1%}"
      f"（最差那个点差 {v['worst_factor']:.2f} 倍）。")
print("  **同一条拟合，两把尺子。** 决定系数之所以好看，是因为分母里有几个数量级的"
      "变化；它量的是“这条线大体朝哪个方向”，不是“这个数准不准”。")
assert v["r2_log"] > 0.97 and v["mean_rel_err"] > 0.03, \
    "要的就是“对数空间很好、线性空间不那么好”这个反差"

# ================================================================ 二、外推区间随跨度张开
print("\n【外推到更远的地方，区间张开多少】")
print("  外推跨度（倍）   点估计      区间下界     区间上界    上界/下界")
targets = np.array([2.0, 5.0, 10.0, 100.0, 1000.0]) * f["x_max"]
e = extrapolate(x, y, targets, seed=SEED)
for i, t in enumerate(targets):
    span = e["span"][i]
    tag = f"{int(round(span)):04d}"
    v[f"span_{tag}_point"] = float(e["point"][i])
    v[f"span_{tag}_lo"] = float(e["lo"][i])
    v[f"span_{tag}_hi"] = float(e["hi"][i])
    v[f"span_{tag}_band"] = float(e["band_ratio"][i])
    print(f"{span:10.0f}     {e['point'][i]:10.4g}{e['lo'][i]:13.4g}"
          f"{e['hi'][i]:13.4g}{e['band_ratio'][i]:12.2f}")
v["band_at_10x"] = v["span_0010_band"]
v["band_at_1000x"] = v["span_1000_band"]
v["band_growth"] = v["band_at_1000x"] / v["band_at_10x"]
print(f"\n外推 10 倍时上下界差 {v['band_at_10x']:.2f} 倍，外推 1000 倍时差 "
      f"{v['band_at_1000x']:.2f} 倍——跨度拉大 100 倍，区间只宽了 "
      f"{(v['band_growth'] - 1):.0%}。")
print("**这一条和预想的不一样，照实写。** 原以为外推区间会随跨度迅速张开，"
      "读者一眼就能看出远处不可信。实测它张得很慢，于是**外推 1000 倍的那个数，"
      "看上去和外推 10 倍的一样有把握**。")
print("  原因不难想：这个区间只覆盖两件事——拟合用的点有限、残差有散布。"
      "两件都随跨度长得很慢。它**覆盖不了**最要紧的那一件："
      "这条规律在外推的那一段里会不会拐弯。下面就看这一件。")
assert v["band_at_1000x"] > v["band_at_10x"], "跨度越大，区间应当越宽"
assert v["band_growth"] < 2.0, "区间张得很慢——这正是本节要钉住的、与预想相反的那一点"

# ================================================================ 三、换一段窗口拟，外推差几倍
print("\n【同一条曲线，换一段来拟】")
half = x.size // 2
f_early = fit_loglinear(x[:half], y[:half])
f_late = fit_loglinear(x[half:], y[half:])
tgt = np.array([1e7])
p_early = float(curve(f_early, tgt)[0])
p_late = float(curve(f_late, tgt)[0])
v["r2_early"] = f_early["r2_log"]
v["r2_late"] = f_late["r2_log"]
v["b_early"] = f_early["b"]
v["b_late"] = f_late["b"]
v["pred_early"] = p_early
v["pred_late"] = p_late
v["window_factor"] = max(p_early / p_late, p_late / p_early)
v["target_x"] = float(tgt[0])
print(f"前半段：指数 {v['b_early']:+.3f}，决定系数 {v['r2_early']:.4f}；"
      f"后半段：指数 {v['b_late']:+.3f}，决定系数 {v['r2_late']:.4f}。")
print(f"两段各自外推到 x = {v['target_x']:.0e}：{p_early:.4g} 对 {p_late:.4g}，"
      f"**差 {v['window_factor']:.1f} 倍**，而两段的决定系数都在 {min(v['r2_early'], v['r2_late']):.2f} 以上。")
assert v["window_factor"] > 1.5, "换窗口应当带来明显的差别"
print("  所以报一个外推，**必须同时报用哪一段拟的**。只给一条线和一个 R²，读者无从判断。")

# ================================================================ 四、拐弯：区间盖不住的那一种错
print("\n【区间盖不住的那一种错：规律本身拐了弯】")
xb = np.exp(np.linspace(np.log(1e2), np.log(1e7), 26))
_g = np.random.default_rng(SEED + 4242)
yb_straight = 3.0 * xb ** (-0.35) * np.exp(_g.normal(0, 0.10, xb.size))
yb = bend(xb, yb_straight, x_bend=1e5, new_b=-0.12)
m = xb <= 1e5
e2 = extrapolate(xb[m], yb[m], np.array([1e7]), seed=SEED)
pred = float(e2["point"][0])
real = float(yb[-1])
v["bend_at"] = 1e5
v["bend_pred"] = pred
v["bend_real"] = real
v["bend_factor"] = max(pred / real, real / pred)
v["bend_lo"] = float(e2["lo"][0])
v["bend_hi"] = float(e2["hi"][0])
v["bend_inside"] = bool(e2["lo"][0] <= real <= e2["hi"][0])
print(f"一条同族的曲线，在 x = {v['bend_at']:.0e} 之后指数从 −0.35 变成 −0.12。"
      f"只用拐弯之前的点外推到 x = 1e+07：预测 {pred:.4g}，实际 {real:.4g}，"
      f"**差 {v['bend_factor']:.1f} 倍**。")
print(f"而外推区间是 [{v['bend_lo']:.4g}, {v['bend_hi']:.4g}]——"
      f"真值{'落在区间内' if v['bend_inside'] else '**根本不在区间里**'}。")
assert not v["bend_inside"], "拐弯之后真值应当落在区间外——这正是本节要钉死的一点"
print("  **这就是外推最危险的地方**：你算得出来的那个不确定度，不包含真正会出错的那一项。"
      "区间给人一种“我已经把不确定算进去了”的安心，而它算的不是那件事。")

print("\n**这个算例回答不了什么**：它只用了合成数据，拐弯的位置与幅度都是我设的；"
      "它不能说明任何一条真实的规律会不会拐、什么时候拐。"
      "下一个算例改用一条已经走完的真实年表来检验外推——那才是能说话的证据。")

out(**v)
