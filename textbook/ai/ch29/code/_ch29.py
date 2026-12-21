"""第 29 章（智慧教育）共用的玩具学习模型。

全章纪律：**只用 numpy 与标准库，不依赖任何机器学习库、不联网、不下载任何数据**。
深度知识追踪是本文件里自己写的循环网络（前向、反向传播都手写），不是调包。
公开数据集与法规里的数一律走 `tab29_1.py`，本文件与各算例**只用合成数据**——
所以这里算出来的每个数，都能从下面这几十行假设里推到底，也只在这套假设里成立。

场景：一门课，若干**知识点**（skill），若干**学生**。每个学生对每个知识点有一个
**掌握状态**（会 / 不会），做题时：

  * 不会的时候，有 `guess` 的概率蒙对；
  * 会了的时候，有 `slip` 的概率失手做错；
  * 每做一道题（不论对错），有 `learn` 的概率从"不会"变成"会"；
  * **一旦会了就不会忘**（经典贝叶斯知识追踪的假设，本章明写它不真）。

这就是 Corbett & Anderson 那套贝叶斯知识追踪的生成过程。本章全部要害在于：

  **掌握状态看不见，只看得见对错。** 教学系统要做的每一个决定——判不判他会了、
  要不要推下一题、要不要给老师报警——都是在"看不见"的东西上做的。

两条贯穿全章的主线：
  1. **判据即决策**（29.2、29.3 节）：把"连对 N 题就算会了"换成别的 N，
     假掌握率与假未掌握率一起动，谁都不占便宜——与第 26 章"阈值即决策"同一个家族。
  2. **划分口径**（29.1、29.4 节）：按题随机划分会把同一个学生的前后两题分到训练集和
     测试集两边，模型只要会"抄最近一题"就能拿高分；按学生划分才量得出它学没学到东西。

本章一切结论只在这套合成课程里成立：真实学生会遗忘、会抄答案、会猜题型，
知识点之间有先修关系，题目难度也不是同一个知识点里都一样。每个算例末尾都写它回答不了什么。
"""
from __future__ import annotations

import math

import numpy as np

# ================================================================ 一、课程与学生

N_SKILLS = 8
N_STUDENTS = 2500
SEQ_LEN = 60

# 每个知识点一组贝叶斯知识追踪参数（显式假设，全章共用）。
# 顺序：p_init（一上来就会的比例）、p_learn（做一题学会的概率）、
#       p_guess（不会时蒙对）、p_slip（会了却做错）
SKILL_PARAMS = np.array([
    #  init  learn  guess  slip
    [0.20, 0.120, 0.250, 0.080],   # 0 概念题，选择题四选一，蒙对率高
    [0.35, 0.180, 0.200, 0.060],   # 1 容易的计算
    [0.10, 0.070, 0.250, 0.100],   # 2 难的计算
    [0.25, 0.140, 0.150, 0.090],   # 3 读图
    [0.15, 0.090, 0.330, 0.070],   # 4 判断题，三选一
    [0.30, 0.160, 0.180, 0.050],   # 5 代入公式
    [0.08, 0.055, 0.200, 0.120],   # 6 综合题，最难，也最容易失手
    [0.40, 0.200, 0.220, 0.070],   # 7 记忆性内容
])

SKILL_NAMES = ["概念辨析", "一步计算", "多步计算", "读图取数",
               "判断正误", "公式代入", "综合应用", "术语记忆"]


def skill_params(s: int) -> dict:
    """第 s 个知识点的四个参数，取出来当字典用（算例里要逐个印，别写死数字）。"""
    p = SKILL_PARAMS[s]
    return {"init": float(p[0]), "learn": float(p[1]),
            "guess": float(p[2]), "slip": float(p[3])}


def simulate_student(rng: np.random.Generator, skills: np.ndarray,
                     params: np.ndarray = SKILL_PARAMS) -> tuple[np.ndarray, np.ndarray]:
    """一个学生按给定的知识点序列做题，返回（对错，做这一题时他真的会不会）。

    第二个返回值是**上帝视角**：真实掌握状态。现实里谁也看不见它，
    本章拿它当真值，用来量各种判据到底判错了多少——这是合成数据的唯一好处。
    """
    n = skills.size
    correct = np.zeros(n, dtype=np.int8)
    known = np.zeros(n, dtype=np.int8)
    # 每个知识点当前是否已掌握
    state = rng.random(params.shape[0]) < params[:, 0]
    for t in range(n):
        s = int(skills[t])
        k = bool(state[s])
        known[t] = k
        p_right = (1.0 - params[s, 3]) if k else params[s, 2]
        correct[t] = 1 if rng.random() < p_right else 0
        if not k and rng.random() < params[s, 1]:
            state[s] = True          # 做完这一题学会了（对错都可能学会）
    return correct, known


