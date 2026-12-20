"""第 26 章（医疗健康）共用的玩具模型。

全章纪律（同第 23 章，另加本章两条）：

* **只用 numpy 与标准库**，不依赖任何机器学习框架、不联网、不下载任何数据集。
* **本章全部用合成数据。** 凡涉及公开数据集的数只从 `tab26_1.py` 引（那里的数来自
  `conventions/med_facts.py`），算例里一概不重算。
* **不做任何“模型与医生比”的计算**；算例里出现的患病率一律是**显式假设**，
  写在用它的算例里，不当成任何真实病种的发病率。

本章要讲清的几件事——患病率怎么把阳性预测值吃掉、阈值其实是一个决策而不是模型的一部分、
总体成绩怎么盖住某一组的塌方、分割指标按像素算和按病灶算是两回事、“概率”不是概率、
每分钟判一次的监护一天会响多少次、显著图为什么分不出训练好的模型和随机模型——
全是**算术与概率问题**，在合成人群上能算到底，而且每一条都有可核对的参照
（真值由场景自己生成，不是另一个模型的输出）。

场景：一个二分类的筛查任务。人群里每个人有一个隐变量 x（可以想成某个读数），
患病者的 x 平均高出 `sep` 个标准差；检测就是看 x 够不够大。患病率、分离度 `sep`、
各组的样本量都是**显式假设**。

本章一切“好”“不好”的结论都只在这套合成人群里成立——真临床的人群构成、金标准、
失访、标注噪声都与此不同，每个算例末尾都写它回答不了什么。
"""
from __future__ import annotations

import math

import numpy as np

# ================================================================ 一、筛查人群与四格表（26.1 节）


def sigmoid(z):
    """数值稳定的 logistic 函数。"""
    z = np.asarray(z, dtype=float)
    out = np.empty_like(z)
    pos = z >= 0
    out[pos] = 1.0 / (1.0 + np.exp(-z[pos]))
    ez = np.exp(z[~pos])
    out[~pos] = ez / (1.0 + ez)
    return out


def logit(p, eps: float = 1e-12):
    """logistic 的反函数，夹住两端免得取到无穷。"""
    p = np.clip(np.asarray(p, dtype=float), eps, 1.0 - eps)
    return np.log(p / (1.0 - p))


def expected_table(prev: float, sens: float, spec: float, n: int = 1000) -> dict:
    """给定患病率、灵敏度、特异度，**每 n 人**的四格期望人数（不抽样，直接算）。

    TP = n·prev·sens，FN = n·prev·(1−sens)，
    TN = n·(1−prev)·spec，FP = n·(1−prev)·(1−spec)。
    """
    tp = n * prev * sens
    fn = n * prev * (1.0 - sens)
    tn = n * (1.0 - prev) * spec
    fp = n * (1.0 - prev) * (1.0 - spec)
    return {"tp": tp, "fp": fp, "fn": fn, "tn": tn}


def screen_sample(n: int, prev: float, sens: float, spec: float,
                  seed: int = 0) -> tuple[np.ndarray, np.ndarray]:
    """按患病率抽一群人，再按灵敏度/特异度给每个人一个阳性/阴性结果。

    返回 (真实标签 y, 检测结果 t)，都是 0/1 数组。四格表由它们数出来，
    所以“期望值”与“抽样值”能互相核对。
    """
    g = np.random.default_rng(seed + 2601)
    y = (g.random(n) < prev).astype(int)
    u = g.random(n)
    t = np.where(y == 1, (u < sens).astype(int), (u < 1.0 - spec).astype(int))
    return y, t


def table_from_labels(y: np.ndarray, t: np.ndarray) -> dict:
    """从真实标签与判定结果数出四格表。"""
    y = np.asarray(y).astype(bool)
    t = np.asarray(t).astype(bool)
    return {"tp": float(np.sum(y & t)), "fp": float(np.sum(~y & t)),
            "fn": float(np.sum(y & ~t)), "tn": float(np.sum(~y & ~t))}


