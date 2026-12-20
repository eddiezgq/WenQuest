"""第 27 章（金融）共用的玩具模型。

全章纪律与第 23—26 章同：**只用 numpy 与标准库，不依赖机器学习框架、不联网、不下载任何数据集**。
本章要讲清的六件事——不平衡、运营预算、回测的四个陷阱、多重比较、图特征的两面、
同一个阈值在两组上——都能在合成数据上算到底，而且每一条都有可核对的参照：
标签、真实坏账概率、真实的可预测成分，都是数据自己生成的，不是另一个模型的输出。

本章另有**两条自己的硬纪律**，写在这里，整章不得违反：

1. **一个收益率数字都不许出现。** 本模块不返回、也不计算任何年化收益、夏普比率、
   累计净值的绝对值。回测那一组算例只报“同一份数据被修动之后，某个量变成原来的多少倍／
   差了多少个百分点”——这些都是**无量纲**的比值，不带货币单位。
   ``wealth_multiple()`` 返回的终值倍数是**中间量**，只许拿去做比值，不许单独印出来。
2. **不给任何可照抄的交易规则。** 本模块里的“策略”一律是 ``random_rules()`` 随机挑出来的
   规则族，目的是演示陷阱（挑最好的那条会骗人），不是给策略。

公开数据集的数只在 ``tab27_1.py`` 里引（口径见 ``conventions/fin_facts.py``），本模块一个都不碰。
"""
from __future__ import annotations

import bisect
import math

import numpy as np

# ================================================================ 一、合成交易流水（27.1、27.2、27.6 节）

TXN = {
    "days": 90,                 # 流水覆盖的天数
    "amt_mu": 3.40,             # 正常交易金额的对数均值
    "amt_sigma": 0.85,          # 正常交易金额的对数标准差
    "fraud_amt_mu": 4.60,       # 欺诈金额的对数均值（**只比正常高一点点**）
    "fraud_amt_sigma": 1.40,    # 但尾巴厚得多——极大额里欺诈占比高
    "night_p_normal": 0.10,     # 正常交易落在 0—6 点的比例
    "night_p_fraud": 0.78,      # 欺诈落在 0—6 点的比例（弱信号之二）
    "ring_size": 20,            # 一个欺诈团伙平均作案几笔
    "ring_span_h": 200.0,       # 一个团伙的作案时间窗（小时，约 8 天）
    "dev_per_txn": 2.0,         # 正常交易平均每台设备用几次
    "n_ring_dev": 4,            # 一个团伙手里有几台设备／几个地址
    "public_p": 0.06,           # 正常交易里有多少走“公用终端”（下面这一小撮热门设备）
    "n_public": 150,            # 公用终端的台数——它们的度天生很高，会污染图特征
    "blacklist_every": 3,       # 历史案件确认过的设备名单覆盖了几分之一的团伙
    "blacklist_fp_dev": 3,      # 名单里混进来的正常设备台数（名单从来不是干净的）
}


