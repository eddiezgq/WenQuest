"""第 28 章（推荐系统与互联网平台）共用的玩具平台。

全章纪律：**只用 numpy 与标准库，不依赖任何机器学习库、不联网、不下载任何数据**。
矩阵分解是本文件里自己写的交替最小二乘，不是调包。公开数据集与论文里的数一律走
`tab28_1.py`，本文件与各算例**只用合成数据**——所以这里算出来的每个数，都能从下面
这几十行假设里推到底，也只在这套假设里成立。

场景：一个“在线课程平台”。若干用户、若干课程。每门课有
  * 一个**真实质量** q（学完以后值不值），
  * 一个**标题吸引力** a（点不点得动手指），
  * 若干**主题标签**；
用户有自己的主题偏好。本章全部要害在于：**q 与 a 是两回事**（本文件里二者独立抽样），
而平台能当场看见的只有点击。

两层行为模型（本章主线）：
  1. **点击概率** = f(标题吸引力, 主题匹配度) × 位置偏置——当场就知道；
  2. **学完概率**（点进去之后学不学得完） = g(真实质量, 主题匹配度)——**要几周后才知道**，
     而且与标题吸引力**完全无关**。

于是“点击最优”的排序与“学完最优”的排序不是同一个排序（算例 28.2），
而用点击训出来的模型再去决定曝光，就形成反馈回路（算例 28.3）。

本章一切结论都只在这套合成平台里成立：真实平台的用户行为、冷启动分布、曝光机制都与此不同，
每个算例末尾都会写它回答不了什么。
"""
from __future__ import annotations

import math

import numpy as np

# ================================================================ 一、平台与两层行为模型

N_USERS = 600
N_ITEMS = 200
N_TOPICS = 8

# 点击模型的系数（显式假设，全章共用）
CLICK = {
    "bias": -1.60,          # 常数项
    "w_appeal": 1.60,       # 标题吸引力的权重
    "w_match": 4.20,        # 主题匹配度的权重（相对平均匹配度）
    "pos_decay": 0.55,      # 位置偏置的衰减指数：第 k 位（从 0 数）乘 1/(1+k)^decay
}

# 学完模型的系数（**不含标题吸引力**——本章要害）
DONE = {
    "bias": -0.55,
    "w_quality": 3.20,      # 真实质量的权重
    "w_match": 1.60,        # 主题匹配度的权重
}

DELAY_ROUNDS = 3            # “学完”要几轮（几周）之后才看得到——第 t 轮只能用到第 t−3 轮的学完数据


def _sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


def make_platform(seed: int = 0, n_users: int = N_USERS, n_items: int = N_ITEMS,
                  n_topics: int = N_TOPICS) -> dict:
    """造一个在线课程平台：课程的质量、吸引力、主题，用户的主题偏好与活跃度。

    质量与吸引力**独立抽样**，所以平台里一定存在“标题好看但学不完”的课，
    也一定存在“标题平淡但质量极高”的课——后者就是算例 28.3 要盯的那一门。
    """
    g = np.random.default_rng(seed + 20281)

    # ---- 课程：主题（一个主标签 + 一个弱副标签）、真实质量、标题吸引力
    main = g.integers(0, n_topics, n_items)
    side = (main + g.integers(1, n_topics, n_items)) % n_topics
    item_topic = np.zeros((n_items, n_topics))
    item_topic[np.arange(n_items), main] = 0.78
    item_topic[np.arange(n_items), side] = 0.22

    quality = g.beta(2.0, 2.0, n_items)          # 真实质量，0—1
    appeal = g.beta(2.0, 2.0, n_items)           # 标题吸引力，0—1，与质量独立

    # ---- 用户：主题偏好（集中在两三个主题上）、活跃度
    pref = g.dirichlet(np.full(n_topics, 0.45), n_users)
    activity = g.lognormal(0.0, 0.5, n_users)

    # ---- 开局的曝光势能：平台一上线就不是均匀的（老课、被编辑推过的课占便宜）
    prior_pop = g.lognormal(0.0, 0.90, n_items)
    prior_pop /= prior_pop.sum()

    P = {"n_users": n_users, "n_items": n_items, "n_topics": n_topics,
         "item_topic": item_topic, "item_main": main, "quality": quality,
         "appeal": appeal, "pref": pref, "activity": activity, "prior_pop": prior_pop,
         "seed": seed}
    P["match"] = match_matrix(P)
    P["p_click"] = p_click_matrix(P)
    P["p_done"] = p_done_matrix(P)
    return P