def metrics(tab: dict) -> dict:
    """四格表 → 各项指标。分母为 0 的那一项写成 nan，不拿 0 充数。

    灵敏度 = TP/(TP+FN)；特异度 = TN/(TN+FP)；
    阳性预测值 = TP/(TP+FP)；阴性预测值 = TN/(TN+FN)；
    约登指数 = 灵敏度 + 特异度 − 1；F1 = 2TP/(2TP+FP+FN)。
    """
    tp, fp, fn, tn = tab["tp"], tab["fp"], tab["fn"], tab["tn"]

    def div(a, b):
        return float(a) / float(b) if b > 0 else float("nan")

    se = div(tp, tp + fn)
    sp = div(tn, tn + fp)
    return {"sens": se, "spec": sp, "ppv": div(tp, tp + fp), "npv": div(tn, tn + fn),
            "youden": se + sp - 1.0, "f1": div(2 * tp, 2 * tp + fp + fn),
            "acc": div(tp + tn, tp + fp + fn + tn), "prev": div(tp + fn, tp + fp + fn + tn),
            "n": float(tp + fp + fn + tn)}


# ================================================================ 二、分组人群与打分模型（26.2、26.3 节）

#: 三组的**显式假设**：两家医院 + 一台新设备。信噪比（sep）与患病率都不同。
#: sep 是“患病者的读数平均高出几个标准差”——它就是这一组的信噪比。
GROUPS = {
    "hosp_a": {"zh": "医院甲", "en": "Hospital A", "n": 6000, "prev": 0.08, "sep": 2.2},
    "hosp_b": {"zh": "医院乙", "en": "Hospital B", "n": 3000, "prev": 0.12, "sep": 1.9},
    "newdev": {"zh": "新设备", "en": "New scanner", "n": 1000, "prev": 0.10, "sep": 0.85},
}


def cohort(n: int, prev: float, sep: float, seed: int = 0
           ) -> tuple[np.ndarray, np.ndarray]:
    """抽一组人：返回真实标签 y（0/1）与读数 x。

    健康者 x ~ N(0, 1)，患病者 x ~ N(sep, 1)。`sep` 越小这一组越难。
    """
    g = np.random.default_rng(seed + 7703)
    y = (g.random(n) < prev).astype(int)
    x = g.normal(0.0, 1.0, n) + sep * y
    return y, x


def grouped_cohort(groups: dict = GROUPS, seed: int = 0) -> dict:
    """按 `groups` 的设定生成三组人，另给一份合并的总体。

    返回 {"组名": {"y":…, "x":…, "zh":…, "en":…}, "_all": {...}}。
    """
    out: dict = {}
    ys, xs, gs = [], [], []
    for i, (k, c) in enumerate(groups.items()):
        y, x = cohort(c["n"], c["prev"], c["sep"], seed=seed + 101 * i)
        out[k] = {"y": y, "x": x, "zh": c["zh"], "en": c["en"],
                  "prev_set": c["prev"], "sep": c["sep"]}
        ys.append(y)
        xs.append(x)
        gs.append(np.full(len(y), i))
    out["_all"] = {"y": np.concatenate(ys), "x": np.concatenate(xs),
                   "g": np.concatenate(gs), "zh": "总体", "en": "Overall"}
    return out


def score(x, w: float = 1.0, b: float = 0.0):
    """玩具打分模型：p = sigmoid(w·x + b)。**不训练**，w 与 b 由算例显式给出。

    取 w = sep、b = −sep²/2 + logit(患病率) 时，这正是等方差正态下的**真后验概率**；
    偏离这一组取值，模型就只是“分得开但概率不对”——26.5 节要的就是这种模型。
    """
    return sigmoid(w * np.asarray(x, dtype=float) + b)


def bayes_params(prev: float, sep: float) -> tuple[float, float]:
    """等方差正态下真后验的 (w, b)：w = sep，b = −sep²/2 + logit(prev)。"""
    return float(sep), float(-0.5 * sep ** 2 + math.log(prev / (1.0 - prev)))


def at_threshold(y: np.ndarray, p: np.ndarray, thr: float) -> dict:
    """在阈值 thr 上判阳性（p ≥ thr），返回四格表。**阈值不是模型的一部分。**"""
    return table_from_labels(y, (np.asarray(p) >= thr).astype(int))


