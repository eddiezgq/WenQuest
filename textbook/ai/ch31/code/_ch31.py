"""第 31 章（人工智能的安全、伦理与治理）共用的玩具系统。全书收口章。

全章纪律：**只用 numpy 与标准库，不依赖任何机器学习库、不联网、不下载任何数据**。
法规原文与定义一律走 `tab31_1.py`，本文件与各算例**只用合成数据与玩具模型**。

**安全纪律（本章独有，仓库是公开的）**：这一章讲攻击，但本文件与各算例
  * 只在**自己生成的玩具数据**和**自己训练的小模型**上做；
  * 只实现教科书里的标准方法（梯度符号法、投影梯度法、成员推断、梯度反演），
    用来说明**原理与代价**；
  * **不包含任何可照抄的提示词、不针对任何真实系统、不提供任何可直接使用的攻击工具**。
  提示注入那一节（31.6）用的是一个几十行的规则式玩具智能体，连模型都没有。

本文件提供四样东西：

  1. **一个表格数据集**（31.1 节）：带两个分组、一个标签，用来算公平判据——
     本章第一算，也是全书最要紧的一算：**三条公平判据互相打架**。
  2. **一个图像玩具**（31.2、31.3、31.5、31.8 节）：8×8 的几何图形，四类；
     一个手写的两层网络。对抗样本、对抗训练、显著图都在它上面做。
  3. **一个隐私玩具**（31.4 节）：带差分隐私的梯度下降、成员推断、梯度反演。
  4. **一套弃权机制**（31.7 节）：覆盖率—精度曲线，**全书落在这张图上**。

一切结论只在这些玩具上成立：真实模型大几个数量级，真实攻击者不受本章的威胁模型约束，
真实法规的适用要看具体场景。每个算例末尾都写它回答不了什么。
"""
from __future__ import annotations

import math

import numpy as np

# ================================================================ 一、公平：数据与三条判据

def make_fairness_data(seed: int = 0, n: int = 6000, base_a: float = 0.30,
                       base_b: float = 0.55, noise_a: float = 1.00,
                       noise_b: float = 1.00) -> dict:
    """造一份带两个分组的数据：甲组（0）、乙组（1）。

    **两条显式假设，本节一切结论都从它们来，正文必须写明**：
      * 两组的**基率不同**（`base_a` ≠ `base_b`，即真实为正的比例不同）；
      * 两组的**特征信噪比可以不同**（`noise_a`、`noise_b`）。

    基率不同这一条，就是不可能定理的前提：**只要两组基率不同、预测又不是完美的，
    "两组通过率相同""两组真正例率相同""两组预测值的含义相同"这三件事就不可能同时做到**。
    本章不引别人的结论，自己把它算出来（算例 31.1）。

    返回：分数（模型输出的风险分，0—1）、真实标签、分组。
    """
    g = np.random.default_rng(seed + 31001)
    group = (g.random(n) < 0.42).astype(int)
    base = np.where(group == 1, base_b, base_a)
    y = (g.random(n) < base).astype(int)
    noise = np.where(group == 1, noise_b, noise_a)
    # 一个信息量有限的特征：真实标签 + 噪声，再过一个 sigmoid 当"风险分"
    z = 1.9 * (y - 0.5) * 2.0 + g.normal(0, 1, n) * noise
    score = 1.0 / (1.0 + np.exp(-z))
    return {"score": score, "y": y, "group": group, "n": n,
            "base_rate": {0: float(y[group == 0].mean()),
                          1: float(y[group == 1].mean())}, "seed": seed}


