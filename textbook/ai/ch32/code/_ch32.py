"""第 32 章（人工智能的未来）共用的工具。全书收官章。

全章纪律：**只用 numpy 与标准库，不依赖任何机器学习库、不联网、不下载任何数据**。
公开数字走 `tab32_1.py` 与 `conventions/future_facts.py`，本文件只提供**算法**：
拟合、外推、回测、能耗算术、判据求值、暴露度模型，以及"本书审自己"的统计。

**本章不预测。** 本文件里没有一个函数叫 predict_future 之类的名字，所有外推函数都
强制要求把**外推跨度**与**不确定度**一起返回——因为本章的全部主张是：

> **外推是本书所有口径问题里最难的那一个**，难在它的错要很多年后才有人发现。

四条贯穿本章的工具性主张，都在这个文件里实现：

  1. **双对数纸会骗人**（`loglog_vs_linear`）：在对数空间里拟合得很好的东西，
     换成线性空间的相对误差可以差出几倍。R² 高不等于外推可信。
  2. **外推的不确定度随跨度张开**（`extrapolate`）：本文件用自助法给出区间，
     而且区间**只覆盖"假设这条规律继续成立"这一种不确定**——规律本身会不会拐弯，
     任何区间都覆盖不了。这一点必须在正文里写明。
  3. **历史能检验外推**（`backtest`）：拿一条已经走完的真实序列，站在当年往后推，
     再与后来真正发生的比。**这是本章唯一一种能把"外推靠不靠得住"变成数的办法。**
  4. **算术要连口径一起做**（`train_energy` 等）：能耗的每一项都要问清楚是峰值还是
     实测、含不含散热、含不含失败的那些次。
"""
from __future__ import annotations

import math

import numpy as np

# ================================================================ 一、拟合与外推


def fit_loglinear(x, y, log_x: bool = True) -> dict:
    """在对数空间里做最小二乘。

    `log_x=True` 拟合**幂律** y = a·x^b（两边都取对数）；
    `log_x=False` 拟合**指数** y = a·exp(bx)（只有 y 取对数，x 是年份这类）。

    返回 a、b、在对数空间的决定系数、残差标准差，以及点数与 x 的范围——
    **范围必须跟着拟合一起走**，否则后面没人知道这条线是在哪一段上拟出来的。
    """
    x = np.asarray(x, float)
    y = np.asarray(y, float)
    assert np.all(y > 0), "要在对数空间拟合，y 必须全为正"
    # 指数拟合时把 x 平移到第一个点（年份直接进 exp 会溢出）
    x0 = 0.0 if log_x else float(x.min())
    X = np.log(x) if log_x else (x - x0)
    Y = np.log(y)
    b, loga = np.polyfit(X, Y, 1)
    pred = loga + b * X
    ss_res = float(((Y - pred) ** 2).sum())
    ss_tot = float(((Y - Y.mean()) ** 2).sum())
    return {"a": float(np.exp(loga)), "b": float(b), "log_x": bool(log_x), "x0": x0,
            "r2_log": 1.0 - ss_res / max(ss_tot, 1e-12),
            "sigma_log": float(np.sqrt(ss_res / max(len(X) - 2, 1))),
            "n": int(x.size), "x_min": float(x.min()), "x_max": float(x.max())}


def curve(fit: dict, x) -> np.ndarray:
    """拟合出来的那条线在 x 上的取值。"""
    x = np.asarray(x, float)
    if fit["log_x"]:
        return fit["a"] * x ** fit["b"]
    return fit["a"] * np.exp(fit["b"] * (x - fit["x0"]))


def extrapolate(x, y, x_new, log_x: bool = True, n_boot: int = 400,
                seed: int = 0, lo: float = 2.5, hi: float = 97.5) -> dict:
    """外推到 `x_new`，并用自助法给出区间。

    **区间覆盖的只有两件事**：拟合用的点有限（抽样波动），以及残差的散布。
    它**覆盖不了**最要紧的那一件——这条规律本身会不会在外推区间里拐弯。
    所以本章凡用这个函数，正文必须同时写上这句话。

    返回点估计、区间、以及**外推跨度**（x_new 超出拟合范围多少倍 / 多少年）——
    报外推不报跨度，在本章算漏报。
    """
    x = np.asarray(x, float)
    y = np.asarray(y, float)
    g = np.random.default_rng(seed + 32001)
    base = fit_loglinear(x, y, log_x)
    xs = np.atleast_1d(np.asarray(x_new, float))
    draws = np.empty((n_boot, xs.size))
    n = x.size
    for i in range(n_boot):
        idx = g.integers(0, n, n)
        if np.unique(x[idx]).size < 2:          # 抽重了，重抽
            idx = g.permutation(n)
        f = fit_loglinear(x[idx], y[idx], log_x)
        draws[i] = curve(f, xs) * np.exp(g.normal(0, f["sigma_log"], xs.size))
    point = curve(base, xs)
    span = (xs / base["x_max"]) if log_x else (xs - base["x_max"])
    return {"fit": base, "x_new": xs, "point": point,
            "lo": np.percentile(draws, lo, axis=0),
            "hi": np.percentile(draws, hi, axis=0),
            "span": span,
            "band_ratio": np.percentile(draws, hi, axis=0) / np.maximum(
                np.percentile(draws, lo, axis=0), 1e-30)}