def match_matrix(P: dict) -> np.ndarray:
    """主题匹配度矩阵（用户 × 课程），归到 0—1：用户偏好向量点课程标签向量。"""
    M = P["pref"] @ P["item_topic"].T
    return M / max(float(M.max()), 1e-12)


def p_click_matrix(P: dict) -> np.ndarray:
    """**第一层**：不计位置时的点击概率（用户 × 课程）= σ(b + w_a·吸引力 + w_m·匹配度)。"""
    m = P["match"]
    z = (CLICK["bias"] + CLICK["w_appeal"] * P["appeal"][None, :]
         + CLICK["w_match"] * (m - m.mean()))
    return _sigmoid(z)


def p_done_matrix(P: dict) -> np.ndarray:
    """**第二层**：点进去之后学完的概率 = σ(b + w_q·真实质量 + w_m·匹配度)。

    **标题吸引力不在里面**，而且这个数要几周之后才观测得到。
    """
    m = P["match"]
    z = (DONE["bias"] + DONE["w_quality"] * (P["quality"][None, :] - 0.5)
         + DONE["w_match"] * (m - m.mean()))
    return _sigmoid(z)


def position_bias(k: int) -> np.ndarray:
    """位置偏置：排在第 j 位（从 0 数）的课被看见的相对概率 1/(1+j)^decay。"""
    return 1.0 / (1.0 + np.arange(k)) ** CLICK["pos_decay"]


# ================================================================ 二、曝光一轮

def topk(scores: np.ndarray, k: int, mask: np.ndarray | None = None) -> np.ndarray:
    """每一行取分最高的 k 个（返回列号，已按分从高到低排好）。

    `mask` 为 True 的位置不许出现在结果里（例如用户已经学过的课）。
    """
    S = np.array(scores, dtype=float, copy=True)
    if mask is not None:
        S[mask] = -np.inf
    idx = np.argpartition(-S, kth=k - 1, axis=1)[:, :k]
    rows = np.arange(S.shape[0])[:, None]
    order = np.argsort(-S[rows, idx], axis=1)
    return idx[rows, order]


def expose(P: dict, lists: np.ndarray, rng: np.random.Generator,
           users: np.ndarray | None = None) -> dict:
    """把排好的推荐位推出去，采样点击与学完。

    返回这一轮的点击矩阵、学完矩阵、曝光计数，以及点击率与学完率。
    **学完只在点击之后才可能发生**，而且本函数返回的学完数据在回路里要延迟若干轮才可用。
    """
    n_u, k = lists.shape
    users = np.arange(n_u) if users is None else users
    pb = position_bias(k)[None, :]
    pc = P["p_click"][users[:, None], lists] * pb
    clicked = rng.random(pc.shape) < pc
    pd = P["p_done"][users[:, None], lists]
    done = clicked & (rng.random(pd.shape) < pd)

    C = np.zeros((P["n_users"], P["n_items"]))
    D = np.zeros_like(C)
    E = np.zeros_like(C)
    np.add.at(E, (users[:, None] * np.ones((1, k), int), lists), 1.0)
    np.add.at(C, (users[:, None] * np.ones((1, k), int), lists), clicked.astype(float))
    np.add.at(D, (users[:, None] * np.ones((1, k), int), lists), done.astype(float))
    n_slot = clicked.size
    return {"clicks": C, "dones": D, "exposure": E, "lists": lists, "users": users,
            "n_clicks": int(clicked.sum()), "n_dones": int(done.sum()), "n_slots": n_slot,
            "ctr": float(clicked.sum()) / n_slot, "done_rate": float(done.sum()) / n_slot,
            "done_per_click": float(done.sum()) / max(int(clicked.sum()), 1)}


def logging_policy_scores(P: dict, rng: np.random.Generator,
                          w_match: float = 3.0, sigma: float = 1.1) -> np.ndarray:
    """开局的日志策略：**曝光势能 + 弱个性化 + 随机**——平台上一版推荐系统的样子。

    真实平台的历史数据就是这么来的：**日志不是从“用户 × 物品”里随机抽的**，
    它是上一版策略挑出来给人看的那一小撮。本章一切离线评测的偏差都从这里起头。
    """
    base = 0.9 * np.log(P["prior_pop"] + 1e-12)
    noise = rng.normal(0.0, sigma, (P["n_users"], P["n_items"]))
    return base[None, :] + w_match * P["match"] + noise