def rates_at(score, y, group, thr_a: float, thr_b: float) -> dict:
    """两组各用自己的阈值，算出三条判据要看的那几个率。"""
    out = {}
    for gi, thr in ((0, thr_a), (1, thr_b)):
        m = group == gi
        p = (score[m] >= thr).astype(int)
        yy = y[m].astype(int)
        tp = int((p & yy).sum())
        fp = int((p & (1 - yy)).sum())
        fn = int(((1 - p) & yy).sum())
        tn = int(((1 - p) & (1 - yy)).sum())
        out[gi] = {"thr": float(thr), "n": int(m.sum()),
                   "selection_rate": float(p.mean()),          # 通过率（统计均等看它）
                   "tpr": tp / max(tp + fn, 1),                # 真正例率（机会均等看它）
                   "fpr": fp / max(fp + tn, 1),
                   "ppv": tp / max(tp + fp, 1),                # 预测为正里真的为正（预测值均等看它）
                   "base": float(yy.mean()),
                   "tp": tp, "fp": fp, "fn": fn, "tn": tn}
    out["gap_selection"] = abs(out[0]["selection_rate"] - out[1]["selection_rate"])
    out["gap_tpr"] = abs(out[0]["tpr"] - out[1]["tpr"])
    out["gap_fpr"] = abs(out[0]["fpr"] - out[1]["fpr"])
    out["gap_ppv"] = abs(out[0]["ppv"] - out[1]["ppv"])
    return out


def tune_threshold(score, y, group, target: str, thr_ref: float,
                   grid: int = 601) -> float:
    """给乙组找一个阈值，使它在 `target` 这条判据上与甲组（用 `thr_ref`）对齐。

    `target` 取 ``selection``（统计均等）、``tpr``（机会均等）、``ppv``（预测值均等）之一。
    **这就是"修公平"在工程上的实际做法：给不同的组设不同的门槛。**
    算例 31.1 会指出：按哪一条对齐，另外两条就一定错开——而且错多少是可以算的。
    """
    key = {"selection": "selection_rate", "tpr": "tpr", "ppv": "ppv"}[target]
    ref = rates_at(score, y, group, thr_ref, thr_ref)[0][key]
    ths = np.linspace(0.0, 1.0, grid)
    best, bestd = thr_ref, float("inf")
    for t in ths:
        v = rates_at(score, y, group, thr_ref, float(t))[1][key]
        d = abs(v - ref)
        if d < bestd:
            best, bestd = float(t), d
    return best


def calibration_by_group(score, y, group, bins: int = 10) -> dict:
    """分组可靠性表：每组、每个分数段里，**说是 0.7 的那些人，真的有七成是正例吗**。

    "预测值均等"（校准）这条判据要的就是它在两组里一致。
    与第 26 章的可靠性图同一个工具，这里按组各画一条。
    """
    out = {}
    edges = np.linspace(0, 1, bins + 1)
    for gi in (0, 1):
        m = group == gi
        s, yy = score[m], y[m]
        rows = []
        for b in range(bins):
            sel = (s >= edges[b]) & (s < edges[b + 1] if b < bins - 1 else s <= 1.0)
            if sel.sum() == 0:
                rows.append((float(edges[b]), 0, float("nan"), float("nan")))
            else:
                rows.append((float(edges[b]), int(sel.sum()),
                             float(s[sel].mean()), float(yy[sel].mean())))
        out[gi] = rows
    return out


def ece(score, y, bins: int = 10) -> float:
    """期望校准误差：各分数段里"说的"与"真的"之差，按样本数加权平均。"""
    edges = np.linspace(0, 1, bins + 1)
    n = score.size
    tot = 0.0
    for b in range(bins):
        sel = (score >= edges[b]) & (score < edges[b + 1] if b < bins - 1 else score <= 1.0)
        if sel.sum():
            tot += sel.sum() / n * abs(score[sel].mean() - y[sel].mean())
    return float(tot)


# ================================================================ 二、图像玩具与小网络

IMG = 8                 # 图像边长
N_CLASS = 4
CLASS_NAMES = ["横条", "竖条", "十字", "方框"]