def loglog_vs_linear(x, y, fit: dict) -> dict:
    """同一条拟合，在**对数空间**与**线性空间**各量一次误差。

    对数空间的 R² 通常好看得吓人（跨几个数量级时，分母大得离谱）；
    线性空间的相对误差才是"这个数准不准"的那个量。
    本章的硬规矩：**对数坐标的图必须同时给线性坐标或绝对误差**，就是因为这个差别。
    """
    x = np.asarray(x, float)
    y = np.asarray(y, float)
    p = curve(fit, x)
    rel = np.abs(p - y) / y
    return {"r2_log": fit["r2_log"], "mean_rel_err": float(rel.mean()),
            "max_rel_err": float(rel.max()),
            "median_rel_err": float(np.median(rel)),
            "worst_x": float(x[int(np.argmax(rel))]),
            "worst_factor": float(max(p[int(np.argmax(rel))] / y[int(np.argmax(rel))],
                                      y[int(np.argmax(rel))] / p[int(np.argmax(rel))]))}


# ================================================================ 二、回测：站在当年往后推

def backtest(x, y, horizons, min_points: int = 6, log_x: bool = False,
             method: str = "loglinear") -> dict:
    """**本章最有力的一算。** 拿一条已经走完的序列，从每一个可能的"当年"出发，
    只用当年及以前的数据拟合，往后推 `horizons` 里的每一档，再与真正发生的比。

    `method`：
      * ``loglinear`` —— 在对数空间拟合整段（指数或幂律）；
      * ``recent``    —— 只用最近 5 个点拟合（"近年增速"那种做法）；
      * ``last``      —— 外推 = 最后一个观测值（最笨的基线，但要有）。

    返回每一档跨度的**误差倍数**（预测 ÷ 实际，取 ≥1 的那一侧）的中位数与分位数，
    以及"预测高了还是低了"的方向统计——**方向本身就是一条结论**：
    一条后来拐弯的曲线，外推一定是系统性地偏向某一边。
    """
    x = np.asarray(x, float)
    y = np.asarray(y, float)
    order = np.argsort(x)
    x, y = x[order], y[order]
    rows = {h: [] for h in horizons}
    for k in range(min_points, x.size):
        xf, yf = x[:k], y[:k]
        if method == "recent":
            xf, yf = xf[-5:], yf[-5:]
        for h in horizons:
            tgt = xf[-1] + h
            j = int(np.argmin(np.abs(x - tgt)))
            if abs(x[j] - tgt) > 1e-9 or j < k:
                continue
            if method == "last":
                pred = yf[-1]
            else:
                f = fit_loglinear(xf, yf, log_x)
                pred = float(curve(f, np.array([tgt]))[0])
            rows[h].append((float(x[k - 1]), pred, float(y[j])))
    out = {}
    for h, rs in rows.items():
        if not rs:
            continue
        pred = np.array([r[1] for r in rs])
        true = np.array([r[2] for r in rs])
        ratio = np.maximum(pred / true, true / pred)
        out[h] = {"n": len(rs), "median_factor": float(np.median(ratio)),
                  "p90_factor": float(np.percentile(ratio, 90)),
                  "max_factor": float(ratio.max()),
                  "share_over": float((pred > true).mean()),
                  "rows": rs}
    return out


# ================================================================ 三、能耗与算力的算术