def sweep_thresholds(y: np.ndarray, p: np.ndarray, n_thr: int = 601
                     ) -> tuple[np.ndarray, list[dict]]:
    """把阈值从 0 扫到 1，返回 (阈值数组, 每个阈值上的指标字典)。"""
    thrs = np.linspace(0.0, 1.0, n_thr)
    rows = [metrics(at_threshold(y, p, float(t))) for t in thrs]
    return thrs, rows


def cost_of(tab: dict, c_fn: float, c_fp: float) -> float:
    """一套判定的总代价：漏诊数×漏诊代价 + 误诊数×误诊代价（代价比是显式假设）。"""
    return c_fn * tab["fn"] + c_fp * tab["fp"]


# ================================================================ 三、区分度与校准（26.5 节）


def auc(y: np.ndarray, p: np.ndarray) -> float:
    """曲线下面积，用秩算（等价于 Mann–Whitney U），**与单调变换无关**。"""
    y = np.asarray(y).astype(int)
    p = np.asarray(p, dtype=float)
    n1 = int(np.sum(y == 1))
    n0 = int(np.sum(y == 0))
    if n1 == 0 or n0 == 0:
        return float("nan")
    order = np.argsort(p, kind="mergesort")
    ranks = np.empty(len(p), dtype=float)
    sp = p[order]
    i = 0
    while i < len(sp):                       # 并列值取平均秩
        j = i
        while j + 1 < len(sp) and sp[j + 1] == sp[i]:
            j += 1
        ranks[order[i:j + 1]] = 0.5 * (i + j) + 1.0
        i = j + 1
    return float((np.sum(ranks[y == 1]) - n1 * (n1 + 1) / 2.0) / (n1 * n0))


def reliability(y: np.ndarray, p: np.ndarray, n_bins: int = 10) -> dict:
    """可靠性曲线：把预测概率分箱，每箱报“平均预测值”与“实际阳性比例”。

    返回各箱的中心、平均预测、实际比例、样本数（空箱的两个比例写 nan）。
    """
    y = np.asarray(y).astype(float)
    p = np.asarray(p, dtype=float)
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    idx = np.clip(np.digitize(p, edges[1:-1], right=False), 0, n_bins - 1)
    conf = np.full(n_bins, np.nan)
    frac = np.full(n_bins, np.nan)
    cnt = np.zeros(n_bins)
    for b in range(n_bins):
        m = idx == b
        cnt[b] = float(np.sum(m))
        if cnt[b] > 0:
            conf[b] = float(np.mean(p[m]))
            frac[b] = float(np.mean(y[m]))
    return {"edges": edges, "center": 0.5 * (edges[:-1] + edges[1:]),
            "conf": conf, "frac": frac, "count": cnt}


def ece(y: np.ndarray, p: np.ndarray, n_bins: int = 10) -> float:
    """期望校准误差：各箱 |实际比例 − 平均预测| 按样本数加权平均。"""
    r = reliability(y, p, n_bins)
    m = r["count"] > 0
    w = r["count"][m] / np.sum(r["count"])
    return float(np.sum(w * np.abs(r["frac"][m] - r["conf"][m])))


def nll(y: np.ndarray, p: np.ndarray) -> float:
    """负对数似然（每样本），校准好坏的另一把尺子。"""
    p = np.clip(np.asarray(p, dtype=float), 1e-12, 1 - 1e-12)
    y = np.asarray(y, dtype=float)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def fit_temperature(y: np.ndarray, p: np.ndarray, t_lo: float = 0.2,
                    t_hi: float = 8.0, n_grid: int = 4000) -> float:
    """温度缩放：在校准集上找一个 T，使 sigmoid(logit(p)/T) 的负对数似然最小。

    只有**一个**参数，而且 1/T > 0，所以这是单调变换——**排序一个都不动**，
    于是曲线下面积分毫不变。这正是 26.5 节要钉的那一点：校准与区分是两件事。
    """
    z = logit(p)
    ts = np.linspace(t_lo, t_hi, n_grid)
    best_t, best = ts[0], float("inf")
    for t in ts:
        loss = nll(y, sigmoid(z / t))
        if loss < best:
            best, best_t = loss, float(t)
    return best_t