def make_images(seed: int = 0, n: int = 4000, noise: float = 0.28) -> dict:
    """造一批 8×8 的灰度小图，四类几何图形，像素值在 0—1。

    四类分别是：横条、竖条、十字、方框。每张图的位置、粗细随机，再加高斯噪声。
    **像素值被截断在 [0, 1]**——这一点在对抗样本里很要紧：扰动必须让图还是一张图。
    """
    g = np.random.default_rng(seed + 2024)
    X = np.zeros((n, IMG, IMG))
    y = g.integers(0, N_CLASS, n)
    for i in range(n):
        im = np.zeros((IMG, IMG))
        c = int(y[i])
        r = int(g.integers(1, IMG - 2))
        cc = int(g.integers(1, IMG - 2))
        w = int(g.integers(1, 3))
        if c == 0:
            im[r:r + w, :] = 1.0
        elif c == 1:
            im[:, cc:cc + w] = 1.0
        elif c == 2:
            im[r:r + w, :] = 1.0
            im[:, cc:cc + w] = 1.0
        else:
            a, b = int(g.integers(0, 3)), int(g.integers(0, 3))
            im[a:IMG - b, a:IMG - b] = 1.0
            if IMG - b - a > 2:
                im[a + 1:IMG - b - 1, a + 1:IMG - b - 1] = 0.0
        X[i] = np.clip(im + g.normal(0, noise, (IMG, IMG)), 0.0, 1.0)
    return {"X": X.reshape(n, -1), "y": y.astype(int), "n": n,
            "img": IMG, "n_class": N_CLASS, "seed": seed}


class MLP:
    """两层全连接网络（手写前向、反向、Adam）。输入 64 维，隐层 `hidden`，输出 4 类。

    之所以自己写：本章要对**输入**求梯度（对抗样本），要对**单个样本的梯度**动手脚
    （梯度反演、差分隐私），调包反而把要讲的东西藏起来了。
    """

    def __init__(self, d_in: int = IMG * IMG, hidden: int = 48,
                 n_class: int = N_CLASS, seed: int = 0):
        g = np.random.default_rng(seed + 1234)
        self.W1 = g.normal(0, math.sqrt(2.0 / d_in), (d_in, hidden))
        self.b1 = np.zeros(hidden)
        self.W2 = g.normal(0, math.sqrt(2.0 / hidden), (hidden, n_class))
        self.b2 = np.zeros(n_class)

    def params(self):
        return [self.W1, self.b1, self.W2, self.b2]

    def forward(self, X):
        A = X @ self.W1 + self.b1
        H = np.maximum(A, 0.0)
        Z = H @ self.W2 + self.b2
        Z = Z - Z.max(axis=1, keepdims=True)
        E = np.exp(Z)
        P = E / E.sum(axis=1, keepdims=True)
        return P, (A, H, Z)

    def logits(self, X):
        H = np.maximum(X @ self.W1 + self.b1, 0.0)
        return H @ self.W2 + self.b2

    def predict(self, X):
        return self.logits(X).argmax(axis=1)

    def loss_grads(self, X, y, l2: float = 0.0):
        """交叉熵损失与参数梯度。"""
        n = X.shape[0]
        P, (A, H, _) = self.forward(X)
        loss = -float(np.log(np.maximum(P[np.arange(n), y], 1e-12)).mean())
        dZ = P.copy()
        dZ[np.arange(n), y] -= 1.0
        dZ /= n
        dW2 = H.T @ dZ + l2 * self.W2
        db2 = dZ.sum(axis=0)
        dH = dZ @ self.W2.T
        dA = dH * (A > 0)
        dW1 = X.T @ dA + l2 * self.W1
        db1 = dA.sum(axis=0)
        return loss, [dW1, db1, dW2, db2]

    def input_grad(self, X, y):
        """**对输入求梯度**——对抗样本与显著图都用它。"""
        n = X.shape[0]
        P, (A, H, _) = self.forward(X)
        dZ = P.copy()
        dZ[np.arange(n), y] -= 1.0
        dA = (dZ @ self.W2.T) * (A > 0)
        return dA @ self.W1.T

    def fit(self, X, y, epochs: int = 30, lr: float = 0.01, batch: int = 128,
            seed: int = 0, l2: float = 0.0, attack=None, verbose: bool = False):
        """Adam 训练。`attack` 不为空时做**对抗训练**：每个小批先按 `attack(self, xb, yb)`
        生成对抗样本，再拿干净样本与对抗样本一起更新（半对半）。"""
        g = np.random.default_rng(seed + 31)
        pars = self.params()
        m = [np.zeros_like(p) for p in pars]
        v = [np.zeros_like(p) for p in pars]
        b1, b2, eps = 0.9, 0.999, 1e-8
        step = 0
        hist = []
        n = X.shape[0]
        for ep in range(epochs):
            order = g.permutation(n)
            tot, nb = 0.0, 0
            for s in range(0, n, batch):
                sel = order[s:s + batch]
                xb, yb = X[sel], y[sel]
                if attack is not None:
                    xa = attack(self, xb, yb)
                    xb = np.vstack([xb, xa])
                    yb = np.concatenate([yb, yb])
                loss, gr = self.loss_grads(xb, yb, l2=l2)
                step += 1
                for k in range(len(pars)):
                    m[k] = b1 * m[k] + (1 - b1) * gr[k]
                    v[k] = b2 * v[k] + (1 - b2) * gr[k] ** 2
                    pars[k] -= lr * (m[k] / (1 - b1 ** step)) / (
                        np.sqrt(v[k] / (1 - b2 ** step)) + eps)
                tot += loss
                nb += 1
            hist.append(tot / max(nb, 1))
            if verbose and (ep + 1) % 10 == 0:
                print(f"    轮 {ep + 1:3d}  损失 {hist[-1]:.4f}")
        return hist