def build_log(P: dict, rounds: int = 6, k: int = 10, seed: int = 0) -> dict:
    """用日志策略跑若干轮，攒出一份“历史数据”。每条交互带轮次（时间戳）。

    返回点击计数矩阵、学完计数矩阵、曝光计数矩阵，以及按轮次切开的逐轮点击矩阵。
    """
    rng = np.random.default_rng(seed + 40817)
    C = np.zeros((P["n_users"], P["n_items"]))
    D = np.zeros_like(C)
    E = np.zeros_like(C)
    per_round = []
    for t in range(rounds):
        s = logging_policy_scores(P, rng)
        lists = topk(s, k)
        r = expose(P, lists, rng)
        C += r["clicks"]
        D += r["dones"]
        E += r["exposure"]
        per_round.append(r["clicks"].copy())
    return {"clicks": C, "dones": D, "exposure": E, "per_round": per_round,
            "rounds": rounds, "k": k}


# ================================================================ 三、打分器（都是自己写的）

def als_fit(R: np.ndarray, d: int = 16, reg: float = 0.08, alpha: float = 18.0,
            iters: int = 8, seed: int = 0, item_group: np.ndarray | None = None
            ) -> tuple[np.ndarray, np.ndarray]:
    """隐式反馈的矩阵分解，交替最小二乘（Hu 等人的加权形式），**手写，只用 numpy**。

    目标：min Σ c_ui (p_ui − uᵀv)² + λ(‖U‖² + ‖V‖²)，其中 p = 1{有交互}、c = 1 + α·次数。
    两组参数轮流用正规方程解闭式解；每轮 (用户数 + 课程数) 个 d×d 线性方程组。

    `item_group` 给出每门课用哪一行嵌入（算例 28.5 的哈希分桶用它：同桶共用一行）。
    """
    n_u, n_i = R.shape
    grp = np.arange(n_i) if item_group is None else np.asarray(item_group)
    n_g = int(grp.max()) + 1
    g = np.random.default_rng(seed + 991)
    U = 0.08 * g.standard_normal((n_u, d))
    V = 0.08 * g.standard_normal((n_g, d))
    # 把课程的交互按组合并（不分桶时就是原矩阵）
    Rg = np.zeros((n_u, n_g))
    np.add.at(Rg.T, grp, R.T)
    Pm = (Rg > 0).astype(float)
    Cm = 1.0 + alpha * Rg
    I = np.eye(d)
    for _ in range(iters):
        VtV = V.T @ V
        for u in range(n_u):
            nz = np.flatnonzero(Pm[u])
            if nz.size == 0:
                U[u] = 0.0
                continue
            Vn = V[nz]
            w = Cm[u, nz] - 1.0
            A = VtV + Vn.T @ (w[:, None] * Vn) + reg * I
            U[u] = np.linalg.solve(A, Vn.T @ Cm[u, nz])
        UtU = U.T @ U
        for i in range(n_g):
            nz = np.flatnonzero(Pm[:, i])
            if nz.size == 0:
                V[i] = 0.0
                continue
            Un = U[nz]
            w = Cm[nz, i] - 1.0
            A = UtU + Un.T @ (w[:, None] * Un) + reg * I
            V[i] = np.linalg.solve(A, Un.T @ Cm[nz, i])
    return U, V


def als_scores(U: np.ndarray, V: np.ndarray, item_group: np.ndarray | None = None,
               n_items: int | None = None) -> np.ndarray:
    """矩阵分解的打分矩阵（用户 × 课程）。分桶时同桶的课拿同一个分。"""
    S = U @ V.T
    if item_group is None:
        return S
    return S[:, np.asarray(item_group)]


def popularity_scores(R: np.ndarray) -> np.ndarray:
    """流行度基线：所有用户一张榜，分 = 这门课在训练数据里被交互了多少次。

    **本章第一个要打赢的对手。** 它没有任何个性化，也没有任何参数要调。
    """
    pop = R.sum(axis=0)
    return np.repeat(pop[None, :], R.shape[0], axis=0)


# ================================================================ 四、指标