def fit_platt(y: np.ndarray, p: np.ndarray, steps: int = 3000,
              lr: float = 0.5) -> tuple[float, float]:
    """Platt 缩放：比温度缩放**多一个截距**，拟 sigmoid(a·logit(p) + c)。

    梯度下降拟 a 与 c。只要 a > 0 它同样是单调变换，所以**排序一样不动**、
    曲线下面积一样不变；但它多出来的那个截距，治得了“训练集被富集过”带来的整体偏移——
    温度缩放治不了（算例 26.5 把这一条算出来了）。
    """
    z = logit(p)
    y = np.asarray(y, dtype=float)
    a, c = 1.0, 0.0
    for _ in range(steps):
        q = sigmoid(a * z + c)
        g = q - y
        a -= lr * float(np.mean(g * z))
        c -= lr * float(np.mean(g))
    return float(a), float(c)


def apply_platt(p: np.ndarray, a: float, c: float) -> np.ndarray:
    """把 Platt 缩放的参数作用到概率上。"""
    return sigmoid(a * logit(p) + c)


def apply_temperature(p: np.ndarray, t: float) -> np.ndarray:
    """把温度 T 作用到概率上：sigmoid(logit(p)/T)。"""
    return sigmoid(logit(p) / t)


# ================================================================ 四、一维“病灶分割”玩具（26.4 节）


def lesion_case(length: int, start: int, size: int, pred_start: int,
                pred_size: int) -> tuple[np.ndarray, np.ndarray]:
    """一条长 `length` 的扫描线上，真值区间与预测区间各画成 0/1 数组。"""
    g = np.zeros(length, dtype=int)
    pr = np.zeros(length, dtype=int)
    g[max(0, start):max(0, start) + size] = 1
    pr[max(0, pred_start):max(0, pred_start) + pred_size] = 1
    return g, pr


def dice(g: np.ndarray, pr: np.ndarray) -> float:
    """Dice 系数 2|交| / (|真| + |预测|)；两边都空时记 1。"""
    gs, ps = float(np.sum(g)), float(np.sum(pr))
    if gs + ps == 0:
        return 1.0
    return 2.0 * float(np.sum(g * pr)) / (gs + ps)


def iou(g: np.ndarray, pr: np.ndarray) -> float:
    """交并比。两边都空时记 1。"""
    inter = float(np.sum(g * pr))
    union = float(np.sum((g + pr) > 0))
    return 1.0 if union == 0 else inter / union


def lesion_scene(n_cases: int = 400, length: int = 512, seed: int = 0,
                 small_frac: float = 0.6, offset_px: int = 1,
                 miss_small_p: float = 0.55) -> list[dict]:
    """一批扫描线：每条上有一处病灶，大小分两档（小病灶占 `small_frac`）。

    预测的做法是**同一套行为**：命中的病灶整体平移 `offset_px` 个像素、宽度略有出入；
    小病灶有 `miss_small_p` 的概率被整个漏掉；另外每条线上有一定概率多报一处假病灶。
    这些都是**显式假设**，为的是让“按像素”和“按病灶”两种口径能在同一批预测上对照。
    """
    g = np.random.default_rng(seed + 4409)
    cases = []
    for _ in range(n_cases):
        small = g.random() < small_frac
        size = int(g.integers(4, 9)) if small else int(g.integers(60, 121))
        start = int(g.integers(20, length - size - 20))
        missed = small and (g.random() < miss_small_p)
        if missed:
            p_start, p_size = 0, 0
        else:
            p_start = start + offset_px
            p_size = max(1, size + int(g.integers(-1, 2)))
        truth, pred = lesion_case(length, start, size, p_start, p_size)
        if g.random() < 0.08:                       # 偶尔多报一处假病灶
            fs = int(g.integers(0, length - 12))
            if abs(fs - start) > size + 12:
                pred[fs:fs + int(g.integers(4, 10))] = 1
        cases.append({"truth": truth, "pred": pred, "small": bool(small),
                      "size": size, "missed": bool(missed)})
    return cases


