"""算例 30.5.1：传感器多放几个值不值（30.5 节，智慧农业）。

一件事：**估全田平均产量，传感器多放一个能少多少误差；到哪一档就不值了；
地块的空间相关长度对这条曲线有没有影响。**

一块 64×64 的地（`make_field`，6 吨/公顷上下的虚拟产量，空间上平滑相关，标准差 1.2），
在地里随机放 n 个传感器，每个读数带标准差 0.35 的测量噪声，取平均去估全田平均产量（`sensor_estimate`）。
对每个 n 重复很多次，取估计误差的均方根（RMSE）。

写在跑之前的打算（跑完后哪些被推翻，在输出里逐条写明）：
  (1) 误差按 1/√n 下降：翻倍个数，误差降到 0.71 倍（少 29%）；
  (2) 每多一个传感器买到的越来越少，在显式的成本假设下，边际收益等于边际成本的那一档大约落在二三十个；
  (3) 空间相关长度越长，少数几个传感器就够了：RMSE 曲线随相关长度整体下移。

（(3) 的对照里用了一个本文件内的小函数 `rmse_grid` 做规则网格布点：位置不同，读数与噪声模型与 `sensor_estimate` 相同，
地块仍由 `make_field` 生成，没有另造数据。）
"""
import numpy as np

from _ch30 import make_field, pct_change, sensor_estimate
from bookout import out

NS = (1, 2, 4, 8, 16, 32, 64)
REPS = 400
NOISE = 0.35                                # sensor_estimate 的默认噪声
v = {"n_list": list(NS), "reps": REPS, "grid_n": 64, "noise_sd": NOISE}
f0 = make_field(0, 64, 8.0)
v["field_sd"] = float(f0.std())
v["field_mean"] = float(f0.mean())
v["sigma_eff"] = float(np.sqrt(v["field_sd"] ** 2 + NOISE ** 2))
print(f"一块 {v['grid_n']}×{v['grid_n']} 的地：真实全田平均 {v['field_mean']:.2f}，格点之间的标准差 {v['field_sd']:.2f}；传感器读数噪声标准差 {NOISE}；"
      f"每个个数重复 {REPS} 次。\n")


def rmse_random(field, n, reps=REPS):
    true = field.mean()
    e = np.array([sensor_estimate(field, n, seed=r) - true for r in range(reps)])
    return float(np.sqrt(np.mean(e * e)))


# ---------- (1) 误差随个数，基本地块（相关长度 8，5 块地平均）
FIELDS = 5
curve = []
for n in NS:
    rm = [rmse_random(make_field(s, 64, 8.0), n) for s in range(FIELDS)]
    curve.append(float(np.sqrt(np.mean(np.square(rm)))))
v["rmse"] = curve
for n, r in zip(NS, curve):
    v[f"rmse_n{n}"] = r
print("--- (1) 估计误差的均方根 vs 传感器个数（相关长度 8，5 块地各重复 400 次）---")
print("个数   RMSE     相对 1 个   相对上一档   每多一个传感器少的误差   1/√n 预测值")
prev = None
for n, r in zip(NS, curve):
    rel1 = r / curve[0]
    gain = f"{(prev[1] - r) / (n - prev[0]):.4f}" if prev else "      —"
    step = f"{pct_change(r, prev[1]):+.0f}%" if prev else "      —"
    pred = v["sigma_eff"] / np.sqrt(n)
    v[f"pred_n{n}"] = float(pred)
    v[f"gain_per_sensor_n{n}"] = float((prev[1] - r) / (n - prev[0])) if prev else None
    print(f"{n:>4}{r:9.3f}{rel1:11.2f}{step:>12}{gain:>20}{pred:16.3f}")
    prev = (n, r)