# ---- 真实学生比贝叶斯知识追踪的假设复杂的那四件事（`world="rich"` 时才打开）
RICH = {
    "forget": 0.035,        # 每做一题，已掌握的知识点有这个概率退回"不会"（BKT 假设它为 0）
    "item_sd": 0.55,        # 同一个知识点里，不同题目的难易（logit 尺度；BKT 假设同一个难度）
    "ability_sd": 0.65,     # 学生个体能力（logit 尺度；BKT 对全班用同一组参数）
    "prereq_boost": 2.2,    # 先修知识点已掌握时，学会本知识点的概率乘这个数
}

# 先修关系：知识点 i 的先修是 PREREQ[i]（−1 表示没有先修）
PREREQ = np.array([-1, 0, 1, -1, 0, 1, 2, -1])


def _logit(p):
    p = min(max(float(p), 1e-6), 1 - 1e-6)
    return math.log(p / (1 - p))


def _sig(z):
    return 1.0 / (1.0 + math.exp(-z))


def simulate_student_rich(rng: np.random.Generator, skills: np.ndarray,
                          params: np.ndarray = SKILL_PARAMS,
                          rich: dict = RICH) -> tuple[np.ndarray, np.ndarray]:
    """同样一个学生，但**比贝叶斯知识追踪的假设多四件事**：会遗忘、题目有难易、
    学生有个体能力、知识点之间有先修关系。

    这四件事一开，贝叶斯知识追踪就成了**被错误设定的模型**（它的假设不成立），
    于是"更灵活的模型会不会更好"才成为一个真问题——29.1 节就在这里分叉。
    """
    n = skills.size
    correct = np.zeros(n, dtype=np.int8)
    known = np.zeros(n, dtype=np.int8)
    state = rng.random(params.shape[0]) < params[:, 0]
    ability = rng.normal(0.0, rich["ability_sd"])
    item_eff = rng.normal(0.0, rich["item_sd"], n)      # 每道题自己的难易
    for t in range(n):
        s = int(skills[t])
        k = bool(state[s])
        known[t] = k
        base = _logit(1.0 - params[s, 3]) if k else _logit(params[s, 2])
        correct[t] = 1 if rng.random() < _sig(base + ability - item_eff[t]) else 0
        if not k:
            pl = params[s, 1]
            pre = int(PREREQ[s])
            if pre >= 0 and state[pre]:
                pl = min(0.95, pl * rich["prereq_boost"])
            if rng.random() < pl:
                state[s] = True
        elif rng.random() < rich["forget"]:
            state[s] = False                            # 会了也可能忘——BKT 里没有这一条
    return correct, known


