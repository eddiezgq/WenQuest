"""第 30 章（智慧城市与公共服务）共用的玩具城市。

全章纪律：**只用 numpy 与标准库，不依赖任何机器学习库、不联网、不下载任何数据**。
公开数据集与法规里的数一律走 `tab30_1.py`，本文件与各算例**只用合成数据**。

本章的城市由四件东西组成，各算例取用其中一两件：

  1. **一条走廊上的若干检测器**（30.1、30.6 节）——每 5 分钟一个流量读数，
     有周期（工作日/周末、早晚高峰）、有事件（事故、施工）、**有缺数**；
  2. **一串信号灯路口**（30.1 节）——主路与支路交汇，可以定时、感应、自适应；
  3. **一城人的行踪**（30.2 节）——每人一串（时间, 地点）记录，用来算可识别性；
  4. **一套预警**（30.4 节）——阈值、虚警、居民响应率。

贯穿全章的两条主线：

  **主线一：预测准不等于控制好。** 流量预测误差降一成，接到信号控制上能换来多少延误下降？
  本章把这两件事分别算出来并排摆（算例 30.1 与 30.2）——这一笔账在"智慧交通"的宣传里
  几乎从来不算。

  **主线二：平均改进可能是最差那一组的损失。** 干线绿波让主路畅通，支路的队伍同时在长；
  城市摄像头让破案快了，代价落在每一个没犯事的人身上。本章凡报总体，必报分组。

一切结论只在这套合成城市里成立：真实路网有转向、有行人、有公交专用道，
真实出行会因为限行、天气、票价改变，真实轨迹数据的采样也远比这里不规则。
每个算例末尾都写它回答不了什么。
"""
from __future__ import annotations

import math

import numpy as np

# ================================================================ 一、走廊与流量

N_DETECTORS = 12          # 一条走廊上的检测器个数（上下游相邻编号相连）
STEP_MIN = 5              # 采样间隔（分钟）——与公开数据集常用口径一致
DAY_STEPS = 24 * 60 // STEP_MIN
CAPACITY = 1800.0         # 单车道通行能力（辆/小时），本章显式假设，不引任何标准值

# 一天之内的需求曲线：两个高峰（早 8 点、晚 18 点）加一个平台
PEAKS = ((8.0, 1.00, 1.3), (18.0, 0.95, 1.6), (12.5, 0.45, 2.2))


def demand_profile(steps: int = DAY_STEPS) -> np.ndarray:
    """一天的相对需求曲线（0—1），三个高斯峰叠一个底。"""
    t = np.arange(steps) * STEP_MIN / 60.0
    y = np.full(steps, 0.12)
    for c, a, w in PEAKS:
        y = y + a * np.exp(-0.5 * ((t - c) / w) ** 2)
    return y / y.max()