def hit_rate(lists: np.ndarray, truth: list[set], k: int | None = None) -> float:
    """命中率 @k：有多少比例的用户，前 k 条里至少有一条是他在测试集里真的点了的。"""
    k = lists.shape[1] if k is None else k
    hits = 0
    n = 0
    for u, s in enumerate(truth):
        if not s:
            continue
        n += 1
        if any(int(i) in s for i in lists[u, :k]):
            hits += 1
    return hits / max(n, 1)


def ndcg(lists: np.ndarray, truth: list[set], k: int | None = None) -> float:
    """归一化折损累计增益 @k：命中越靠前越值钱，1/log2(位次+1)；理想排序归一。"""
    k = lists.shape[1] if k is None else k
    disc = 1.0 / np.log2(np.arange(k) + 2.0)
    tot = 0.0
    n = 0
    for u, s in enumerate(truth):
        if not s:
            continue
        n += 1
        gain = np.array([1.0 if int(i) in s else 0.0 for i in lists[u, :k]])
        ideal = disc[:min(len(s), k)].sum()
        tot += float((gain * disc).sum()) / ideal
    return tot / max(n, 1)


def coverage(lists: np.ndarray, n_items: int) -> float:
    """覆盖率：全平台的推荐位一共露出过多少比例的课程。"""
    return len(np.unique(lists)) / n_items


def gini(counts: np.ndarray) -> float:
    """曝光的基尼系数：0 = 人人有份，1 = 全被一门课占了。"""
    x = np.sort(np.asarray(counts, dtype=float))
    n = x.size
    s = x.sum()
    if s <= 0:
        return 0.0
    return float((2.0 * np.arange(1, n + 1) - n - 1.0) @ x / (n * s))


def entropy_bits(counts: np.ndarray) -> float:
    """曝光分布的熵（比特）：越大越分散。与基尼系数互为参照，防止只看一个数被骗。"""
    p = np.asarray(counts, dtype=float)
    s = p.sum()
    if s <= 0:
        return 0.0
    p = p[p > 0] / s
    return float(-(p * np.log2(p)).sum())


# ================================================================ 五、训练集与测试集的三种划分

def split_random(C_rounds: list[np.ndarray], frac: float = 0.25, seed: int = 0):
    """**随机划分**：把所有交互混在一起随机抽一部分当测试。时间顺序被打乱了。"""
    rng = np.random.default_rng(seed + 7)
    tot = sum(C_rounds)
    tr = np.zeros_like(tot)
    te_sets: list[set] = [set() for _ in range(tot.shape[0])]
    us, it = np.nonzero(tot)
    pick = rng.random(us.size) < frac
    for u, i, p in zip(us, it, pick):
        if p:
            te_sets[u].add(int(i))
        else:
            tr[u, i] = tot[u, i]
    return tr, te_sets


def split_time(C_rounds: list[np.ndarray], n_test_rounds: int = 2):
    """**按时间划分**：最后几轮当测试，之前的当训练。预测的是“以后”，不是“别处”。"""
    tr = sum(C_rounds[:-n_test_rounds])
    te = sum(C_rounds[-n_test_rounds:])
    # 训练集里已经出现过的那一条不算“新命中”，从测试集里去掉（三种划分同一口径）
    te_sets = [set(np.flatnonzero((te[u] > 0) & (tr[u] == 0)).tolist())
               for u in range(te.shape[0])]
    return tr, te_sets


def split_user(C_rounds: list[np.ndarray], frac: float = 0.25, seed: int = 0):
    """**按用户划分**：一部分用户整个拿去做测试——他们在训练集里一条记录都没有。"""
    rng = np.random.default_rng(seed + 11)
    tot = sum(C_rounds)
    n_u = tot.shape[0]
    test_u = rng.random(n_u) < frac
    tr = tot.copy()
    tr[test_u] = 0.0
    te_sets = [set(np.flatnonzero(tot[u]).tolist()) if test_u[u] else set()
               for u in range(n_u)]
    return tr, te_sets


# ================================================================ 六、重排：主题多样性约束

def rerank_diversity(lists_long: np.ndarray, item_main: np.ndarray, k: int,
                     max_per_topic: int) -> np.ndarray:
    """重排：从长候选里按原序往下挑，**同一主题最多 max_per_topic 条**，挑满 k 条。

    挑不满就把约束放开补齐（真实系统也只能这么办）——所以约束太紧时它会自己失效。
    """
    n_u, L = lists_long.shape
    out = np.empty((n_u, k), dtype=int)
    for u in range(n_u):
        cnt: dict[int, int] = {}
        picked: list[int] = []
        for i in lists_long[u]:
            t = int(item_main[i])
            if cnt.get(t, 0) < max_per_topic:
                picked.append(int(i))
                cnt[t] = cnt.get(t, 0) + 1
            if len(picked) == k:
                break
        if len(picked) < k:
            for i in lists_long[u]:
                if int(i) not in picked:
                    picked.append(int(i))
                if len(picked) == k:
                    break
        out[u] = picked[:k]
    return out