def train_energy_kwh(n_chips: int, tdp_w: float, hours: float,
                     utilization: float = 0.45, pue: float = 1.2,
                     overhead: float = 1.0) -> dict:
    """训练一次要多少电。**每一项都要问清口径**，所以参数都显式摆在这里：

      * `tdp_w` 是**芯片的标称功耗**（官方规格书），不是整机功耗；
      * `utilization` 是实际平均功耗占标称的比例——**这一项没有公开统计，是假设**；
      * `pue` 是数据中心能效比（总用电 ÷ IT 用电），定义见资料卡；
      * `overhead` 是"失败的那些次"的倍数：论文报的往往只有最后成功的那一次。

    返回芯片本身的电、算上数据中心开销的电、以及算上失败次数的电——
    **三个数差很远，报哪一个要说清楚。**
    """
    chip = n_chips * tdp_w * utilization * hours / 1000.0
    dc = chip * pue
    total = dc * overhead
    return {"chip_kwh": chip, "dc_kwh": dc, "total_kwh": total,
            "n_chips": n_chips, "tdp_w": tdp_w, "hours": hours,
            "utilization": utilization, "pue": pue, "overhead": overhead}


def inference_crossover(train_kwh: float, per_query_wh: float,
                        queries_per_day: float) -> dict:
    """推理累计用电什么时候超过训练一次。

    `per_query_wh` 与 `queries_per_day` **都没有公开统计**，是显式假设；
    所以本章只报"在这组假设下是多少天"，并扫一遍假设给出区间。
    """
    per_day = per_query_wh * queries_per_day / 1000.0
    days = train_kwh / max(per_day, 1e-12)
    return {"days": days, "per_day_kwh": per_day,
            "per_query_wh": per_query_wh, "queries_per_day": queries_per_day,
            "train_kwh": train_kwh}


def sweep(fn, **grids) -> list[dict]:
    """把若干个假设各扫一遍，返回所有组合的结果。

    本章凡报一个"年份""天数""倍数"，都要先过这个函数——
    **给区间，不给点值**（本章口径第 3 条）。
    """
    keys = list(grids)
    out = []
    def rec(i, cur):
        if i == len(keys):
            out.append({**cur, "result": fn(**cur)})
            return
        for v in grids[keys[i]]:
            rec(i + 1, {**cur, keys[i]: v})
    rec(0, {})
    return out


# ================================================================ 四、判据决定答案（32.3 节）

def evaluate_criteria(profile: dict, criteria: dict) -> dict:
    """同一个"能力剖面"，用若干条**可操作的判据**各判一次。

    `profile` 是一组可量的数（覆盖了多少类任务、在多少类上达到人类基准、
    能自主工作多久、在多少个领域有经济产出……）；
    `criteria` 是 {名字: 判定函数}。

    返回每条判据的结论，以及**它们之间分歧有多大**——
    本章 32.3 节不回答"到了没有"，只回答**这个问题取决于用哪条判据**。
    """
    res = {name: bool(f(profile)) for name, f in criteria.items()}
    n_yes = sum(res.values())
    return {"verdicts": res, "n_yes": n_yes, "n_total": len(res),
            "agree": n_yes == 0 or n_yes == len(res),
            "split": min(n_yes, len(res) - n_yes) / max(len(res), 1)}


def profile_sweep(criteria: dict, axis: str, values, base: dict) -> list[dict]:
    """沿着能力剖面的某一个轴扫一遍，看各条判据分别在哪一档翻过来。

    翻转点差得越远，说明"达到通用人工智能"这句话越取决于定义。
    """
    out = []
    for v in values:
        p = dict(base)
        p[axis] = v
        r = evaluate_criteria(p, criteria)
        out.append({axis: v, **r})
    return out


# ================================================================ 五、暴露度不等于替代（32.5 节）

def make_occupation(seed: int = 0, n_tasks: int = 20) -> dict:
    """造一个岗位：若干项任务，各占多少工时，各自"能不能被自动化"。

    **暴露度**在各家方法学里的定义大同小异：能被自动化的任务占工时的比例。
    本函数只造数据，不下结论。
    """
    g = np.random.default_rng(seed + 777)
    share = g.dirichlet(np.full(n_tasks, 1.6))
    exposed = g.random(n_tasks) < 0.55
    # 每项任务的三个属性，正是从暴露度走到替代要补的假设（见下面的函数）
    separable = g.random(n_tasks)        # 能不能从岗位里切出去单独外包给机器
    quality_gap = g.random(n_tasks)      # 机器现在的质量离这项任务的门槛差多少
    return {"share": share, "exposed": exposed, "separable": separable,
            "quality_gap": quality_gap, "n_tasks": n_tasks, "seed": seed}


def exposure(occ: dict) -> float:
    """暴露度：能被自动化的任务占工时的比例。**它只是一个上界，不是替代率。**"""
    return float(occ["share"][occ["exposed"]].sum())