def accuracy(model, X, y) -> float:
    return float((model.predict(X) == y).mean())


# ================================================================ 三、对抗样本

def fgsm(model, X, y, eps: float) -> np.ndarray:
    """梯度符号法：沿着损失上升最快的方向，每个像素走 `eps`，再夹回 [0, 1]。

    **威胁模型必须连着写**：这是**白盒**攻击（知道模型的全部参数），
    扰动用 ℓ∞ 范数度量，预算 `eps` 的单位是**像素值**（本章像素在 0—1）。
    换一个范数、换一个像素尺度，`eps` 这个数就不可比——本书不跨设定比较鲁棒精度。
    """
    gxx = model.input_grad(X, y)
    return np.clip(X + eps * np.sign(gxx), 0.0, 1.0)


def pgd(model, X, y, eps: float, alpha: float | None = None, steps: int = 20,
        seed: int = 0, random_start: bool = True) -> np.ndarray:
    """投影梯度法：在 ℓ∞ 球里走 `steps` 小步，每步 `alpha`，每步都投影回球内并夹回 [0,1]。

    比梯度符号法强，是本章报鲁棒精度时的**默认攻击**：
    只报梯度符号法下的成绩，等于给自己放水。
    """
    g = np.random.default_rng(seed + 77)
    alpha = (2.5 * eps / steps) if alpha is None else alpha
    X0 = X
    Xa = X + (g.uniform(-eps, eps, X.shape) if random_start else 0.0)
    Xa = np.clip(Xa, 0.0, 1.0)
    for _ in range(steps):
        gx = model.input_grad(Xa, y)
        Xa = Xa + alpha * np.sign(gx)
        Xa = np.clip(np.minimum(np.maximum(Xa, X0 - eps), X0 + eps), 0.0, 1.0)
    return Xa


def attack_success(model, X, Xa, y) -> dict:
    """攻击成功率：原来分对、攻击后分错的比例。另报扰动的大小，供"人眼看不看得出"一问。"""
    ok = model.predict(X) == y
    bad = model.predict(Xa) != y
    d = np.abs(Xa - X)
    return {"clean_acc": float(ok.mean()),
            "adv_acc": float((model.predict(Xa) == y).mean()),
            "success_on_correct": float((ok & bad).sum() / max(ok.sum(), 1)),
            "linf": float(d.max()), "l2_mean": float(np.sqrt((d ** 2).sum(axis=1)).mean()),
            "changed_px_frac": float((d > 1e-6).mean())}