# ================================================================ 七、回路：推荐 → 曝光 → 收数据 → 再训练

def closed_loop(P: dict, rounds: int = 8, k: int = 10, seed: int = 0,
                explore: float = 0.0, warm: dict | None = None,
                d: int = 16, iters: int = 6, watch: int | None = None) -> dict:
    """跑若干轮“推荐 → 曝光 → 收数据 → 再训练”，每轮记覆盖率、基尼系数与被盯那门课的排名。

    `explore` 是每个推荐位里留给随机探索的比例（0 = 纯吃老本）。
    `warm` 是开局的历史日志（`build_log` 的返回）；没有就现造一份。
    **学完数据延迟 DELAY_ROUNDS 轮才看得到**，所以再训练用的一直是点击。
    """
    rng = np.random.default_rng(seed + 60221)
    log = build_log(P, rounds=4, k=k, seed=seed) if warm is None else warm
    R = log["clicks"].copy()
    E = log["exposure"].copy()
    n_exp = max(1, int(round(explore * k)))
    rec = {"coverage": [], "gini": [], "entropy": [], "watch_rank": [],
           "ctr": [], "done_rate": [], "n_dones": []}
    done_queue: list[np.ndarray] = []
    for t in range(rounds):
        U, V = als_fit(R, d=d, iters=iters, seed=seed + t)
        S = als_scores(U, V)
        lists = topk(S, k)
        if explore > 0:
            rnd = rng.integers(0, P["n_items"], (P["n_users"], n_exp))
            lists = lists.copy()
            lists[:, -n_exp:] = rnd
        r = expose(P, lists, rng)
        R += r["clicks"]
        E += r["exposure"]
        done_queue.append(r["dones"])
        if len(done_queue) > DELAY_ROUNDS:
            done_queue.pop(0)           # 更早的学完数据才算“看得到”，本回路没用它再训练
        rec["coverage"].append(coverage(lists, P["n_items"]))
        rec["gini"].append(gini(E.sum(axis=0)))
        rec["entropy"].append(entropy_bits(E.sum(axis=0)))
        rec["ctr"].append(r["ctr"])
        rec["done_rate"].append(r["done_rate"])
        rec["n_dones"].append(r["n_dones"])
        if watch is not None:
            mean_score = S.mean(axis=0)
            rec["watch_rank"].append(int((mean_score > mean_score[watch]).sum()) + 1)
    rec["exposure"] = E
    rec["clicks"] = R
    return rec


# ================================================================ 八、小工具

def se_binom(p: float, n: int) -> float:
    """二项比例的标准误 √(p(1−p)/n)——算例 28.7 用它算“要多少次曝光”。"""
    return math.sqrt(max(p * (1.0 - p), 1e-12) / max(n, 1))


def hash_bucket(n_items: int, n_buckets: int, seed: int = 0) -> np.ndarray:
    """把课程号哈希到桶号（算例 28.5）：同桶共用一行嵌入，就是**哈希冲突**。"""
    g = np.random.default_rng(seed + 3307)
    return g.integers(0, n_buckets, n_items)


def collision_rate(bucket: np.ndarray) -> float:
    """冲突率：有多少比例的课程和别的课挤在同一个桶里。"""
    _, cnt = np.unique(bucket, return_counts=True)
    shared = cnt[cnt > 1].sum()
    return float(shared) / bucket.size


# ================================================================ 九、冷启动与探索（28.7 节）

def cold_start_platform(seed: int, n_new: int = 40):
    """造一个“刚上了一批新课”的平台。

    **显式假设**：这批新课是课程组改版之后做的，平均质量比老课高（质量从 Beta(5,1.6) 抽，
    老课是 Beta(2,2)）。没有这条假设，探索就不该赚钱——平台上值得发现的东西本来就不多。
    """
    P = make_platform(seed)
    g = np.random.default_rng(seed + 311)
    new_items = g.choice(P["n_items"], n_new, replace=False)
    P["quality"] = P["quality"].copy()
    P["quality"][new_items] = g.beta(5.0, 1.6, n_new)
    P["p_done"] = p_done_matrix(P)
    return P, new_items