def pixel_scores(cases: list[dict]) -> dict:
    """**按像素**的口径：把所有扫描线的像素倒进一个池子里一起算。

    大病灶的像素多，所以它在池子里说了算——这正是本节要指出来的地方。
    """
    tp = fp = fn = 0.0
    for c in cases:
        t, p = c["truth"], c["pred"]
        tp += float(np.sum(t * p))
        fp += float(np.sum((1 - t) * p))
        fn += float(np.sum(t * (1 - p)))
    d = 2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) > 0 else 1.0
    return {"tp": tp, "fp": fp, "fn": fn, "dice": d,
            "sens": tp / (tp + fn) if tp + fn > 0 else float("nan")}


def lesion_scores(cases: list[dict], hit_iou: float = 0.1) -> dict:
    """**按病灶**的口径：一处病灶要么被发现要么没被发现，大小不计。

    判定“发现”的标准是与真值区间的交并比 ≥ `hit_iou`（显式假设）。
    另外数出“多报的病灶”——与真值完全不沾边的那些连通块。
    """
    hit = 0
    tot = 0
    false_les = 0
    for c in cases:
        t, p = c["truth"], c["pred"]
        tot += 1
        blocks = _blocks(p)
        touched = [b for b in blocks if np.sum(t[b[0]:b[1]]) > 0]
        if touched and iou(t, p) >= hit_iou:
            hit += 1
        false_les += len(blocks) - len(touched)
    return {"n_lesion": tot, "hit": hit, "miss": tot - hit,
            "sens": hit / tot if tot else float("nan"),
            "false_per_case": false_les / tot if tot else float("nan")}


def _blocks(a: np.ndarray) -> list[tuple[int, int]]:
    """一维 0/1 数组里的连通块，返回 [(起, 止), ...]（左闭右开）。"""
    a = np.asarray(a).astype(int)
    d = np.diff(np.concatenate([[0], a, [0]]))
    starts = np.flatnonzero(d == 1)
    ends = np.flatnonzero(d == -1)
    return list(zip(starts.tolist(), ends.tolist()))


def dice_shift(size: int, offset: int) -> float:
    """长 `size` 的病灶整体平移 `offset` 个像素后的 Dice（闭式：1 − offset/size）。

    交集 = max(size − offset, 0)，两边像素数都是 size，于是
    Dice = 2·max(size−offset,0) / (2·size) = max(1 − offset/size, 0)。
    **同样偏 1 个像素，病灶越小掉得越狠**——这就是 Dice 对小目标敏感的全部原因。
    """
    return max(0.0, 1.0 - offset / float(size))


# ================================================================ 五、连续监护与警报（26.6 节）

MINUTES_PER_DAY = 24 * 60


def false_alarms_per_day(spec: float, true_event_minutes: int = 0,
                         minutes: int = MINUTES_PER_DAY) -> float:
    """每分钟判一次时，一天的假警报期望次数 = （非事件分钟数）×（1 − 特异度）。"""
    return (minutes - true_event_minutes) * (1.0 - spec)


def spec_for_budget(budget: float, true_event_minutes: int = 0,
                    minutes: int = MINUTES_PER_DAY) -> float:
    """要把“每天假警报”压到 `budget` 次以内，特异度至少要多高（闭式反解）。"""
    return 1.0 - budget / float(minutes - true_event_minutes)


def monitor_day(sens: float, spec: float, n_events: int = 3,
                event_minutes: int = 5, seed: int = 0,
                minutes: int = MINUTES_PER_DAY) -> dict:
    """模拟一天的连续监护：每分钟判一次，返回真/假警报的分钟序列与计数。

    `n_events` 次真事件，每次持续 `event_minutes` 分钟（**显式假设**）。
    """
    g = np.random.default_rng(seed + 9181)
    y = np.zeros(minutes, dtype=int)
    starts = np.sort(g.choice(np.arange(30, minutes - event_minutes - 30),
                              size=n_events, replace=False))
    for s in starts:
        y[s:s + event_minutes] = 1
    u = g.random(minutes)
    alarm = np.where(y == 1, (u < sens).astype(int), (u < 1.0 - spec).astype(int))
    return {"y": y, "alarm": alarm, "starts": starts,
            "true_alarm": int(np.sum(alarm * y)), "false_alarm": int(np.sum(alarm * (1 - y))),
            "events_caught": int(sum(1 for s in starts
                                     if np.sum(alarm[s:s + event_minutes]) > 0)),
            "n_events": n_events}