def make_corridor(seed: int = 0, days: int = 28, n_det: int = N_DETECTORS,
                  missing: float = 0.06, incidents_per_day: float = 0.7,
                  impute: bool = True) -> dict:
    """造一条走廊 `days` 天的流量数据（辆/小时），每 `STEP_MIN` 分钟一个读数。

    四件要紧的事，都写在这里，算例不许另造：
      * **周效应**：周末需求只有工作日的六成左右；
      * **空间相关**：上游涨，下游隔一两步跟着涨（这是时空模型能赢的全部来源）；
      * **事件**：随机时刻在随机位置掉一块容量，持续若干步，向下游传播；
      * **缺数**：检测器坏掉或丢包，按 `missing` 的比例随机缺失。

    `impute=True` 时按公开数据集的常规做法把缺口**线性插补**上，并把插补掩码一起返回。
    **本章反复提醒：很多论文的成绩是在插补过的数据上算的**，插补本身会让数据变得更好预测。
    """
    g = np.random.default_rng(seed + 30011)
    steps = days * DAY_STEPS
    base = demand_profile()
    week = np.array([1.0, 1.0, 1.0, 1.0, 1.0, 0.62, 0.55])      # 周一…周日
    dow = np.repeat(week[np.arange(days) % 7], DAY_STEPS)

    # 每个检测器自己的规模（车道数不同）
    scale = g.uniform(0.75, 1.25, n_det) * CAPACITY * 0.9
    daily = np.tile(base, days) * dow                            # 时间维
    flow = np.outer(daily, scale)                                # 时间 × 检测器

    # 空间相关：上游的扰动向下游传（滞后一步）
    shock = g.normal(0, 0.045, (steps, n_det))
    for j in range(1, n_det):
        shock[1:, j] += 0.55 * shock[:-1, j - 1]
    flow *= (1.0 + shock)

    # 事件：容量掉一块，向下游两个检测器传播
    n_inc = g.poisson(incidents_per_day * days)
    inc = np.zeros((steps, n_det), bool)
    for _ in range(int(n_inc)):
        t0 = int(g.integers(0, steps - 24))
        j0 = int(g.integers(0, n_det))
        dur = int(g.integers(6, 24))                             # 30—120 分钟
        drop = g.uniform(0.35, 0.75)
        for d in range(3):
            j = j0 + d
            if j >= n_det:
                break
            lo, hi = t0 + d, min(steps, t0 + d + dur)
            flow[lo:hi, j] *= (1.0 - drop * (1.0 - 0.3 * d))
            inc[lo:hi, j] = True

    flow = np.maximum(flow + g.normal(0, 18.0, flow.shape), 0.0)

    obs = flow.copy()
    miss = g.random(flow.shape) < missing
    obs[miss] = np.nan
    if impute:
        obs = impute_linear(obs)
    return {"flow": flow, "obs": obs, "missing": miss, "incident": inc,
            "n_det": n_det, "days": days, "steps": steps, "step_min": STEP_MIN,
            "imputed": impute, "seed": seed}


def impute_linear(X: np.ndarray) -> np.ndarray:
    """按时间线性插补每一列的缺口（公开交通数据集最常见的做法）。"""
    Y = X.copy()
    n, m = Y.shape
    idx = np.arange(n)
    for j in range(m):
        col = Y[:, j]
        bad = np.isnan(col)
        if bad.all():
            col[:] = 0.0
        elif bad.any():
            col[bad] = np.interp(idx[bad], idx[~bad], col[~bad])
    return Y


# ================================================================ 二、预测与基线