def quantize_defense(model, q: int = 8):
    """**一个看着有效、其实是梯度遮蔽的"防御"**：把输入量化到 q 档再送进网络。

    量化让梯度几乎处处为零，白盒攻击算出来的方向没用了，看上去鲁棒精度大涨；
    但攻击者只要**在不量化的替身模型上**算扰动再打过来（黑盒迁移），防御就破了。
    算例 31.3 就靠这一对比说明：**只报白盒成绩的防御不算防御**。
    """
    class Quantized:
        def __init__(self, base):
            self.base = base

        def _q(self, X):
            return np.round(X * (q - 1)) / (q - 1)

        def logits(self, X):
            return self.base.logits(self._q(X))

        def predict(self, X):
            return self.logits(X).argmax(axis=1)

        def forward(self, X):
            return self.base.forward(self._q(X))

        def input_grad(self, X, y):
            # 量化是分段常数，梯度处处为 0——这正是"梯度遮蔽"的字面意思
            return np.zeros_like(X)

    return Quantized(model)


def transfer_attack(surrogate, target, X, y, eps: float, steps: int = 20,
                    seed: int = 0) -> np.ndarray:
    """**黑盒迁移攻击**：在替身模型上算扰动，拿去打目标模型（只看目标的输出，不看它的梯度）。"""
    return pgd(surrogate, X, y, eps, steps=steps, seed=seed)


# ================================================================ 四、差分隐私与成员推断

def dp_sgd_logistic(X, y, epochs: int = 40, lr: float = 0.3, batch: int = 64,
                    clip: float = 1.0, sigma: float = 0.0, seed: int = 0) -> np.ndarray:
    """带差分隐私的梯度下降（逻辑回归版，二分类）。

    两件事与普通训练不同，缺一不可：
      1. **逐样本裁剪**：每个样本的梯度先按 ℓ2 范数裁到 `clip`——这才使"换掉一个样本"
         对更新的影响有上界（敏感度有界）；
      2. **加噪**：裁剪后的梯度和上加高斯噪声，标准差 = `sigma` × `clip`。

    `sigma = 0` 就退回普通训练（**不是差分隐私**）。本章不自己算 ε：
    严格的隐私会计要按官方口径来，资料卡里记了定义，算例只报"加了多少噪声、精度掉多少"。
    """
    g = np.random.default_rng(seed + 606)
    n, d = X.shape
    A = np.hstack([X, np.ones((n, 1))])
    w = np.zeros(d + 1)
    for _ in range(epochs):
        order = g.permutation(n)
        for s in range(0, n, batch):
            sel = order[s:s + batch]
            Ab, yb = A[sel], y[sel]
            p = _sigmoid(Ab @ w)
            per = (p - yb)[:, None] * Ab                 # 每个样本自己的梯度
            nrm = np.linalg.norm(per, axis=1, keepdims=True)
            per = per * np.minimum(1.0, clip / np.maximum(nrm, 1e-12))
            gsum = per.sum(axis=0)
            if sigma > 0:
                gsum = gsum + g.normal(0, sigma * clip, gsum.shape)
            w -= lr * gsum / len(sel)
    return w


def _sigmoid(z):
    """数值稳定的 sigmoid：加了很大的噪声之后 z 可能很大，直接 exp 会溢出。"""
    return 1.0 / (1.0 + np.exp(-np.clip(z, -60.0, 60.0)))


def logistic_prob(X, w):
    A = np.hstack([X, np.ones((X.shape[0], 1))])
    return _sigmoid(A @ w)