# 拟合 RMSE = a n^b
b, la = np.polyfit(np.log(NS), np.log(curve), 1)
v["fit_exponent"], v["fit_a"] = float(b), float(np.exp(la))
v["halving_pct"] = (2 ** v["fit_exponent"] - 1) * 100
v["halving_pct_theory"] = (2 ** -0.5 - 1) * 100
print(f"\n拟合 RMSE ∝ n^b：b = {v['fit_exponent']:.3f}（1/√n 对应 −0.5），系数 {v['fit_a']:.3f}（理论 {v['sigma_eff']:.3f}）。"
      f"**个数翻倍，误差平均变化 {v['halving_pct']:.1f}%**（理论 {v['halving_pct_theory']:.1f}%）。")
v["from1_to64"] = curve[-1] / curve[0]
print(f"从 1 个到 64 个（64 倍），误差只降到原来的 {v['from1_to64']:.3f} 倍（少 {(1 - v['from1_to64']) * 100:.0f}%）——**64 倍的传感器，换来八分之一的误差**。")
assert abs(v["fit_exponent"] + 0.5) < 0.05, "RMSE 应按 1/√n 下降（指数 −0.5±0.05）"
assert -32 < v["halving_pct"] < -26, "翻倍个数，误差少约 29%"

# ---------- 目标误差需要多少个
print("\n--- 误差降到目标需要多少个传感器（按 1/√n 外推到实测范围之外，并用实测点核对）---")
TARGETS = (0.4, 0.3, 0.2, 0.1)
v["targets"] = list(TARGETS)
need = {}
for t in TARGETS:
    n_need = (v["fit_a"] / t) ** (1 / -v["fit_exponent"])
    need[t] = float(n_need)
    v[f"need_t{int(round(t * 100))}"] = float(np.ceil(n_need))
    flag = "（在实测范围 1—64 以内）" if n_need <= NS[-1] else "（**超出实测范围，是外推**）"
    print(f"目标 RMSE {t:.2f}：约需 {int(np.ceil(n_need))} 个{flag}")
# 核对一个超出范围的点
chk_n = int(v["need_t10"])
chk = float(np.sqrt(np.mean([rmse_random(make_field(s, 64, 8.0), chk_n, 200) ** 2 for s in range(3)])))
v["check_n"], v["check_rmse"] = chk_n, chk
print(f"核对：实际放 {chk_n} 个，测得 RMSE {chk:.3f}（目标 {TARGETS[-1]:.2f}）——外推可用。")
assert abs(chk - 0.1) < 0.02
v["cells"] = int(64 * 64)
v["need10_share_pct"] = v["need_t10"] / v["cells"] * 100
print(f"（{chk_n} 个传感器是全部 {v['cells']} 个格点的 {v['need10_share_pct']:.1f}%。）")

# ---------- (2) 成本假设
C_SENS, W_ERR = 1.0, 200.0
v["cost_per_sensor"], v["value_per_rmse"] = C_SENS, W_ERR
print(f"\n--- (2) 成本假设（**显式假设，不是数据**）：每个传感器 {C_SENS:.0f} 个成本单位，每 1 吨/公顷的均方根误差折合 {W_ERR:.0f} 个成本单位 ---")
a_, b_ = v["fit_a"], v["fit_exponent"]
nn = np.arange(1, 129)
tot = nn * C_SENS + W_ERR * a_ * nn ** b_
n_star = int(nn[np.argmin(tot)])
v["n_star"] = n_star
v["n_star_closed"] = float((W_ERR * a_ * -b_ / C_SENS) ** (1 / (1 - b_)))
v["rmse_at_star"] = float(a_ * n_star ** b_)
v["total_at_star"], v["total_at_1"], v["total_at_64"] = float(tot[n_star - 1]), float(tot[0]), float(tot[63])
print("个数  拟合RMSE   边际收益(误差少·价值)  边际成本   净边际")
for n in (1, 2, 4, 8, 16, 24, n_star, 32, 48, 64):
    if n < 1:
        continue
    mg = W_ERR * a_ * (n ** b_ - (n + 1) ** b_)
    v[f"marg_n{n}"] = float(mg)
    print(f"{n:>4}{a_ * n ** b_:10.3f}{mg:20.3f}{C_SENS:12.1f}{mg - C_SENS:+10.3f}")