# ================================================================ 六、显著图与“清醒检查”（26.7 节）

IMG = 8                      # 玩具“影像”是 8×8 的小图

LESION_PIX = np.zeros(IMG * IMG, dtype=bool)
LESION_PIX.reshape(IMG, IMG)[5:7, 5:7] = True        # 真正与标签有关的那几个像素


# ---- 带权值共享的玩具卷积网（真实影像模型都是卷积的，这一条很要紧，见算例 26.7）

def toy_conv_images(n: int, seed: int = 0, contrast: float = 6.0
                    ) -> tuple[np.ndarray, np.ndarray]:
    """玩具影像（n×8×8）：每张自带两条随机位置的亮横条与一条亮竖条

    （可以想成肋骨、导线、标记），病灶是右下角 2×2 的亮块。
    **只有那一小块与标签有关**，条纹纯属干扰；但条纹在像素值上比病灶还显眼，
    这正是显著图容易被输入本身带着走的地方（算例 26.7）。
    `contrast` 是条纹与背景的亮度比（显式假设，默认 6）。
    """
    g = np.random.default_rng(seed + 6607)
    y = (g.random(n) < 0.5).astype(int)
    X = np.empty((n, IMG, IMG))
    for i in range(n):
        img = 0.15 + 0.05 * np.abs(g.normal(0.0, 1.0, (IMG, IMG)))
        for _ in range(2):
            r = int(g.integers(0, IMG))
            img[r, :] += g.uniform(0.6, 1.0) * contrast
        c = int(g.integers(0, IMG))
        img[:, c] += g.uniform(0.5, 0.9) * contrast
        if y[i] == 1:
            img[5:7, 5:7] += 0.5 * contrast                 # 病灶
        X[i] = img
    return X, y


def init_conv(n_filt: int = 6, seed: int = 0) -> dict:
    """玩具卷积网：n_filt 个 3×3 卷积核（tanh）→ 全局平均池化 → 线性 → logistic。"""
    g = np.random.default_rng(seed + 7709)
    return {"K": g.normal(0.0, 0.35, (n_filt, 3, 3)), "bc": np.zeros(n_filt),
            "w2": g.normal(0.0, 0.5, n_filt), "b2": 0.0}