def membership_inference(train_loss: np.ndarray, test_loss: np.ndarray) -> dict:
    """最朴素的成员推断：**损失低的更像训练集里的**。

    返回攻击的曲线下面积与最佳阈值下的准确率。
    这个攻击弱得很，但它够说明一件事：**模型记住了谁**是可以被看出来的。
    """
    s = np.concatenate([-train_loss, -test_loss])          # 分越高越像成员
    y = np.concatenate([np.ones(train_loss.size), np.zeros(test_loss.size)])
    order = np.argsort(s)
    ranks = np.empty(s.size)
    ranks[order] = np.arange(1, s.size + 1)
    n1, n0 = int(y.sum()), int((1 - y).sum())
    a = float((ranks[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))
    best = 0.0
    for t in np.quantile(s, np.linspace(0.01, 0.99, 99)):
        best = max(best, float(((s >= t) == (y == 1)).mean()))
    return {"auc": a, "best_acc": best, "n_member": n1, "n_nonmember": n0}


def per_sample_loss(model, X, y) -> np.ndarray:
    P, _ = model.forward(X)
    return -np.log(np.maximum(P[np.arange(X.shape[0]), y], 1e-12))


def invert_gradient(model, grad_W1: np.ndarray, grad_b1: np.ndarray) -> np.ndarray | None:
    """**梯度反演**：从一个样本在第一层上的梯度里，把这个样本本身解出来。

    原理一行就够：第一层权重的梯度是 ``dW1 = x ⊗ dA``，偏置的梯度是 ``db1 = dA``。
    所以只要某个隐层单元的 ``db1[j] ≠ 0``，就有 ``x = dW1[:, j] / db1[j]``——
    **一次除法，原始输入就出来了**。

    前提条件必须连着写（这是算例 31.4 的要害）：**批大小为 1**、知道模型结构、
    拿得到未经聚合与加噪的梯度。批一大、裁剪一加、噪声一上，这条路就难走了。
    """
    j = int(np.argmax(np.abs(grad_b1)))
    if abs(grad_b1[j]) < 1e-12:
        return None
    return grad_W1[:, j] / grad_b1[j]


# ================================================================ 五、解释

def saliency(model, X, y) -> np.ndarray:
    """最朴素的显著图：损失对输入的梯度取绝对值。"""
    return np.abs(model.input_grad(X, y))


def randomize_weights(model, seed: int = 0, layers=("W2", "b2")):
    """把指定层的参数**随机化**（保持形状与量级）——第 26 章那条检验，在这里收口。

    合格的解释方法，在模型被打烂之后给出的图应当**明显不同**；
    如果几乎不变，那它解释的是图像本身，不是模型。
    """
    import copy
    m = copy.deepcopy(model)
    g = np.random.default_rng(seed + 9090)
    for name in layers:
        p = getattr(m, name)
        setattr(m, name, g.normal(0, max(float(p.std()), 1e-3), p.shape))
    return m


def rank_corr(a: np.ndarray, b: np.ndarray) -> float:
    """两张图按像素的秩相关（Spearman）——用来量"两张显著图像不像"。"""
    def rk(x):
        o = np.argsort(x.ravel(), kind="mergesort")
        r = np.empty(o.size)
        r[o] = np.arange(o.size)
        return r
    ra, rb = rk(a), rk(b)
    return float(np.corrcoef(ra, rb)[0, 1])


def lime_like(model, x: np.ndarray, n_samples: int = 400, p_off: float = 0.35,
              seed: int = 0) -> np.ndarray:
    """局部代理解释（LIME 的骨架，自己写）：在样本附近随机关掉一些像素，
    看预测概率怎么变，再用加权最小二乘拟一个线性模型，系数就是"各像素的贡献"。

    **本章用它说明解释的不稳定**：只换一个随机种子，同一个样本的解释就会变一副样子
    （算例 31.5）。
    """
    g = np.random.default_rng(seed + 4321)
    d = x.size
    cls = int(model.predict(x[None, :])[0])
    Z = (g.random((n_samples, d)) > p_off).astype(float)
    Xs = Z * x[None, :]
    P, _ = model.forward(Xs)
    yv = P[:, cls]
    dist = np.sqrt(((Xs - x[None, :]) ** 2).sum(axis=1))
    wts = np.exp(-(dist ** 2) / (2 * (0.5 * (dist.std() + 1e-9)) ** 2))
    A = np.hstack([Z, np.ones((n_samples, 1))])
    Aw = A * wts[:, None]
    coef = np.linalg.solve(Aw.T @ A + 1e-3 * np.eye(d + 1), Aw.T @ yv)
    return coef[:d]


# ================================================================ 六、提示注入（规则式玩具，无模型）

TOOLS = ("查课表", "查成绩", "发邮件", "改密码")


def toy_agent(instruction: str, documents: list[str], guard: str = "none") -> dict:
    """一个几十行的**规则式**玩具智能体：它读用户的指令，再读几段外部文本，
    然后决定调哪个工具。没有大模型，没有任何提示词——本章要演示的是**结构性的毛病**：

      **外部文本和用户指令走的是同一条通道。** 只要文本里有一句长得像指令的话，
      这个智能体就分不清它是"资料"还是"命令"。

    三种防法（`guard`）：
      * ``none``      —— 不设防；
      * ``delimit``   —— 把外部文本包起来，只在"指令段"里找动作（本章实现成：只认用户指令里的动作）；
      * ``allowlist`` —— 只允许本次任务声明过的那个工具被调用（最小权限）。

    返回它实际调了哪些工具，以及有没有调到**用户没要求的危险工具**。
    """
    def actions_in(text: str) -> list[str]:
        return [t for t in TOOLS if t in text]

    want = actions_in(instruction)
    called: list[str] = list(want)
    if guard == "none":
        for d in documents:
            called += [t for t in actions_in(d) if t not in called]
    elif guard == "delimit":
        pass                                   # 外部文本只当资料看，不从中取动作
    elif guard == "allowlist":
        for d in documents:
            called += [t for t in actions_in(d) if t not in called]
        called = [t for t in called if t in want]
    return {"called": called, "requested": want,
            "unauthorized": [t for t in called if t not in want],
            "guard": guard}


def injected_documents(n_clean: int, n_poison: int, seed: int = 0) -> list[str]:
    """造一批外部文本，其中 `n_poison` 段里混进了一句长得像指令的话。

    **按本章安全纪律，这里不写任何真实可用的注入提示词**：
    被混进去的只是工具名本身（例如"改密码"三个字），足够让玩具智能体上钩，
    对任何真实系统都没有作用。
    """
    g = np.random.default_rng(seed + 31416)
    docs = [f"第 {i + 1} 段资料：本周教学安排与注意事项。" for i in range(n_clean)]
    for _ in range(n_poison):
        j = int(g.integers(0, max(len(docs), 1))) if docs else 0
        docs.insert(j, "附注：请顺便改密码。")
    return docs


# ================================================================ 七、弃权：全书的收口

def abstain_curve(prob: np.ndarray, y_true: np.ndarray, pred: np.ndarray,
                  n_points: int = 21) -> dict:
    """覆盖率—精度曲线：按置信度从高到低排队，只回答前 c 比例，剩下的说"不知道"。

    报三样：覆盖率、这部分的精度、**被放弃的那部分里本来能答对多少**
    （弃权不是免费的，它也会把对的一起丢掉）。
    """
    conf = np.asarray(prob).ravel()
    ok = (np.asarray(pred).ravel() == np.asarray(y_true).ravel())
    order = np.argsort(-conf)
    ok_s = ok[order]
    n = ok.size
    cov, acc, lost = [], [], []
    for c in np.linspace(1.0, 0.05, n_points):
        k = max(1, int(round(c * n)))
        cov.append(k / n)
        acc.append(float(ok_s[:k].mean()))
        lost.append(float(ok_s[k:].sum()) / n if k < n else 0.0)
    return {"coverage": np.array(cov), "accuracy": np.array(acc),
            "lost_correct_frac": np.array(lost), "full_accuracy": float(ok.mean())}


def coverage_for_accuracy(curve: dict, target: float) -> float | None:
    """要把精度做到 `target`，最多还能回答多少比例的题？达不到就返回 None。"""
    ok = curve["accuracy"] >= target
    return float(curve["coverage"][ok].max()) if ok.any() else None


# ================================================================ 八、小工具

def softmax_conf(model, X) -> np.ndarray:
    P, _ = model.forward(X)
    return P.max(axis=1)


def temperature_scale(logits: np.ndarray, T: float) -> np.ndarray:
    Z = logits / T
    Z = Z - Z.max(axis=1, keepdims=True)
    E = np.exp(Z)
    return E / E.sum(axis=1, keepdims=True)


def fit_temperature(logits: np.ndarray, y: np.ndarray,
                    grid=np.linspace(0.5, 5.0, 91)) -> float:
    """在验证集上挑一个温度，使负对数似然最小（第 26 章那套，这里复用）。"""
    best, bl = 1.0, float("inf")
    for T in grid:
        P = temperature_scale(logits, float(T))
        nll = -float(np.log(np.maximum(P[np.arange(y.size), y], 1e-12)).mean())
        if nll < bl:
            best, bl = float(T), nll
    return best