print(f"\n**边际收益 = 边际成本的那一档：约 {n_star} 个传感器**（解析解 {v['n_star_closed']:.1f}）；此时 RMSE {v['rmse_at_star']:.3f}，总成本 {v['total_at_star']:.0f}"
      f"（只放 1 个：{v['total_at_1']:.0f}；放 64 个：{v['total_at_64']:.0f}）。")
# 敏感性
print("\n最优个数对两个假设的敏感性（n* = 使‘传感器成本 + 误差折价’最小的整数个数）：")
print("每个传感器成本 \\ 每吨/公顷误差折价   " + "".join(f"{w:>8.0f}" for w in (50, 100, 200, 400, 800)))
for c in (0.25, 0.5, 1.0, 2.0, 4.0):
    row = []
    for w in (50, 100, 200, 400, 800):
        t_ = nn * c + w * a_ * nn ** b_
        k = int(nn[np.argmin(t_)])
        v[f"nstar_c{str(c).replace('.', 'p')}_w{w}"] = k
        row.append(f"{k:>8d}")
    print(f"{c:>26.2f}              " + "".join(row))
v["nstar_min"] = min(v[f"nstar_c{str(c).replace('.', 'p')}_w{w}"] for c in (0.25, 0.5, 1.0, 2.0, 4.0) for w in (50, 100, 200, 400, 800))
v["nstar_max"] = max(v[f"nstar_c{str(c).replace('.', 'p')}_w{w}"] for c in (0.25, 0.5, 1.0, 2.0, 4.0) for w in (50, 100, 200, 400, 800))
print(f"**原本打算（2）**：最优档大约在二三十个。**实测**：在基准假设下是 {n_star} 个；但换假设，最优个数从 {v['nstar_min']} 变到 {v['nstar_max']}"
      f"——**“值不值”完全是成本与价值假设的函数**，程序给的是形状（边际收益按 n 的 {b_ - 1:.1f} 次方递减），不是一个数。")
assert 15 <= n_star <= 40 and v["nstar_max"] > 4 * v["nstar_min"]
assert v["total_at_star"] < v["total_at_1"] and v["total_at_star"] < v["total_at_64"], "最优个数的总成本低于只放 1 个与放满 64 个"

# ---------- (3) 空间相关长度
print("\n--- (3) 地块空间相关长度（4 / 8 / 16）对曲线的影响：随机布点 ---")
LS = (4, 8, 16)
FIELDS3 = 12
print("相关长度      " + "".join(f"{n:>9}" for n in NS))
for ls in LS:
    row = []
    for n in NS:
        rm = [rmse_random(make_field(s, 64, float(ls)), n, 150) for s in range(FIELDS3)]
        r = float(np.sqrt(np.mean(np.square(rm))))
        v[f"rand_ls{ls}_n{n}"] = r
        row.append(r)
    print(f"{ls:>8}      " + "".join(f"{r:9.3f}" for r in row))
spread = [max(v[f"rand_ls{ls}_n{n}"] for ls in LS) / min(v[f"rand_ls{ls}_n{n}"] for ls in LS) for n in NS]
v["rand_ls_spread_max"] = float(max(spread))
print(f"**原本打算（3）**：相关长度越长，少数几个传感器就够了，曲线整体下移。**实测**：随机布点时，三条曲线几乎重合——"
      f"同一个 n 下，最大最小的比值最多 {v['rand_ls_spread_max']:.2f}（取样波动）。**不成立。**")
print("**原因**：随机布点估全田平均，误差的方差只取决于“格点之间的标准差”和读数噪声，与格点之间相关不相关无关"
      "（每个传感器都是一次独立的随机抽样）；相关长度改变的是**邻近传感器读的是不是同一个信息**，而随机布点不利用这一点。")