def txn_stream(n: int = 60_000, fraud_rate: float = 0.004, seed: int = 0,
               txn: dict = TXN) -> dict:
    """一份合成交易流水：绝大多数是正常交易，极少数是欺诈。

    欺诈只有**三个弱信号**，和真实场景一样——没有一个单独够用：
      * 金额：对数均值高一点，但**尾巴厚得多**（所以极大额那一小撮里欺诈占比高）；
      * 时段：更容易落在凌晨；
      * 设备／地址共享：欺诈成团出现，一个团伙在一个短时间窗里反复用同几台设备、同几个地址。

    返回的字段里 ``y`` 是真标签（**只许拿去算指标，不许进特征**），``t`` 是交易时刻（小时，
    已排序），``device``/``addr`` 是设备号与地址号，``amount`` 是金额，``hour`` 是一天内的钟点，
    ``noise1``—``noise3`` 是三个与标签无关的干扰特征（真实系统里这种字段最多）。
    """
    g = np.random.default_rng(seed + 2701)
    T = txn["days"] * 24.0
    t = np.sort(g.uniform(0.0, T, n))
    y = np.zeros(n, dtype=bool)

    # ---- 欺诈：成团出现
    k = max(6, int(round(n * fraud_rate)))
    n_rings = max(2, int(round(k / txn["ring_size"])))
    per_ring = int(math.ceil(k / n_rings))
    ring_id = np.full(n, -1, dtype=int)
    for r in range(n_rings):
        t0 = float(g.uniform(0.0, max(T - txn["ring_span_h"], 1.0)))
        lo = int(np.searchsorted(t, t0))
        hi = int(np.searchsorted(t, t0 + txn["ring_span_h"]))
        if hi - lo < per_ring:                      # 这个时间窗里交易太少，换个窗
            lo = max(0, min(lo, n - per_ring * 4))
            hi = lo + per_ring * 4
        pick = g.choice(np.arange(lo, hi), size=min(per_ring, hi - lo), replace=False)
        y[pick] = True
        ring_id[pick] = r
    k = int(y.sum())

    # ---- 设备与地址：正常交易用自己的一台，欺诈团伙共享几台
    n_dev = max(10, int(n / txn["dev_per_txn"]))
    device = g.integers(0, n_dev, n)
    addr = g.integers(0, n_dev, n)
    pub = g.random(n) < txn["public_p"]                # 公用终端：度天生很高的一小撮正常设备
    device[pub] = g.integers(0, txn["n_public"], int(pub.sum()))
    pub2 = g.random(n) < txn["public_p"]
    addr[pub2] = g.integers(0, txn["n_public"], int(pub2.sum()))
    nd = txn["n_ring_dev"]
    for r in range(n_rings):
        m = ring_id == r
        if not m.any():
            continue
        devs = n_dev + np.arange(nd) + nd * r              # 一个团伙手里的几台设备
        ads = n_dev + 10_000 + np.arange(nd) + nd * r      # 和几个地址
        device[m] = g.choice(devs, size=int(m.sum()))
        addr[m] = g.choice(ads, size=int(m.sum()))

    # ---- 金额与时段
    log_amt = np.where(y,
                       g.normal(txn["fraud_amt_mu"], txn["fraud_amt_sigma"], n),
                       g.normal(txn["amt_mu"], txn["amt_sigma"], n))
    amount = np.exp(log_amt)

    hour = t % 24.0
    p_night = np.where(y, txn["night_p_fraud"], txn["night_p_normal"])
    to_night = g.random(n) < p_night
    hour = np.where(to_night, g.uniform(0.0, 6.0, n), hour)

    # ---- 历史案件确认过的设备黑名单：只覆盖一部分团伙，而且混进了几台正常设备
    bl: set[int] = set()
    for r in range(0, n_rings, txn["blacklist_every"]):
        bl.update(int(x) for x in (n_dev + np.arange(nd) + nd * r))
    normal_dev, cnt = np.unique(device[~y], return_counts=True)
    busy = normal_dev[np.argsort(-cnt)][txn["n_public"]:txn["n_public"] + txn["blacklist_fp_dev"]]
    bl.update(int(x) for x in busy)
    blacklisted = np.array([int(x) in bl for x in device])

    return {"t": t, "y": y, "amount": amount, "log_amount": np.log(amount),
            "hour": hour, "device": device, "addr": addr, "ring": ring_id,
            "blacklisted": blacklisted, "n_blacklist_dev": len(bl),
            "noise1": g.normal(0, 1, n), "noise2": g.normal(0, 1, n),
            "noise3": g.gamma(2.0, 1.0, n),
            "n": n, "n_fraud": k, "fraud_rate": k / n}


def base_features(d: dict) -> np.ndarray:
    """不用图的基础特征：金额（对数）、时段的正弦余弦、凌晨指示、三个干扰特征。"""
    h = d["hour"]
    return np.column_stack([
        d["log_amount"],
        np.sin(2 * math.pi * h / 24.0), np.cos(2 * math.pi * h / 24.0),
        (h < 6.0).astype(float),
        d["noise1"], d["noise2"], np.log1p(d["noise3"]),
    ])


# ---------------------------------------------------------------- 图：共享设备／地址的二部图