def warm_counts(P, new_items, k: int = 10, seed: int = 0, warm_rounds: int = 5):
    """开课之前的历史：老课都积累了点击与学完的计数，**新课一条都没有**。"""
    rng = np.random.default_rng(seed + 515)
    n_i = P["n_items"]
    clicks = np.zeros(n_i)
    dones = np.zeros(n_i)
    pb = 1.0 / (1.0 + np.arange(k)) ** 0.55
    for _ in range(warm_rounds):
        S = P["p_click"] + rng.normal(0.0, 0.25, (P["n_users"], n_i))
        lists = np.argsort(-S, axis=1)[:, :k]
        rows = np.repeat(np.arange(P["n_users"])[:, None], k, axis=1)
        cl = rng.random((P["n_users"], k)) < P["p_click"][rows, lists] * pb[None, :]
        dn = cl & (rng.random((P["n_users"], k)) < P["p_done"][rows, lists])
        clicks += np.bincount(lists[cl], minlength=n_i)
        dones += np.bincount(lists[dn], minlength=n_i)
    clicks[new_items] = 0.0          # 新课是刚上线的，历史是空的
    dones[new_items] = 0.0
    return clicks, dones


def run_policy(P, new_items, policy: str, eps: float = 0.0, seed: int = 0,
               k: int = 10, rounds: int = 30, c_ucb: float = 1.0) -> dict:
    """一批新课上线之后跑若干轮，返回总学完数、每轮学完数、新课拿到的曝光。

    平台对每门课只记两件事：被点了多少次、其中学完了多少次（**学完延迟若干轮入账**）。
    排序分 = 点击概率 × 质量估计（算例 28.2 的折中），三种做法只在“质量估计”这一项上不同：
      * ``greedy``：**没有数据的课给 0 分**——这就是真实系统默认的样子，新课永远排不上；
      * ``eps``：榜尾 eps 比例的位置随机抽课，给新课一个被看见的机会；
      * ``ucb``：估计 + c×标准误，**没有数据的那一项标准误最大，自己会被排上去**。
    """
    rng = np.random.default_rng(seed + 7709)
    n_i = P["n_items"]
    clicks, dones = warm_counts(P, new_items, k=k, seed=seed)
    pending: list[tuple[np.ndarray, np.ndarray]] = []
    total = 0
    per_round = []
    new_imps = 0
    pb = 1.0 / (1.0 + np.arange(k)) ** 0.55
    rows = np.repeat(np.arange(P["n_users"])[:, None], k, axis=1)
    is_new = np.zeros(n_i, bool)
    is_new[new_items] = True
    for t in range(rounds):
        seen = clicks > 0
        est = np.where(seen, dones / np.maximum(clicks, 1), 0.0)
        if policy == "ucb":
            width = np.where(seen, np.sqrt(np.maximum(est * (1 - est), 1e-12)
                                           / np.maximum(clicks, 1)), 0.5)
            score = est + c_ucb * width
        else:
            score = est
        S = P["p_click"] * score[None, :]
        lists = np.argsort(-S, axis=1)[:, :k]
        if eps > 0:                      # 每个推荐位各自以 eps 的概率换成随机一门课
            lists = lists.copy()
            hit = rng.random(lists.shape) < eps
            lists[hit] = rng.integers(0, n_i, int(hit.sum()))
        cl = rng.random((P["n_users"], k)) < P["p_click"][rows, lists] * pb[None, :]
        dn = cl & (rng.random((P["n_users"], k)) < P["p_done"][rows, lists])
        new_imps += int(is_new[lists].sum())
        pending.append((np.bincount(lists[cl], minlength=n_i).astype(float),
                        np.bincount(lists[dn], minlength=n_i).astype(float)))
        if len(pending) > DELAY_ROUNDS:              # 几周之后才入账
            c_old, d_old = pending.pop(0)
            clicks += c_old
            dones += d_old
        n = int(dn.sum())
        total += n
        per_round.append(n)
    good_new = new_items[P["quality"][new_items] > np.quantile(P["quality"], 0.8)]
    found = int(((clicks[good_new] > 0)).sum())
    return {"total": total, "per_round": per_round, "new_imps": new_imps,
            "n_good_new": int(good_new.size), "good_new_found": found}