def displacement(occ: dict, sep_thr: float = 0.5, quality_thr: float = 0.5,
                 demand_elasticity: float = 0.0, friction: float = 0.0) -> dict:
    """从暴露度走到"岗位少了多少"，中间要补四条假设，缺一条都算不出来：

      1. **可分离性**：这项任务能不能真的从岗位里切出去（`sep_thr`）；
      2. **质量门槛**：机器现在够不够得着这项任务的质量要求（`quality_thr`）；
      3. **需求弹性**：成本降了，这件事会不会有人做得更多（`demand_elasticity`，
         取 0 就是"需求不变"——这是最常被默认、也最可疑的一条假设）；
      4. **组织摩擦**：流程、合规、培训让这件事推不动的那一部分（`friction`）。

    返回省下来的工时比例与**折成岗位的变化**。
    本章用它说明一件事：**同样的暴露度，把这四条换一组假设，结论可以从"少三成"变成"不少反增"。**
    """
    doable = (occ["exposed"] & (occ["separable"] >= sep_thr)
              & (occ["quality_gap"] <= quality_thr))
    saved = float(occ["share"][doable].sum())
    saved_after_friction = saved * (1.0 - friction)
    # 需求弹性：单位成本降了 saved，需求按弹性回涨
    cost_drop = saved_after_friction
    demand_up = demand_elasticity * cost_drop
    net = saved_after_friction - demand_up
    return {"exposure": exposure(occ), "technically_doable": saved,
            "after_friction": saved_after_friction,
            "demand_rebound": demand_up, "net_hours_change": -net,
            "jobs_change_pct": -net * 100.0,
            "sep_thr": sep_thr, "quality_thr": quality_thr,
            "demand_elasticity": demand_elasticity, "friction": friction}


# ================================================================ 六、本书审自己（32.6 节）

def audit(records: list[dict]) -> dict:
    """把前三十一章记下来的"被自己的输出推翻/照实报"的条目统计一遍。

    每条记录至少要有：`ch`（第几章）、`kind`（错在哪一类）、`note`（一句话）。
    `kind` 只许取三类，分类规则写死在这里，正文要照抄：
      * ``direction`` **方向错**：原以为会升，实测在降（或反过来）；
      * ``magnitude`` **量级错**：方向对，但差了几倍以上；
      * ``yardstick`` **换个口径结论就变**：两把尺子给出不同的答案，而两把都讲得通。

    返回分章、分类的计数，以及**从第几章起才系统采用这个做法**——
    所以这个计数是**下界**，正文必须写明。
    """
    kinds = ("direction", "magnitude", "yardstick")
    by_kind = {k: 0 for k in kinds}
    by_ch: dict[int, int] = {}
    for r in records:
        assert r["kind"] in kinds, f"分类只许取 {kinds}：{r}"
        by_kind[r["kind"]] += 1
        by_ch[r["ch"]] = by_ch.get(r["ch"], 0) + 1
    chs = sorted(by_ch)
    return {"n": len(records), "by_kind": by_kind, "by_chapter": by_ch,
            "first_chapter": chs[0] if chs else None,
            "last_chapter": chs[-1] if chs else None,
            "n_chapters_with": len(chs),
            "share_direction": by_kind["direction"] / max(len(records), 1),
            "share_magnitude": by_kind["magnitude"] / max(len(records), 1),
            "share_yardstick": by_kind["yardstick"] / max(len(records), 1)}


# ================================================================ 七、小工具

def synth_powerlaw(seed: int = 0, n: int = 12, a: float = 3.0, b: float = -0.35,
                   x0: float = 1e2, x1: float = 1e5, noise_log: float = 0.08):
    """造一条带噪声的幂律（32.1 节用它说明"对数纸上多直都不算数"）。"""
    g = np.random.default_rng(seed + 991)
    x = np.exp(np.linspace(math.log(x0), math.log(x1), n))
    y = a * x ** b * np.exp(g.normal(0, noise_log, n))
    return x, y


def bend(x, y, x_bend: float, new_b: float, log_x: bool = True):
    """给一条曲线在 `x_bend` 之后换一个指数——**真实世界的曲线会拐弯**，
    而任何只看拐弯之前那一段的外推，都看不出这件事。"""
    x = np.asarray(x, float)
    y = np.asarray(y, float).copy()
    m = x > x_bend
    if not m.any():
        return y
    f = fit_loglinear(x[~m], y[~m], log_x)
    base = curve(f, np.array([x_bend]))[0]
    if log_x:
        y[m] = base * (x[m] / x_bend) ** new_b
    else:
        y[m] = base * np.exp(new_b * (x[m] - x_bend))
    return y


def fmt_years(d: float) -> str:
    return f"{d / 365.25:.1f} 年"