def degree_past(ids: np.ndarray, t: np.ndarray, window_h: float = 72.0) -> np.ndarray:
    """**只用过去的边**：每笔交易发生时，同一个结点（设备或地址）在过去 window_h 小时里已经
    出现过多少次。这是合法的图特征——上线时算得出来。

    ``t`` 必须已排序。实现上对每个结点存一张它出现过的时刻表，二分查窗口左端。
    """
    seen: dict[int, list[float]] = {}
    out_ = np.zeros(len(ids))
    for i in range(len(ids)):
        key = int(ids[i])
        lst = seen.setdefault(key, [])
        left = bisect.bisect_left(lst, t[i] - window_h)
        out_[i] = len(lst) - left
        lst.append(float(t[i]))
    return out_


def degree_future(ids: np.ndarray, t: np.ndarray, window_h: float = 72.0) -> np.ndarray:
    """**用了未来的边**：同一个结点在 ``[t−w, t+w]`` 这个**对称**窗口里出现多少次。

    定义只比 ``degree_past`` 多一句“也数后面的”，别的全一样——所以两者的差额干干净净
    就是“未来的边偷来的那部分”。上线时这个数根本算不出来（后半个窗口还没发生），
    可它在离线评测里看着特别管用：团伙的**第一笔**交易，过去没有任何同设备的邻居，
    但未来有一串。算例 27.5 把它偷来的那部分量出来。
    """
    t = np.asarray(t, float)
    order = np.argsort(ids, kind="mergesort")
    out_ = np.zeros(len(ids))
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and ids[order[j + 1]] == ids[order[i]]:
            j += 1
        idx = order[i:j + 1]
        ts = np.sort(t[idx])
        lo = np.searchsorted(ts, t[idx] - window_h, side="left")
        hi = np.searchsorted(ts, t[idx] + window_h, side="right")
        out_[idx] = hi - lo - 1                       # 减掉自己
        i = j + 1
    return out_


def graph_features(d: dict, leak: bool = False, window_h: float = 72.0) -> np.ndarray:
    """两列图特征：设备度与地址度。

    ``leak=False``：只数**过去** ``window_h`` 小时里的边——合法，上线算得出来。
    ``leak=True``：数 ``±window_h`` 里的边——**用了未来**，上线算不出来。
    """
    f = degree_future if leak else degree_past
    cols = [f(d["device"], d["t"], window_h), f(d["addr"], d["t"], window_h)]
    return np.column_stack([np.log1p(c) for c in cols])


# ================================================================ 二、自己写的逻辑回归与评分卡

class LogReg:
    """梯度下降解的逻辑回归（自己写，不用任何库）。

    内部对特征做标准化（用训练集的均值与标准差），所以不同量纲的列可以直接扔进来。
    ``class_weight="balanced"`` 把正负两类的权重拉平——不平衡数据上不加这一条，
    模型会把全部概率压到 0 附近（排序其实还可以，但阈值完全没法用）。
    """

    def __init__(self, lr: float = 0.5, n_iter: int = 800, l2: float = 1e-3,
                 class_weight: str | None = "balanced") -> None:
        self.lr, self.n_iter, self.l2, self.class_weight = lr, n_iter, l2, class_weight

    def fit(self, X: np.ndarray, y: np.ndarray) -> "LogReg":
        X = np.asarray(X, dtype=float)
        y = np.asarray(y, dtype=float)
        self.mu_ = X.mean(axis=0)
        self.sd_ = X.std(axis=0)
        self.sd_[self.sd_ < 1e-12] = 1.0
        Z = (X - self.mu_) / self.sd_
        n, p = Z.shape
        w = np.zeros(p)
        b = 0.0
        if self.class_weight == "balanced":
            n_pos = max(float(y.sum()), 1.0)
            sw = np.where(y > 0.5, n / (2 * n_pos), n / (2 * max(n - n_pos, 1.0)))
        else:
            sw = np.ones(n)
        sw_sum = sw.sum()
        for _ in range(self.n_iter):
            z = Z @ w + b
            pr = 1.0 / (1.0 + np.exp(-np.clip(z, -40, 40)))
            r = sw * (pr - y)
            gw = Z.T @ r / sw_sum + self.l2 * w
            gb = r.sum() / sw_sum
            w -= self.lr * gw
            b -= self.lr * gb
        self.w_, self.b_ = w, b
        return self

    def logit(self, X: np.ndarray) -> np.ndarray:
        Z = (np.asarray(X, dtype=float) - self.mu_) / self.sd_
        return Z @ self.w_ + self.b_

    def prob(self, X: np.ndarray) -> np.ndarray:
        return 1.0 / (1.0 + np.exp(-np.clip(self.logit(X), -40, 40)))