def conv_forward(net: dict, X: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """前向：返回 (隐层 tanh 激活 H[n, f, 6, 6], 输出概率 p)。3×3 valid 卷积。"""
    X = np.asarray(X, dtype=float)
    n = len(X)
    K, bc = net["K"], net["bc"]
    nf = K.shape[0]
    m = IMG - 2
    a = np.zeros((n, nf, m, m))
    for di in range(3):
        for dj in range(3):
            patch = X[:, di:di + m, dj:dj + m]               # n×m×m
            a += np.einsum("nij,f->nfij", patch, K[:, di, dj])
    a += bc[None, :, None, None]
    H = np.tanh(a)
    pooled = H.mean(axis=(2, 3))
    return H, sigmoid(pooled @ net["w2"] + net["b2"])


def conv_input_grad(net: dict, X: np.ndarray) -> np.ndarray:
    """输出对输入的梯度 ∂p/∂x（解析求），形状与 X 相同。

    权值共享意味着这张梯度图在空间上是**同一组核**铺出来的——
    所以哪怕核是随机的，图上留下的仍是输入自己的纹理。算例 26.7 要的就是这一点。
    """
    X = np.asarray(X, dtype=float)
    n = len(X)
    H, p = conv_forward(net, X)
    m = IMG - 2
    # δ[n,f,i,j] = ∂p/∂a = p(1−p)·w2[f]/(m²)·(1−H²)
    delta = (p * (1 - p))[:, None, None, None] * net["w2"][None, :, None, None] \
        / (m * m) * (1.0 - H ** 2)
    G = np.zeros((n, IMG, IMG))
    for di in range(3):
        for dj in range(3):
            G[:, di:di + m, dj:dj + m] += np.einsum("nfij,f->nij", delta,
                                                    net["K"][:, di, dj])
    return G


def train_conv(X: np.ndarray, y: np.ndarray, n_filt: int = 6, steps: int = 1000,
               lr: float = 0.25, seed: int = 0) -> dict:
    """全批量梯度下降训这个卷积玩具网——纯 numpy。"""
    net = init_conv(n_filt, seed)
    X = np.asarray(X, dtype=float)
    n = len(y)
    m = IMG - 2
    for _ in range(steps):
        H, p = conv_forward(net, X)
        pooled = H.mean(axis=(2, 3))
        d_out = (p - y) / n                                   # ∂L/∂z
        gw2 = pooled.T @ d_out
        gb2 = float(np.sum(d_out))
        dH = d_out[:, None, None, None] * net["w2"][None, :, None, None] / (m * m)
        da = dH * (1.0 - H ** 2)
        gK = np.zeros_like(net["K"])
        for di in range(3):
            for dj in range(3):
                gK[:, di, dj] = np.einsum("nfij,nij->f", da, X[:, di:di + m, dj:dj + m])
        gbc = da.sum(axis=(0, 2, 3))
        net["K"] -= lr * gK
        net["bc"] -= lr * gbc
        net["w2"] -= lr * gw2
        net["b2"] -= lr * gb2
    return net


def randomize_conv(net: dict, seed: int = 0, last_only: bool = False) -> dict:
    """把卷积网的权重随机化，**保持每层的形状与尺度**，只把里面的数换掉。"""
    g = np.random.default_rng(seed + 9907)
    new = {k: (v.copy() if hasattr(v, "copy") else v) for k, v in net.items()}
    new["w2"] = g.normal(0.0, float(np.std(net["w2"])) + 1e-12, net["w2"].shape)
    new["b2"] = 0.0
    if not last_only:
        new["K"] = g.normal(0.0, float(np.std(net["K"])) + 1e-12, net["K"].shape)
        new["bc"] = np.zeros_like(net["bc"])
    return new


def conv_saliency(net: dict, X: np.ndarray, kind: str = "grad_x_input") -> np.ndarray:
    """卷积玩具网的显著图：`grad` = |∂p/∂x|，`grad_x_input` = |x ⊙ ∂p/∂x|。"""
    G = conv_input_grad(net, X)
    if kind == "grad":
        return np.abs(G)
    if kind == "grad_x_input":
        return np.abs(G * np.asarray(X, dtype=float))
    raise ValueError(kind)


def rank_corr(a: np.ndarray, b: np.ndarray) -> float:
    """斯皮尔曼秩相关（并列取平均秩）——比较两张显著图“亮的地方排得像不像”。"""
    return float(np.corrcoef(_rank(np.asarray(a).ravel()),
                             _rank(np.asarray(b).ravel()))[0, 1])


def _rank(v: np.ndarray) -> np.ndarray:
    order = np.argsort(v, kind="mergesort")
    r = np.empty(len(v), dtype=float)
    sv = v[order]
    i = 0
    while i < len(sv):
        j = i
        while j + 1 < len(sv) and sv[j + 1] == sv[i]:
            j += 1
        r[order[i:j + 1]] = 0.5 * (i + j) + 1.0
        i = j + 1
    return r


def topk_overlap(a: np.ndarray, b: np.ndarray, k: int = 8) -> float:
    """两张显著图“最亮的 k 个像素”重合几成——看图的人实际看的就是这几个点。"""
    ia = set(np.argsort(np.asarray(a).ravel())[-k:].tolist())
    ib = set(np.argsort(np.asarray(b).ravel())[-k:].tolist())
    return len(ia & ib) / float(k)