assert v["rand_ls_spread_max"] < 1.25, "随机布点：相关长度对 RMSE 几乎无影响"

# 对照：规则网格布点（本文件内的小函数，读数噪声模型与 sensor_estimate 相同）
print("\n--- (3 续) 对照：同样 n 个传感器，改成**规则网格**布点（k×k，k = 1、2、4、8；读数噪声同上）---")
def rmse_grid(field, k, reps=150):
    n = field.shape[0]
    pos = ((np.arange(k) + 0.5) * n / k).astype(int)
    xs, ys = np.meshgrid(pos, pos)
    base = field[xs, ys].ravel()
    g = np.random.default_rng(99 + k)
    est = np.array([np.mean(base + g.normal(0, NOISE, base.size)) for _ in range(reps)])
    return est - field.mean()
v["grid_ks"] = [1, 2, 4, 8]
print("相关长度   " + "".join(f"{k * k:>3d} 个(网格)  随机同数" for k in (1, 2, 4, 8)))
for ls in LS:
    row = []
    for k in (1, 2, 4, 8):
        errs = np.concatenate([rmse_grid(make_field(s, 64, float(ls)), k) for s in range(FIELDS3)])
        r = float(np.sqrt(np.mean(errs ** 2)))
        v[f"grid_ls{ls}_n{k * k}"] = r
        rr = v[f"rand_ls{ls}_n{k * k}"]
        row.append(f"{r:11.3f}{rr:9.3f}")
    print(f"{ls:>6}     " + "".join(f"{c:>20}" for c in row))
v["grid_gain_ls16_n16"] = v["rand_ls16_n16"] / v["grid_ls16_n16"]
v["grid_gain_ls4_n16"] = v["rand_ls4_n16"] / v["grid_ls4_n16"]
v["grid_gain_ls16_n64"] = v["rand_ls16_n64"] / v["grid_ls16_n64"]
v["grid_gain_ls4_n64"] = v["rand_ls4_n64"] / v["grid_ls4_n64"]
print(f"\n**改成这样写**：相关长度的好处**只有“布点有设计”时才拿得到**。16 个传感器：相关长度 16 时网格比随机好 {v['grid_gain_ls16_n16']:.1f} 倍，"
      f"相关长度 4 时只好 {v['grid_gain_ls4_n16']:.1f} 倍；64 个传感器时分别是 {v['grid_gain_ls16_n64']:.1f} 倍与 {v['grid_gain_ls4_n64']:.1f} 倍（此时网格布点的误差已落到读数噪声的地板 {v['noise_sd']} ÷ 8 = {v['noise_sd'] / 8:.3f} 上，倍数不再随相关长度拉开）。")
print("也就是说，相关性强的地块，**该省的是布点的随机性（用网格、分层），不是传感器的个数**；随机撒 n 个，强相关一点好处都没有。"
      "还要注意：网格布点之后，误差里“读数噪声 ÷ √n”那一项仍在，所以相关越强，误差越快撞到噪声地板。")
assert v["grid_gain_ls16_n16"] > 1.5 and v["grid_gain_ls16_n16"] > v["grid_gain_ls4_n16"], "相关越强，网格布点相对随机的好处越大"

print("\n这个算例回答不了什么：成本与价值的折算（每个传感器 1、每吨/公顷 200）是显式假设，不是数据，n* 随它们在一个数量级上变；"
      "估的只是全田平均，一个数；分区变量施肥、找病害斑块要的是图，那时误差的账完全不同（相关长度在那里起主要作用）；"
      "传感器的读数噪声被设成独立同分布，真实传感器有漂移、标定误差、堵塞，会让多放的收益比 1/√n 更差；"
      "地块是高斯平滑的白噪声，没有边界、沟渠、土壤类型的突变；也没有把时间维度（一季里多次估产）放进来。")

out(**{k.replace(".", "p"): x for k, x in v.items()})