def scorecard(logit: np.ndarray, base: int = 600, pdo: int = 20,
              odds0: float = 50.0) -> np.ndarray:
    """把对数几率折成行业习惯的评分卡分数：几率每翻一倍，分数少 ``pdo`` 分。

    分数 = base − factor·(log odds − log odds0)，factor = pdo / ln 2。
    **这只是个单调变换**：排序一点没变，变的只是“这个数看起来像什么”。
    """
    factor = pdo / math.log(2.0)
    return base - factor * (np.asarray(logit, float) - math.log(odds0))


# ================================================================ 三、指标工具（27.1、27.2 节）

def confusion(y: np.ndarray, pred: np.ndarray) -> tuple[int, int, int, int]:
    """返回 (真阳, 假阳, 真阴, 假阴)。"""
    y = np.asarray(y, bool)
    p = np.asarray(pred, bool)
    return (int((y & p).sum()), int((~y & p).sum()),
            int((~y & ~p).sum()), int((y & ~p).sum()))


def precision_recall(y: np.ndarray, pred: np.ndarray) -> tuple[float, float]:
    tp, fp, _tn, fn = confusion(y, pred)
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    return prec, rec


def pr_curve(y: np.ndarray, score: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """PR 曲线：按分数从高到低扫一遍，返回 (召回率, 精确率)。"""
    y = np.asarray(y, bool)
    order = np.argsort(-np.asarray(score, float))
    hit = y[order].astype(float)
    tp = np.cumsum(hit)
    k = np.arange(1, len(y) + 1)
    n_pos = max(float(y.sum()), 1.0)
    return tp / n_pos, tp / k


def pr_auc(y: np.ndarray, score: np.ndarray) -> float:
    """PR 曲线下面积，用**阶梯和**（average precision）算——不是梯形，梯形会高估。"""
    y = np.asarray(y, bool)
    order = np.argsort(-np.asarray(score, float))
    hit = y[order].astype(float)
    tp = np.cumsum(hit)
    prec = tp / np.arange(1, len(y) + 1)
    n_pos = max(float(y.sum()), 1.0)
    return float((prec * hit).sum() / n_pos)


def roc_curve(y: np.ndarray, score: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """ROC 曲线：返回 (假阳率, 真阳率)。"""
    y = np.asarray(y, bool)
    order = np.argsort(-np.asarray(score, float))
    hit = y[order].astype(float)
    tp = np.cumsum(hit)
    fp = np.cumsum(1.0 - hit)
    n_pos = max(float(y.sum()), 1.0)
    n_neg = max(float((~y).sum()), 1.0)
    return np.concatenate([[0.0], fp / n_neg]), np.concatenate([[0.0], tp / n_pos])


def roc_auc(y: np.ndarray, score: np.ndarray) -> float:
    """ROC 曲线下面积，用秩的办法算（等价于“随便抽一正一负，正的分更高”的概率）。"""
    y = np.asarray(y, bool)
    s = np.asarray(score, float)
    order = np.argsort(s, kind="mergesort")
    ranks = np.empty(len(s))
    sorted_s = s[order]
    i = 0
    while i < len(s):                       # 并列取平均秩
        j = i
        while j + 1 < len(s) and sorted_s[j + 1] == sorted_s[i]:
            j += 1
        ranks[order[i:j + 1]] = 0.5 * (i + j) + 1.0
        i = j + 1
    n_pos = float(y.sum())
    n_neg = float((~y).sum())
    if n_pos == 0 or n_neg == 0:
        return float("nan")
    return float((ranks[y].sum() - n_pos * (n_pos + 1) / 2) / (n_pos * n_neg))


def recall_at_budget(y: np.ndarray, score: np.ndarray, budget: int) -> dict:
    """**运营要的那个数**：每天只复核得过来 ``budget`` 单，这 ``budget`` 单里抓到多少。

    返回召回率（抓到的欺诈 ÷ 全部欺诈）、命中率（抓到的欺诈 ÷ 复核单数）与抓到的笔数。
    """
    y = np.asarray(y, bool)
    budget = int(min(budget, len(y)))
    idx = np.argsort(-np.asarray(score, float))[:budget]
    hits = int(y[idx].sum())
    n_pos = max(int(y.sum()), 1)
    return {"budget": budget, "hits": hits, "recall": hits / n_pos,
            "hit_rate": hits / budget if budget else 0.0}


# ================================================================ 四、合成价格序列与随机规则族（27.3、27.4 节）

def price_paths(n_assets: int = 40, n_steps: int = 1500, seed: int = 0,
                predictable: float = 0.0, drift: float = 0.0,
                vol: float = 0.012) -> np.ndarray:
    """合成的对数收益序列，形状 (n_steps, n_assets)。

    随机游走打底；``predictable`` 打开一个**微弱的可预测成分**（昨日收益的一阶自回归系数）。
    ``predictable=0`` 就是纯随机——算例 27.4 要的就是这一档。

    **返回的是中间量，只许拿去算倍数之比，不许当收益率印出来。**
    """
    g = np.random.default_rng(seed + 2703)
    eps = g.normal(0.0, vol, (n_steps, n_assets))
    r = np.empty_like(eps)
    r[0] = drift + eps[0]
    for k in range(1, n_steps):
        r[k] = drift + predictable * r[k - 1] + eps[k]
    return r


def random_rules(n_rules: int, seed: int = 0, max_lookback: int = 20) -> list[dict]:
    """**随机挑出来的一族规则**，不是策略建议。

    每条规则只有三个随机参数：回看多少天 ``L``、方向 ``s``（顺势还是反转）、
    阈值分位 ``q``。持仓只有“持有”和“空仓”两档（0/1），所以终值倍数恒为正，
    四个开关的方向不会被做空的符号搅乱。
    """
    g = np.random.default_rng(seed + 2704)
    return [{"L": int(g.integers(1, max_lookback + 1)),
             "s": int(g.choice([-1, 1])),
             "q": float(g.uniform(-0.4, 0.4))} for _ in range(n_rules)]


def rule_signal(r: np.ndarray, rule: dict, lookahead: bool = False) -> np.ndarray:
    """一条规则在若干条序列上的持仓（0/1），形状与 ``r`` 同（可以是 (n_steps,) 或
    (n_steps, n_assets)）。

    正常口径：第 k 天的持仓只看**到 k−1 天为止**的收益（信息在收盘前就有了）。
    ``lookahead=True`` 把**当天的收益也算进去**——这就是前视偏差，一行代码的事。
    """
    a = np.atleast_2d(np.asarray(r, float).T).T        # (n, m)
    n = a.shape[0]
    L = rule["L"]
    shift = 0 if lookahead else 1
    csum = np.vstack([np.zeros((1, a.shape[1])), np.cumsum(a, axis=0)])
    k = np.arange(n)
    hi = k + 1 - shift
    ok = hi - L >= 0
    m = np.zeros_like(a)
    m[ok] = (csum[hi[ok]] - csum[hi[ok] - L]) / L
    sd = a.std(axis=0, keepdims=True) + 1e-12
    sig = np.where(ok[:, None] & (rule["s"] * m / sd > rule["q"]), 1.0, 0.0)
    return sig.reshape(np.shape(r))


def wealth_multiple(r: np.ndarray, pos: np.ndarray, cost: float = 0.0008):
    """终值相对起点的倍数（**中间量，只许拿去做比值，绝不单独印出来**）。

    ``cost`` 是每换一次手扣掉的对数成本；``cost=0`` 就是“不计交易成本”那个开关。
    输入是 (n,) 返回标量，是 (n, m) 返回每一列一个数。
    """
    a = np.atleast_2d(np.asarray(r, float).T).T
    p = np.atleast_2d(np.asarray(pos, float).T).T
    turn = np.abs(np.diff(np.vstack([np.zeros((1, p.shape[1])), p]), axis=0))
    w = np.exp(np.sum(p * a, axis=0) - cost * np.sum(turn, axis=0))
    return float(w[0]) if np.ndim(r) == 1 else w


def wealth_path(r: np.ndarray, pos: np.ndarray, cost: float = 0.0008) -> np.ndarray:
    """逐期的“相对起点的倍数”曲线（**无货币单位**，只用来画图与做比值）。"""
    a = np.asarray(r, float)
    p = np.asarray(pos, float)
    turn = np.abs(np.diff(np.concatenate([[0.0], p])))
    return np.exp(np.cumsum(p * a - cost * turn))


def hit_rate(r: np.ndarray, pos: np.ndarray) -> float:
    """命中率：持仓那些天里，当天收益为正的比例（**不是收益率，是个比例**）。"""
    m = np.asarray(pos) > 0.5
    a = np.asarray(r, float)
    return float(np.mean(a[m] > 0)) if m.any() else float("nan")


# ================================================================ 五、合成信贷申请（27.6 节）

CREDIT = {
    "beta": np.array([-0.55, 0.60, -0.40, 0.30]),   # 收入、负债率、历史长度、查询次数 → 对数几率
    "b0": -2.15,
    "group_b_offset": 0.25,          # B 组的基础坏账水平本来就高一点（**显式假设**）
}


def credit_apps(n: int = 20_000, seed: int = 0, frac_b: float = 0.35,
                cfg: dict = CREDIT) -> dict:
    """两个群体的合成信贷申请：特征分布不同、坏账率也不同。

    A 组：收入高、负债率低、信用历史长。B 组：收入低、负债率高、历史短、查询多，
    而且在**同样的特征上**基础坏账水平仍高一点（``group_b_offset``）——
    这两件事混在一起，正是“同一个阈值在两组上不是同一件事”的来源。

    返回 ``X``（四列特征）、``bad``（真实坏账标签）、``group``（0=A，1=B）、
    ``p_true``（真实坏账概率，**只许拿去核对，不许进特征**）。
    """
    g = np.random.default_rng(seed + 2706)
    grp = (g.random(n) < frac_b).astype(int)
    income = np.where(grp == 0, g.normal(0.25, 0.90, n), g.normal(-0.35, 0.95, n))
    util = np.where(grp == 0, g.beta(2.0, 5.0, n), g.beta(3.0, 5.0, n))
    hist = np.where(grp == 0, g.gamma(6.0, 1.6, n), g.gamma(4.5, 1.5, n))
    inq = np.where(grp == 0, g.poisson(0.9, n), g.poisson(1.5, n)).astype(float)
    X = np.column_stack([income, (util - 0.4) / 0.2, (hist - 7.0) / 4.0, (inq - 1.2) / 1.3])
    z = cfg["b0"] + X @ cfg["beta"] + cfg["group_b_offset"] * grp
    p = 1.0 / (1.0 + np.exp(-z))
    bad = g.random(n) < p
    return {"X": X, "bad": bad, "group": grp, "p_true": p, "n": n,
            "income": income, "util": util, "hist": hist, "inq": inq}


def pass_bad_reject(score: np.ndarray, bad: np.ndarray, thr: float) -> dict:
    """给定阈值（分数高于阈值就通过）下的三个业务数：通过率、通过客户里的坏账率、
    误拒率（**本来不会坏、却被拒掉**的人占全部不会坏的人的比例）。"""
    score = np.asarray(score, float)
    bad = np.asarray(bad, bool)
    ok = score >= thr
    n = len(score)
    good = ~bad
    return {"pass_rate": float(ok.mean()),
            "bad_rate": float(bad[ok].mean()) if ok.any() else float("nan"),
            "false_reject": float((good & ~ok).sum() / max(good.sum(), 1)),
            "n_pass": int(ok.sum()), "n": n}


def solve_threshold(score: np.ndarray, bad: np.ndarray, target: float,
                    what: str = "pass_rate") -> float:
    """在候选阈值里找一个，让 ``what``（通过率或坏账率）最接近 ``target``。

    用网格 + 取最近，不用任何求根库；候选阈值就是分数本身的分位点。
    """
    grid = np.quantile(np.asarray(score, float), np.linspace(0.002, 0.998, 1200))
    vals = np.array([pass_bad_reject(score, bad, float(th))[what] for th in grid])
    ok = np.isfinite(vals)
    grid, vals = grid[ok], vals[ok]
    return float(grid[int(np.argmin(np.abs(vals - target)))])