def make_class(seed: int = 0, n_students: int = N_STUDENTS, seq_len: int = SEQ_LEN,
               params: np.ndarray = SKILL_PARAMS, order: str = "mixed",
               world: str = "bkt") -> dict:
    """造一个班：每个学生一条作答序列。

    `order` 决定题目怎么排：
      * ``mixed``   —— 知识点随机交替（本章默认，像题库随机出题）；
      * ``blocked`` —— 一个知识点连着做完再换下一个（像课后练习册）。

    `world` 决定学生有多像真人：
      * ``bkt``  —— 严格按贝叶斯知识追踪的假设生成（不遗忘、同知识点同难度、全班同参数）。
        **在这种数据上，带真参数的贝叶斯知识追踪就是理论上界**，任何模型都追不上它，
        所以"深度模型更强"在这里不可能成立——29.1 节先把这一点钉死。
      * ``rich`` —— 再加上遗忘、题目难易、个体能力、先修关系（见 `RICH`）。
        贝叶斯知识追踪的假设在这里不成立，比较才有意义。
    """
    rng = np.random.default_rng(seed + 29001)
    n_sk = params.shape[0]
    S = np.zeros((n_students, seq_len), dtype=np.int16)
    C = np.zeros((n_students, seq_len), dtype=np.int8)
    K = np.zeros((n_students, seq_len), dtype=np.int8)
    per = max(1, seq_len // n_sk)
    sim = simulate_student_rich if world == "rich" else simulate_student
    for i in range(n_students):
        if order == "blocked":
            base = np.repeat(rng.permutation(n_sk), per)
            if base.size < seq_len:
                base = np.concatenate([base, rng.integers(0, n_sk, seq_len - base.size)])
            seq = base[:seq_len]
        else:
            seq = rng.integers(0, n_sk, seq_len)
        c, k = sim(rng, seq, params)
        S[i], C[i], K[i] = seq, c, k
    return {"skills": S, "correct": C, "known": K, "n_students": n_students,
            "seq_len": seq_len, "n_skills": n_sk, "params": params, "order": order,
            "world": world, "seed": seed}


def shuffle_within_student(cls: dict, seed: int = 0) -> dict:
    """把每个学生序列里的题目**打乱顺序**（对错跟着题一起搬）。

    打乱之后"学习"这件事就没了：掌握状态不再随时间单调变好，
    只剩下"这个学生大致什么水平、这个知识点大致多难"。
    **靠建模学习过程取胜的模型会掉下来，靠猜平均水平取胜的模型几乎不动**——
    29.1 节用这一手检验模型到底学到了什么。
    """
    g = np.random.default_rng(seed + 1717)
    S = cls["skills"].copy()
    C = cls["correct"].copy()
    K = cls["known"].copy()
    for i in range(S.shape[0]):
        p = g.permutation(S.shape[1])
        S[i], C[i], K[i] = S[i][p], C[i][p], K[i][p]
    out = dict(cls)
    out.update({"skills": S, "correct": C, "known": K, "shuffled": True})
    return out


# ================================================================ 二、贝叶斯知识追踪

def bkt_forward(correct: np.ndarray, p: dict) -> np.ndarray:
    """给一个知识点的一串对错，逐题更新"已经掌握"的后验概率。

    每一步两件事（这就是动画 29.2.1 要画的那棵树）：
      1. **看见对错，修正信念**（贝叶斯）——对了就往上抬，错了就往下压，
         抬多少压多少由 guess 与 slip 说了算；
      2. **做完一题，可能学会**（转移）——p ← p + (1−p)·learn。

    返回长度 n+1 的数组：第 0 项是做题前的先验，第 t 项是做完前 t 题之后的后验。
    """
    g, s, l = p["guess"], p["slip"], p["learn"]
    out = np.empty(correct.size + 1)
    pk = p["init"]
    out[0] = pk
    for t, c in enumerate(correct):
        if c:
            num = pk * (1.0 - s)
            den = num + (1.0 - pk) * g
        else:
            num = pk * s
            den = num + (1.0 - pk) * (1.0 - g)
        post = num / max(den, 1e-12)
        pk = post + (1.0 - post) * l       # 做完这一题之后，可能刚学会
        out[t + 1] = pk
    return out


def bkt_predict_next(correct: np.ndarray, p: dict) -> float:
    """下一题做对的概率 = P(会)·(1−slip) + P(不会)·guess。"""
    pk = bkt_forward(correct, p)[-1]
    return pk * (1.0 - p["slip"]) + (1.0 - pk) * p["guess"]


def bkt_fit(seqs: list[np.ndarray], grid: int = 11, iters: int = 60,
            seed: int = 0) -> dict:
    """用极大似然估计一个知识点的四个参数（粗网格起步 + 坐标上升细调）。

    真实系统用期望最大化算法；这里用更直白的办法，为的是让读者能一眼看出
    "参数是被似然挑出来的"，以及**不同参数组合给出几乎一样的似然**（参数不可辨识，
    这是知识追踪里一条著名的毛病，29.1 节要讲）。
    """
    def loglik(q):
        tot = 0.0
        for c in seqs:
            pk = q["init"]
            for x in c:
                pr = pk * (1.0 - q["slip"]) + (1.0 - pk) * q["guess"]
                tot += math.log(max(pr if x else 1.0 - pr, 1e-12))
                if x:
                    num = pk * (1.0 - q["slip"])
                    den = num + (1.0 - pk) * q["guess"]
                else:
                    num = pk * q["slip"]
                    den = num + (1.0 - pk) * (1.0 - q["guess"])
                post = num / max(den, 1e-12)
                pk = post + (1.0 - post) * q["learn"]
        return tot

    lo = {"init": 0.02, "learn": 0.01, "guess": 0.02, "slip": 0.01}
    hi = {"init": 0.80, "learn": 0.45, "guess": 0.45, "slip": 0.35}
    axes = {k: np.linspace(lo[k], hi[k], grid) for k in lo}
    best = {k: float(np.median(axes[k])) for k in axes}
    best_ll = loglik(best)
    rng = np.random.default_rng(seed + 77)
    keys = list(axes)
    for it in range(iters):
        k = keys[it % len(keys)]
        cand = axes[k] if it < len(keys) * 2 else np.clip(
            best[k] + rng.normal(0, 0.04, 7), lo[k], hi[k])
        for v in cand:
            q = dict(best)
            q[k] = float(v)
            ll = loglik(q)
            if ll > best_ll:
                best_ll, best = ll, q
    best["loglik"] = best_ll
    return best


# ================================================================ 三、掌握判据

def mastery_run_length(correct: np.ndarray, n: int) -> int | None:
    """"连对 n 题"的判据：返回第几题判定掌握（从 1 数），一直没判就返回 None。"""
    run = 0
    for t, c in enumerate(correct):
        run = run + 1 if c else 0
        if run >= n:
            return t + 1
    return None


def mastery_threshold(correct: np.ndarray, p: dict, thr: float) -> int | None:
    """"后验概率超过 thr"的判据（真实智能辅导系统常用 0.95）。"""
    post = bkt_forward(correct, p)
    for t in range(1, post.size):
        if post[t] >= thr:
            return t
    return None


def judge_quality(cls: dict, skill: int, rule, n_min: int = 4) -> dict:
    """量一个掌握判据判错了多少：假掌握、假未掌握、平均判定用了几题。

    **假掌握**：判了掌握，但当时他其实不会（上帝视角说了算）；
    **假未掌握**：做完整段都没判掌握，而他其实早就会了。
    只统计这个知识点至少做了 `n_min` 题的学生。
    """
    S, C, K = cls["skills"], cls["correct"], cls["known"]
    n_fm = n_fnm = n_judged = n_used = 0
    steps = []
    for i in range(cls["n_students"]):
        idx = np.flatnonzero(S[i] == skill)
        if idx.size < n_min:
            continue
        n_used += 1
        c = C[i, idx]
        k = K[i, idx]
        t = rule(c)
        if t is None:
            if k[-1]:                       # 最后一题时他其实已经会了
                n_fnm += 1
        else:
            n_judged += 1
            steps.append(t)
            if not k[t - 1]:                # 判定的那一刻他其实不会
                n_fm += 1
    return {"n_students": n_used, "n_judged": n_judged,
            "false_mastery": n_fm / max(n_judged, 1),
            "false_non_mastery": n_fnm / max(n_used, 1),
            "judged_rate": n_judged / max(n_used, 1),
            "mean_items": float(np.mean(steps)) if steps else float("nan")}


def run_length_false_rate(guess: float, slip: float, n: int) -> float:
    """解析解：**完全不会**的学生靠蒙连对 n 题的概率 = guess^n。

    判据的假掌握率不等于它——还要乘上"走到这一步时他仍不会"的比例——
    但这个数是下界，一眼就能看出 n 取小了有多危险。
    """
    return float(guess ** n)


# ================================================================ 四、深度知识追踪（手写循环网络）

class DKT:
    """深度知识追踪：一个单层**门控循环网络**（GRU），输入"这一题是哪个知识点、对还是错"，
    输出"下一题各知识点做对的概率"。前向与反向传播全部手写，只用 numpy。

    结构：
        x_t ∈ R^{2S}（这一题的 one-hot，对与错分两段）
        z_t = σ(x_t W_xz + h_{t−1} W_hz + b_z)          更新门：这一步要不要改状态
        r_t = σ(x_t W_xr + h_{t−1} W_hr + b_r)          重置门：算新状态时还听不听旧状态
        n_t = tanh(x_t W_xn + r_t ⊙ (h_{t−1} W_hn) + b_n)
        h_t = (1 − z_t) ⊙ n_t + z_t ⊙ h_{t−1}
        y_t = σ(h_t W_y + b_y) ∈ R^S
    损失只在"下一题实际考的那个知识点"那一维上算交叉熵。

    **为什么必须带门**：这门课有八个知识点交替出题，一个知识点上下两次作答之间隔着七八步。
    不带门的循环网络（h_t = tanh(…)）梯度传不回去那么远，实测比带门的低好几个点，
    连带真参数的贝叶斯知识追踪都追不上——这不是"深度模型不行"，是**网络结构选错了**。
    `gated=False` 就是那个不带门的版本，留着给算例 29.1 做对照。
    这件事本身就是 29.1 节要讲的（算例 29.1 把两种结构并排跑给读者看）。

    本章用它演示的另一件事：它很容易学到"最近答对了就都会"这条捷径，
    所以按题随机划分时成绩好看，按学生划分、或者把题目顺序打乱之后就塌。
    """

    def __init__(self, n_skills: int, hidden: int = 24, seed: int = 0,
                 gated: bool = True):
        g = np.random.default_rng(seed + 1301)
        self.S = n_skills
        self.H = hidden
        self.gated = gated
        D = 2 * n_skills
        sc = 1.0 / math.sqrt(hidden)
        if gated:
            self.Wx = g.normal(0, sc, (D, 3 * hidden))       # [z | r | n]
            self.Wh = g.normal(0, sc, (hidden, 3 * hidden))
            self.bh = np.zeros(3 * hidden)
        else:
            self.Wx = g.normal(0, sc, (D, hidden))
            self.Wh = g.normal(0, sc, (hidden, hidden))
            self.bh = np.zeros(hidden)
        self.Wy = g.normal(0, sc, (hidden, n_skills))
        self.by = np.zeros(n_skills)

    def _params(self):
        return [self.Wx, self.Wh, self.bh, self.Wy, self.by]

    # ---- 输入编码：第 t 步喂进去的是第 t 题的（知识点，对错）
    def _encode(self, skills: np.ndarray, correct: np.ndarray) -> np.ndarray:
        n, T = skills.shape
        X = np.zeros((n, T, 2 * self.S))
        idx = skills.astype(int) + self.S * (1 - correct.astype(int))
        X[np.arange(n)[:, None], np.arange(T)[None, :], idx] = 1.0
        return X

    def forward(self, skills: np.ndarray, correct: np.ndarray):
        """返回每一步对**下一题**各知识点的预测概率，以及中间量（反传要用）。"""
        n, T = skills.shape
        H_ = self.H
        X = self._encode(skills, correct)
        H = np.zeros((n, T, H_))
        cache = []
        h = np.zeros((n, H_))
        for t in range(T):
            if self.gated:
                xg = X[:, t] @ self.Wx + self.bh
                hg = h @ self.Wh
                z = 1.0 / (1.0 + np.exp(-(xg[:, :H_] + hg[:, :H_])))
                r = 1.0 / (1.0 + np.exp(-(xg[:, H_:2 * H_] + hg[:, H_:2 * H_])))
                hn_pre = hg[:, 2 * H_:]
                nt = np.tanh(xg[:, 2 * H_:] + r * hn_pre)
                h_new = (1.0 - z) * nt + z * h
                cache.append((z, r, nt, hn_pre, h))
                h = h_new
            else:
                h = np.tanh(X[:, t] @ self.Wx + h @ self.Wh + self.bh)
                cache.append(None)
            H[:, t] = h
        Z = H @ self.Wy + self.by
        Y = 1.0 / (1.0 + np.exp(-Z))
        return Y, H, X, cache

    def _grads(self, skills, correct, mask):
        """一次前向 + 一次反向，返回损失与各参数的梯度。

        只有 `mask` 为 True 的那些 (学生, 步) 参与损失——29.1 节三种划分口径
        就是靠换 `mask` 实现的：同一套数据、同一个模型，只换哪些格子算分。
        """
        n, T = skills.shape
        H_ = self.H
        Y, H, X, cache = self.forward(skills[:, :-1], correct[:, :-1])
        tgt_s = skills[:, 1:].astype(int)
        tgt_y = correct[:, 1:].astype(float)
        m = mask[:, 1:].astype(float)
        rows = np.arange(n)[:, None]
        cols = np.arange(T - 1)[None, :]
        p = Y[rows, cols, tgt_s]
        eps = 1e-9
        denom = max(m.sum(), 1.0)
        loss = -float((m * (tgt_y * np.log(p + eps)
                            + (1 - tgt_y) * np.log(1 - p + eps))).sum()) / denom

        dZ = np.zeros_like(Y)
        dZ[rows, cols, tgt_s] = (p - tgt_y) * m / denom
        dWy = np.einsum("nth,nts->hs", H, dZ)
        dby = dZ.sum(axis=(0, 1))
        dH = dZ @ self.Wy.T

        dWx = np.zeros_like(self.Wx)
        dWh = np.zeros_like(self.Wh)
        dbh = np.zeros_like(self.bh)
        dh_next = np.zeros((n, H_))
        for t in range(T - 2, -1, -1):
            dh = dH[:, t] + dh_next
            if self.gated:
                z, r, nt, hn_pre, h_prev = cache[t]
                dn = dh * (1.0 - z) * (1.0 - nt * nt)
                dz = dh * (h_prev - nt) * z * (1.0 - z)
                dr = dn * hn_pre * r * (1.0 - r)
                g_in = np.concatenate([dz, dr, dn], axis=1)        # 对 xg 的梯度
                g_h = np.concatenate([dz, dr, dn * r], axis=1)     # 对 hg 的梯度
                dWx += X[:, t].T @ g_in
                dWh += h_prev.T @ g_h
                dbh += g_in.sum(axis=0)
                dh_next = g_h @ self.Wh.T + dh * z
            else:
                dz = dh * (1.0 - H[:, t] ** 2)
                h_prev = H[:, t - 1] if t > 0 else np.zeros((n, H_))
                dWx += X[:, t].T @ dz
                dWh += h_prev.T @ dz
                dbh += dz.sum(axis=0)
                dh_next = dz @ self.Wh.T
        return loss, (dWx, dWh, dbh, dWy, dby)

    def fit(self, skills, correct, mask, epochs: int = 25, lr: float = 0.03,
            batch: int = 128, seed: int = 0, verbose: bool = False, clip: float = 5.0):
        """小批量训练，优化器是手写的 Adam（自适应步长）。

        为什么不是普通的梯度下降：循环网络的梯度在不同参数上量级差几十倍，
        固定步长要么太慢要么发散——这一条本身就是 29.1 节顺带要讲的工程常识。
        梯度还要按范数截断（`clip`），否则长序列上偶发的大梯度会把权重掀翻。
        """
        g = np.random.default_rng(seed + 55)
        n = skills.shape[0]
        pars = self._params()
        m = [np.zeros_like(x) for x in pars]
        v = [np.zeros_like(x) for x in pars]
        b1, b2, eps = 0.9, 0.999, 1e-8
        step = 0
        hist = []
        for ep in range(epochs):
            order = g.permutation(n)
            tot = 0.0
            nb = 0
            for b in range(0, n, batch):
                sel = order[b:b + batch]
                if mask[sel].sum() == 0:
                    continue
                loss, gr = self._grads(skills[sel], correct[sel], mask[sel])
                gn = math.sqrt(sum(float((x * x).sum()) for x in gr))
                scale = min(1.0, clip / max(gn, 1e-12))
                step += 1
                for k in range(len(pars)):
                    gv = gr[k] * scale
                    m[k] = b1 * m[k] + (1 - b1) * gv
                    v[k] = b2 * v[k] + (1 - b2) * gv * gv
                    mh = m[k] / (1 - b1 ** step)
                    vh = v[k] / (1 - b2 ** step)
                    pars[k] -= lr * mh / (np.sqrt(vh) + eps)
                tot += loss
                nb += 1
            hist.append(tot / max(nb, 1))
            if verbose and (ep + 1) % 10 == 0:
                print(f"    轮 {ep + 1:3d}  训练损失 {hist[-1]:.4f}")
        return hist

    def predict(self, skills, correct):
        """对每一步的**下一题**给出预测概率（长度 T−1）。"""
        Y = self.forward(skills[:, :-1], correct[:, :-1])[0]
        n = skills.shape[0]
        T = skills.shape[1]
        rows = np.arange(n)[:, None]
        cols = np.arange(T - 1)[None, :]
        return Y[rows, cols, skills[:, 1:].astype(int)]


def bkt_predict_all(cls: dict, params_by_skill: list[dict]) -> np.ndarray:
    """贝叶斯知识追踪对每一步下一题的预测概率，形状与 `DKT.predict` 对齐。

    每个知识点各算各的后验：第 t 步看这个知识点**在此之前**的那些题。
    """
    S, C = cls["skills"], cls["correct"]
    n, T = S.shape
    out = np.zeros((n, T - 1))
    for i in range(n):
        hist: dict[int, list[int]] = {}
        for t in range(T - 1):
            s = int(S[i, t])
            hist.setdefault(s, []).append(int(C[i, t]))
            s2 = int(S[i, t + 1])
            p = params_by_skill[s2]
            seq = np.array(hist.get(s2, []), dtype=np.int8)
            pk = bkt_forward(seq, p)[-1] if seq.size else p["init"]
            out[i, t] = pk * (1 - p["slip"]) + (1 - pk) * p["guess"]
    return out


# ================================================================ 五、三种划分口径

def split_masks(cls: dict, frac: float = 0.25, seed: int = 0) -> dict:
    """同一套作答数据，三种划分口径，各返回（训练掩码，测试掩码）。

      * ``random``：按**题**随机抽 frac 当测试——同一个学生的前后两题会被分到两边；
      * ``student``：按**学生**整条抽 frac 当测试——测试学生在训练集里一条都没有；
      * ``time``：每个学生序列的**后 frac** 当测试——预测的是"以后"。

    第九次露面了：换一个划分口径，同一个模型的成绩会变成另一回事。
    """
    rng = np.random.default_rng(seed + 404)
    n, T = cls["skills"].shape
    out = {}

    m = rng.random((n, T)) < frac
    out["random"] = (~m, m)

    pick = rng.random(n) < frac
    tr = np.ones((n, T), bool)
    te = np.zeros((n, T), bool)
    tr[pick] = False
    te[pick] = True
    out["student"] = (tr, te)

    cut = int(round(T * (1 - frac)))
    tr = np.zeros((n, T), bool)
    te = np.zeros((n, T), bool)
    tr[:, :cut] = True
    te[:, cut:] = True
    out["time"] = (tr, te)
    return out


# ================================================================ 六、指标

def auc(y: np.ndarray, p: np.ndarray) -> float:
    """曲线下面积，按秩算（Mann–Whitney 的等价形式），不调包。"""
    y = np.asarray(y).ravel().astype(int)
    p = np.asarray(p).ravel().astype(float)
    n1 = int(y.sum())
    n0 = y.size - n1
    if n1 == 0 or n0 == 0:
        return float("nan")
    order = np.argsort(p, kind="mergesort")
    ranks = np.empty(p.size, dtype=float)
    ranks[order] = np.arange(1, p.size + 1)
    # 并列的分要取平均秩，否则会把"全给同一个分"的模型算成 1.0
    sp = p[order]
    i = 0
    while i < sp.size:
        j = i
        while j + 1 < sp.size and sp[j + 1] == sp[i]:
            j += 1
        if j > i:
            ranks[order[i:j + 1]] = (i + 1 + j + 1) / 2.0
        i = j + 1
    return float((ranks[y == 1].sum() - n1 * (n1 + 1) / 2.0) / (n1 * n0))


def accuracy(y, p, thr: float = 0.5) -> float:
    return float((np.asarray(y).ravel() == (np.asarray(p).ravel() >= thr)).mean())


def rmse(y, p) -> float:
    d = np.asarray(y).ravel().astype(float) - np.asarray(p).ravel()
    return float(np.sqrt((d * d).mean()))


def cohen_kappa(a: np.ndarray, b: np.ndarray, k: int) -> float:
    """Cohen 的 kappa：两位评分者在 k 档上的一致性，扣掉"碰巧一致"。"""
    a = np.asarray(a, int)
    b = np.asarray(b, int)
    n = a.size
    M = np.zeros((k, k))
    np.add.at(M, (a, b), 1.0)
    po = np.trace(M) / n
    pe = float((M.sum(axis=1) / n) @ (M.sum(axis=0) / n))
    return float((po - pe) / max(1 - pe, 1e-12))


def quadratic_weighted_kappa(a: np.ndarray, b: np.ndarray, k: int) -> float:
    """加权 kappa（二次权重）：差一档扣一点，差三档扣很多——作文评分的标准做法。

    **准确率在这里是错的尺子**：五档评分里"差一档"和"差四档"不是一回事。
    """
    a = np.asarray(a, int)
    b = np.asarray(b, int)
    n = a.size
    O = np.zeros((k, k))
    np.add.at(O, (a, b), 1.0)
    ha = np.bincount(a, minlength=k).astype(float)
    hb = np.bincount(b, minlength=k).astype(float)
    E = np.outer(ha, hb) / n
    i = np.arange(k)
    W = (i[:, None] - i[None, :]) ** 2 / (k - 1) ** 2
    return float(1.0 - (W * O).sum() / max((W * E).sum(), 1e-12))


def recall_at_budget(y: np.ndarray, score: np.ndarray, budget: int) -> dict:
    """固定运营预算下的查全率：**只联系得过来分最高的那 budget 个学生**。

    与第 27 章"每天只复核得过来 N 单"同一个手法。报三件事：
    查全率、这一批里真有风险的比例（精确率）、白打扰了多少人。
    """
    y = np.asarray(y).ravel().astype(int)
    s = np.asarray(score).ravel().astype(float)
    budget = int(min(budget, y.size))
    idx = np.argsort(-s)[:budget]
    tp = int(y[idx].sum())
    pos = int(y.sum())
    return {"budget": budget, "tp": tp, "recall": tp / max(pos, 1),
            "precision": tp / max(budget, 1), "wasted": budget - tp,
            "n_positive": pos, "n": int(y.size)}


# ================================================================ 七、挂科预警（29.4 节）

def make_cohort(seed: int = 0, n: int = 1200) -> dict:
    """造一届学生，用来做"会不会挂科"的预警。

    每个学生有：基础（看不见的能力）、投入度、**两组人口学分组**（甲组、乙组），
    以及前八周的平时成绩与作业提交率。乙组的平时成绩系统性地更分散——
    **不是因为他们更差，是因为他们的课业环境噪声更大**（例如打工、照顾家人）。
    这条显式假设是 29.4 节公平那一问的全部来源，算例里会反复指出。
    """
    g = np.random.default_rng(seed + 9001)
    group = (g.random(n) < 0.35).astype(int)         # 1 = 乙组
    ability = g.normal(0.0, 1.0, n)
    effort = np.clip(g.normal(0.55, 0.22, n), 0.02, 1.0)
    noise_sd = np.where(group == 1, 0.95, 0.45)      # 乙组的观测噪声大一倍
    weekly = np.clip(
        0.55 + 0.18 * ability[:, None] + 0.20 * (effort[:, None] - 0.55)
        + g.normal(0, 1, (n, 8)) * noise_sd[:, None] * 0.18, 0.0, 1.0)
    submit = np.clip(effort[:, None] + g.normal(0, 0.15, (n, 8)), 0, 1) > 0.35
    # 真实的挂科：由能力与投入决定，**与分组无关**（这一条很重要）
    z = -1.15 - 1.05 * ability - 1.35 * (effort - 0.55)
    p_fail = 1.0 / (1.0 + np.exp(-z))
    fail = (g.random(n) < p_fail).astype(int)
    return {"group": group, "weekly": weekly, "submit": submit.astype(float),
            "fail": fail, "ability": ability, "effort": effort,
            "p_fail": p_fail, "n": n, "seed": seed}


def logistic_fit(X: np.ndarray, y: np.ndarray, iters: int = 400, lr: float = 0.35,
                 l2: float = 1e-3) -> np.ndarray:
    """手写逻辑回归（带偏置，梯度下降）。返回权重向量，最后一维是偏置。"""
    n, d = X.shape
    A = np.hstack([X, np.ones((n, 1))])
    w = np.zeros(d + 1)
    for _ in range(iters):
        p = 1.0 / (1.0 + np.exp(-A @ w))
        gradient = A.T @ (p - y) / n + l2 * np.concatenate([w[:-1], [0.0]])
        w -= lr * gradient
    return w


def logistic_predict(X: np.ndarray, w: np.ndarray) -> np.ndarray:
    A = np.hstack([X, np.ones((X.shape[0], 1))])
    return 1.0 / (1.0 + np.exp(-A @ w))


def group_rates(y: np.ndarray, pred: np.ndarray, group: np.ndarray) -> dict:
    """分组报表：每组的预警率、命中率（查全）、误扰率（假阳性率）、精确率。

    **只报总体就是漏报**（本章口径第 2 条）。这张表是 29.4 与 29.6 两节的骨架。
    """
    out = {}
    for gidx in (0, 1):
        m = group == gidx
        yy = y[m].astype(int)
        pp = pred[m].astype(int)
        tp = int((pp & yy).sum())
        fp = int((pp & (1 - yy)).sum())
        fn = int(((1 - pp) & yy).sum())
        tn = int(((1 - pp) & (1 - yy)).sum())
        out[gidx] = {
            "n": int(m.sum()), "flag_rate": float(pp.mean()),
            "tpr": tp / max(tp + fn, 1), "fpr": fp / max(fp + tn, 1),
            "precision": tp / max(tp + fp, 1), "base_rate": float(yy.mean()),
            "tp": tp, "fp": fp, "fn": fn, "tn": tn}
    return out


# ================================================================ 八、批改一致性（29.3 节）

def make_essays(seed: int = 0, n: int = 400, k: int = 5) -> dict:
    """造一批作文：每篇有一个"真实水平"，两位人类评委各给一个分（1..k）。

    人类评分 = 真实水平 + 评委的宽严偏置 + 噪声，再四舍五入到 1..k。
    **两位人类之间的一致性就是这门差事的天花板**——29.3 节一切比较都要先摆出这个数，
    否则"人机一致性 0.7"听起来像好成绩，其实可能还没到人类自己的水平。
    """
    g = np.random.default_rng(seed + 6113)
    latent = g.normal(0, 1, n)
    def rate(bias, sd):
        z = latent + bias + g.normal(0, sd, n)
        q = np.clip(np.round((z + 2.2) / 4.4 * (k - 1)) + 1, 1, k)
        return q.astype(int)
    return {"latent": latent, "h1": rate(+0.10, 0.62), "h2": rate(-0.12, 0.70),
            "k": k, "n": n, "seed": seed}


def machine_rate(essays: dict, seed: int = 0, sd: float = 0.55, bias: float = 0.0,
                 drift: float = 0.0) -> np.ndarray:
    """机器评分。`drift` 是**同一份答卷两次评分的漂移**（温度不为零的后果）：
    它不是偏置，而是每次重评都重新抽一次的那部分随机。"""
    g = np.random.default_rng(seed + 8821)
    k = essays["k"]
    z = essays["latent"] + bias + g.normal(0, sd, essays["n"]) \
        + g.normal(0, drift, essays["n"])
    return np.clip(np.round((z + 2.2) / 4.4 * (k - 1)) + 1, 1, k).astype(int)


# ================================================================ 九、小工具

def wilson(p: float, n: int, z: float = 1.96) -> tuple[float, float]:
    """比例的 Wilson 区间——样本小的时候别用正态近似（本章学生数常常只有几十）。"""
    if n <= 0:
        return (float("nan"), float("nan"))
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(max(p * (1 - p) / n + z * z / (4 * n * n), 0.0)) / d
    return (max(0.0, c - h), min(1.0, c + h))


def pearson(a, b) -> float:
    a = np.asarray(a, float).ravel()
    b = np.asarray(b, float).ravel()
    return float(np.corrcoef(a, b)[0, 1])


def spearman(a, b) -> float:
    def rk(x):
        o = np.argsort(np.asarray(x, float).ravel(), kind="mergesort")
        r = np.empty(o.size)
        r[o] = np.arange(o.size)
        return r
    return pearson(rk(a), rk(b))