def make_xy(data: dict, horizon_steps: int = 3, lags: int = 6,
            neighbors: int = 1) -> dict:
    """把走廊数据摊成"特征 → horizon 步之后的流量"。

    特征分两类，正好对应本章要比的两件事：
      * **只看自己**：本检测器过去 `lags` 个读数 + 一天中的时刻 + 是不是周末；
      * **看邻居**：再加上上下游 `neighbors` 个检测器的同样 `lags` 个读数。
    """
    X = data["obs"]
    n, m = X.shape
    H = horizon_steps
    rows_t = np.arange(lags - 1, n - H)
    tod = (np.arange(n) % DAY_STEPS) / DAY_STEPS
    is_we = ((np.arange(n) // DAY_STEPS) % 7 >= 5).astype(float)
    feats_self, feats_nb, ys, jj, tt = [], [], [], [], []
    for j in range(m):
        lagmat = np.stack([X[rows_t - k, j] for k in range(lags)], axis=1)
        clock = np.stack([np.sin(2 * np.pi * tod[rows_t]),
                          np.cos(2 * np.pi * tod[rows_t]),
                          is_we[rows_t]], axis=1)
        fs = np.hstack([lagmat, clock])
        nb = [np.stack([X[rows_t - k, jn] for k in range(lags)], axis=1)
              for d in range(1, neighbors + 1)
              for jn in (j - d, j + d) if 0 <= jn < m]
        fn = np.hstack([fs] + nb) if nb else fs
        feats_self.append(fs)
        feats_nb.append(fn if fn.shape[1] == fs.shape[1] + 2 * neighbors * lags
                        else np.hstack([fn, np.zeros((fn.shape[0],
                                        fs.shape[1] + 2 * neighbors * lags - fn.shape[1]))]))
        ys.append(data["flow"][rows_t + H, j])
        jj.append(np.full(rows_t.size, j))
        tt.append(rows_t)
    return {"self": np.vstack(feats_self), "nb": np.vstack(feats_nb),
            "y": np.concatenate(ys), "det": np.concatenate(jj),
            "t": np.concatenate(tt), "lags": lags, "horizon": H}


def split_by_time(ds: dict, data: dict, test_days: int = 7) -> np.ndarray:
    """**按时间划分**：最后 `test_days` 天当测试集。交通预测只能这么划分——
    按行随机划分会把同一个五分钟的上下游读数分到两边，那是作弊。"""
    cut = (data["days"] - test_days) * DAY_STEPS
    return ds["t"] >= cut


def ridge_fit(X: np.ndarray, y: np.ndarray, lam: float = 1.0) -> np.ndarray:
    """岭回归闭式解（手写）。特征先标准化，最后一维是偏置。"""
    mu = X.mean(axis=0)
    sd = X.std(axis=0) + 1e-9
    Z = np.hstack([(X - mu) / sd, np.ones((X.shape[0], 1))])
    A = Z.T @ Z + lam * np.eye(Z.shape[1])
    A[-1, -1] -= lam
    w = np.linalg.solve(A, Z.T @ y)
    return np.concatenate([w, mu, sd])


def ridge_predict(X: np.ndarray, p: np.ndarray) -> np.ndarray:
    d = X.shape[1]
    w, mu, sd = p[:d + 1], p[d + 1:2 * d + 1], p[2 * d + 1:]
    Z = np.hstack([(X - mu) / sd, np.ones((X.shape[0], 1))])
    return Z @ w


def historical_average(data: dict, ds: dict, test: np.ndarray,
                       mode: str = "same_slot_weekday",
                       cut_t: int | None = None) -> np.ndarray:
    """**本章第一个要打赢的对手**，而且它有两种常见定义，给出的数不一样：

      * ``same_slot_weekday``：同一个星期几、同一个五分钟时段，训练期的平均值；
      * ``same_slot``         ：同一个五分钟时段（不分星期几）的平均值；
      * ``overall``           ：训练期的总平均（最弱的那个，拿来当下界）。

    不同论文说"历史平均基线"时指的往往不是同一个——30.1 节把三个都算出来，
    这正是本书"凡印指标必印口径"的又一个实例。
    """
    X = data["obs"]
    # 查表只许用训练期的数据。给 `test` 全 True（要给每一行都算一个历史平均，
    # 例如把它当特征喂给别的模型）时，必须显式传 `cut_t`，否则训练期是空的。
    cut_t = int(ds["t"][test].min()) if cut_t is None else int(cut_t)
    tr = np.arange(X.shape[0]) < cut_t
    slot = np.arange(X.shape[0]) % DAY_STEPS
    dow = (np.arange(X.shape[0]) // DAY_STEPS) % 7
    H = ds["horizon"]
    tt = ds["t"][test] + H
    jj = ds["det"][test]
    if mode == "overall":
        m = X[tr].mean(axis=0)
        return m[jj]
    out = np.empty(tt.size)
    if mode == "same_slot":
        tbl = np.zeros((DAY_STEPS, X.shape[1]))
        for s in range(DAY_STEPS):
            sel = tr & (slot == s)
            tbl[s] = X[sel].mean(axis=0)
        out = tbl[slot[tt], jj]
    else:
        tbl = np.zeros((7, DAY_STEPS, X.shape[1]))
        for d in range(7):
            for s in range(DAY_STEPS):
                sel = tr & (slot == s) & (dow == d)
                tbl[d, s] = X[sel].mean(axis=0) if sel.any() else X[tr].mean(axis=0)
        out = tbl[dow[tt], slot[tt], jj]
    return out


def mae(y, p):
    return float(np.mean(np.abs(np.asarray(y) - np.asarray(p))))


def rmse(y, p):
    d = np.asarray(y) - np.asarray(p)
    return float(np.sqrt(np.mean(d * d)))


def mape(y, p, floor: float = 50.0):
    """平均绝对百分比误差。**必须设地板**：夜里流量接近 0 时这个指标会爆掉，
    不少论文的 MAPE 好看只是因为把小流量的点剔掉了——口径要写清楚。"""
    y = np.asarray(y, float)
    p = np.asarray(p, float)
    m = y >= floor
    return float(np.mean(np.abs(y[m] - p[m]) / y[m]) * 100.0)


# ================================================================ 三、信号控制

def webster_cycle(flow_ratios: list[float], lost_time: float = 4.0) -> float:
    """韦伯斯特最佳周期 C = (1.5 L + 5) / (1 − Y)，L 为总损失时间，Y 为临界流量比之和。

    这是交通工程里最老也最常用的配时公式。本章拿它当**定时控制**的基准，
    不是因为它最好，而是因为它**不需要任何实时数据**——比较的起点应当是它，
    不是"没有信号控制"。
    """
    Y = float(sum(flow_ratios))
    Y = min(Y, 0.92)
    L = lost_time * len(flow_ratios)
    return (1.5 * L + 5.0) / max(1.0 - Y, 0.08)


def simulate_intersection(arr_main: np.ndarray, arr_side: np.ndarray,
                          policy: str, cycle: float = 90.0, split: float = 0.65,
                          sat_flow: float = 1800.0, seed: int = 0,
                          step_s: float = 1.0, min_green: float = 8.0,
                          max_green: float = 60.0, gap_out: float = 3.0) -> dict:
    """一个十字路口的逐秒排队仿真，两股车流（主路、支路）。

    三种控制：
      * ``fixed``   —— 定时：周期与绿信比固定（周期可由 `webster_cycle` 给）；
      * ``actuated``—— 感应：绿灯至少开 `min_green`，此后只要来车间隔小于 `gap_out` 就延长，
                        最长 `max_green`；
      * ``adaptive``—— 自适应：每个周期开始时按两股的**当前排队长度**分配绿灯。

    返回两股各自的总延误（车·秒）、平均每车延误、最大排队。
    **分开报主路与支路是本章的硬规矩**：合起来的平均数会把支路的代价藏掉。
    """
    rng = np.random.default_rng(seed + 7001)
    n = arr_main.size
    q = np.zeros(2)
    delay = np.zeros(2)
    served = np.zeros(2)
    maxq = np.zeros(2)
    sat_per_s = sat_flow / 3600.0
    phase = 0                      # 0 = 主路绿，1 = 支路绿
    t_in_phase = 0.0
    green = cycle * split if policy == "fixed" else min_green
    since_arrival = 0.0
    for t in range(n):
        a = np.array([arr_main[t], arr_side[t]])
        arrivals = rng.poisson(a * step_s / 3600.0)
        q += arrivals
        cap = sat_per_s * step_s
        s = min(q[phase], cap)
        q[phase] -= s
        served[phase] += s
        delay += q * step_s
        maxq = np.maximum(maxq, q)

        t_in_phase += step_s
        since_arrival = 0.0 if arrivals[phase] > 0 else since_arrival + step_s
        if policy == "fixed":
            lim = cycle * split if phase == 0 else cycle * (1 - split)
            if t_in_phase >= lim:
                phase, t_in_phase = 1 - phase, 0.0
        elif policy == "actuated":
            if t_in_phase >= min_green and (since_arrival >= gap_out
                                            or t_in_phase >= max_green):
                phase, t_in_phase = 1 - phase, 0.0
                green = min_green
        else:   # adaptive
            tot = q.sum() + 1e-9
            want = max(min_green, min(max_green, cycle * q[phase] / tot))
            if t_in_phase >= want:
                phase, t_in_phase = 1 - phase, 0.0
    return {"delay_main": float(delay[0]), "delay_side": float(delay[1]),
            "delay_total": float(delay.sum()),
            "veh_main": float(served[0]), "veh_side": float(served[1]),
            "avg_delay_main": float(delay[0] / max(served[0], 1)),
            "avg_delay_side": float(delay[1] / max(served[1], 1)),
            "avg_delay_all": float(delay.sum() / max(served.sum(), 1)),
            "maxq_main": float(maxq[0]), "maxq_side": float(maxq[1])}


def arrival_series(rate_main: float, rate_side: float, minutes: int = 60,
                   step_s: float = 1.0) -> tuple[np.ndarray, np.ndarray]:
    """给定主路、支路的到达率（辆/小时），造逐秒的到达率序列（恒定）。"""
    n = int(minutes * 60 / step_s)
    return np.full(n, rate_main), np.full(n, rate_side)


# ================================================================ 四、需求诱导

def induced_demand(capacity: float, base_demand: float, free_time: float = 10.0,
                   alpha: float = 0.15, beta: float = 4.0,
                   elasticity: float = -0.60, iters: int = 80) -> dict:
    """容量变了以后，流量会自己涨回来——这就是"治堵"要算到的那一层。

    两条关系反复代入直到收敛：
      * **行程时间**按美国公路局的那条经典公式 t = t0 (1 + α (v/c)^β)；
      * **需求**对行程时间有弹性 v = v0 (t / t0)^e，e < 0。

    返回均衡流量与行程时间。`elasticity` 是显式假设：取 0 就退回"修路一定治堵"。
    """
    v = base_demand
    for _ in range(iters):
        t = free_time * (1 + alpha * (v / capacity) ** beta)
        v_new = base_demand * (t / free_time) ** elasticity
        v = 0.5 * v + 0.5 * v_new
    t = free_time * (1 + alpha * (v / capacity) ** beta)
    return {"volume": float(v), "time": float(t), "vc": float(v / capacity),
            "capacity": float(capacity)}


# ================================================================ 五、行踪与可识别性

def make_mobility(seed: int = 0, n_people: int = 20000, days: int = 14,
                  n_cells: int = 400, hours_per_day: int = 24) -> dict:
    """造一城人的行踪：每人每小时在哪个格子。

    每个人有一个家格子、一个工作格子，白天在工作格子、夜里在家，
    周末与随机时刻会去第三个地方。**这正是轨迹数据可识别性的来源**：
    家和工作地点这一对组合，在一城人里重复的本来就少。
    """
    g = np.random.default_rng(seed + 5151)
    home = g.integers(0, n_cells, n_people)
    # 工作地点集中在少数几个"中心"格子上（真实城市如此，这会降低可识别性）
    centers = g.integers(0, n_cells, max(8, n_cells // 20))
    work = centers[g.integers(0, centers.size, n_people)]
    other = g.integers(0, n_cells, n_people)
    T = days * hours_per_day
    hour = np.tile(np.arange(hours_per_day), days)
    dow = np.repeat(np.arange(days) % 7, hours_per_day)
    at_work = (hour >= 9) & (hour < 18) & (dow < 5)
    traj = np.where(at_work[None, :], work[:, None], home[:, None])
    roam = g.random((n_people, T)) < 0.06
    traj = np.where(roam, other[:, None], traj)
    return {"traj": traj.astype(np.int32), "n_people": n_people, "T": T,
            "n_cells": n_cells, "hours_per_day": hours_per_day, "days": days,
            "home": home, "work": work, "seed": seed}


def coarsen(mob: dict, space_factor: int = 1, time_hours: int = 1) -> np.ndarray:
    """把行踪降分辨率：空间上每 `space_factor` 个格子并成一个，
    时间上每 `time_hours` 小时并成一格（**取这一段的第一个小时，等价于降采样**，
    不是取段内待得最久的那个格子——后者更贴近真实的聚合方式，但会把"这一段里
    他在哪"这件事替读者决定了，反而不好解释；算例里按降采样报，并写明口径）。

    **可识别性这个数离开分辨率就没有意义**——原始研究里也是这么报的，
    本章每次印可识别性，必须同时印这两档分辨率。
    """
    tr = mob["traj"] // space_factor
    if time_hours <= 1:
        return tr
    T = tr.shape[1] // time_hours * time_hours
    tr = tr[:, :T].reshape(tr.shape[0], -1, time_hours)
    # 取众数：先排序再找最长连续段，向量化比较麻烦，这里直接取段内第一个（等价于抽样）
    return tr[:, :, 0]


def uniqueness(traj: np.ndarray, n_points: int, trials: int = 40,
               seed: int = 0) -> dict:
    """随机抽 `n_points` 个（时刻, 地点）当作"已知的几个点"，
    看有多少比例的人在全体人群里被唯一确定。

    返回唯一比例，以及"剩下几个人和他一样"的中位数。
    """
    g = np.random.default_rng(seed + 919)
    n, T = traj.shape
    uniq = 0
    tot = 0
    sizes = []
    for _ in range(trials):
        cols = g.choice(T, n_points, replace=False)
        sub = traj[:, cols]
        # 用字节串当键分组（比排序快，也不依赖哈希细节）
        keys = {}
        for i in range(n):
            k = sub[i].tobytes()
            keys.setdefault(k, 0)
            keys[k] += 1
        for i in range(n):
            c = keys[sub[i].tobytes()]
            uniq += 1 if c == 1 else 0
            sizes.append(c)
        tot += n
    return {"n_points": n_points, "unique_frac": uniq / max(tot, 1),
            "median_group": float(np.median(sizes)),
            "n_people": int(n), "trials": trials}


def k_anonymity(traj: np.ndarray, n_points: int, k: int, seed: int = 0) -> float:
    """在抽出的 `n_points` 个点上，有多少比例的人落在大小 ≥ k 的等价类里
    （也就是"满足 k-匿名"的那部分人）。"""
    g = np.random.default_rng(seed + 313)
    cols = g.choice(traj.shape[1], n_points, replace=False)
    sub = traj[:, cols]
    keys: dict[bytes, int] = {}
    for i in range(sub.shape[0]):
        kk = sub[i].tobytes()
        keys[kk] = keys.get(kk, 0) + 1
    ok = sum(1 for i in range(sub.shape[0]) if keys[sub[i].tobytes()] >= k)
    return ok / sub.shape[0]


def dp_counts(counts: np.ndarray, epsilon: float, sensitivity: float = 1.0,
              seed: int = 0) -> np.ndarray:
    """给计数加拉普拉斯噪声，满足 ε-差分隐私：噪声尺度 = 敏感度 / ε。

    30.2 节用它回答"加了噪声之后，这份统计还能不能用"——
    对大格子的客流几乎没影响，对小格子就全是噪声了。
    """
    g = np.random.default_rng(seed + 2626)
    return counts + g.laplace(0.0, sensitivity / max(epsilon, 1e-9), counts.shape)


# ================================================================ 六、预警

def warning_skill(truth: np.ndarray, signal: np.ndarray, thr: float) -> dict:
    """预警的四格表与气象上的三个标准指标。

      * 命中率 POD = 命中 / （命中 + 漏报）
      * 空报比 FAR = 空报 / （命中 + 空报）
      * 临界成功指数 CSI = 命中 / （命中 + 漏报 + 空报）

    定义出处与口径在资料卡里，这里只实现。
    """
    pred = signal >= thr
    hit = int((pred & (truth > 0)).sum())
    fa = int((pred & (truth == 0)).sum())
    miss = int(((~pred) & (truth > 0)).sum())
    cn = int(((~pred) & (truth == 0)).sum())
    return {"thr": float(thr), "hit": hit, "false_alarm": fa, "miss": miss,
            "correct_negative": cn,
            "pod": hit / max(hit + miss, 1), "far": fa / max(hit + fa, 1),
            "csi": hit / max(hit + miss + fa, 1),
            "n_warn": hit + fa}


def make_hazard(seed: int = 0, n_events: int = 4000, base_rate: float = 0.08,
                noise: float = 1.0) -> dict:
    """造一串"要不要发预警"的时刻：真实灾害是否发生，以及一个有噪声的预报信号。"""
    g = np.random.default_rng(seed + 4242)
    truth = (g.random(n_events) < base_rate).astype(int)
    signal = truth * 1.6 + g.normal(0, noise, n_events)
    return {"truth": truth, "signal": signal, "base_rate": base_rate,
            "n": n_events, "seed": seed}


def cry_wolf(truth: np.ndarray, signal: np.ndarray, thr: float,
             decay: float = 0.12, recover: float = 0.25,
             start: float = 0.90, floor: float = 0.15) -> dict:
    """狼来了：居民的响应率随**连续虚警**下降，一次真命中又拉回来一些。

    显式假设（这是本节全部结论的来源，正文必须写出来）：
      * 每收到一次虚警，响应率乘 (1 − decay)；
      * 每收到一次命中的预警，响应率向上恢复 recover 的缺口；
      * 响应率不低于 floor。

    返回最终响应率、以及**真正被响应的命中次数**——这才是预警系统的产出，
    只报命中率是不够的。
    """
    r = start
    responded = 0
    hits = 0
    fas = 0
    traj = []
    for y, s in zip(truth, signal):
        if s >= thr:
            if y > 0:
                hits += 1
                responded += r
                r = r + recover * (start - r)
            else:
                fas += 1
                r = max(floor, r * (1 - decay))
        traj.append(r)
    return {"final_response": float(r), "effective_hits": float(responded),
            "hits": hits, "false_alarms": fas, "trace": np.array(traj)}


# ================================================================ 七、智慧农业

def make_field(seed: int = 0, n: int = 64, length_scale: float = 8.0) -> np.ndarray:
    """造一块地的真实产量分布（n×n 格），空间上平滑相关（高斯平滑的白噪声）。"""
    g = np.random.default_rng(seed + 808)
    z = g.normal(0, 1, (n, n))
    # 用可分离的高斯核做平滑，自己卷，不调 scipy
    r = int(3 * length_scale)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / length_scale) ** 2)
    k /= k.sum()
    z = np.apply_along_axis(lambda v: np.convolve(v, k, mode="same"), 0, z)
    z = np.apply_along_axis(lambda v: np.convolve(v, k, mode="same"), 1, z)
    z = (z - z.mean()) / (z.std() + 1e-9)
    return 6.0 + 1.2 * z          # 吨/公顷量级的虚拟数


def sensor_estimate(field: np.ndarray, n_sensors: int, seed: int = 0,
                    noise: float = 0.35) -> float:
    """在地里随机放 `n_sensors` 个传感器，用它们的平均值估全田平均产量。"""
    g = np.random.default_rng(seed + 606)
    n = field.shape[0]
    xs = g.integers(0, n, n_sensors)
    ys = g.integers(0, n, n_sensors)
    return float(np.mean(field[xs, ys] + g.normal(0, noise, n_sensors)))


# ================================================================ 八、小工具

def group_table(rows: dict) -> list[tuple]:
    """把 {名字: {指标: 值}} 摊成可直接打印的行，顺序稳定。"""
    keys = list(next(iter(rows.values())).keys())
    return [(name, *[rows[name][k] for k in keys]) for name in rows]


def pct_change(new: float, old: float) -> float:
    """变化百分比（新对旧）。本章凡写"降了多少"都走它，省得正负写反。"""
    return (new / old - 1.0) * 100.0
