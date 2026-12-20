# GPU 实验 28.1 的笔记本（百分号格式，构建时转成 .ipynb）
# %% [markdown]
# # GPU 实验 28.1　嵌入表：哈希冲突、频次截断与显存
# 工业推荐系统真正占显存的不是那几层网络，是**嵌入表**：每个物品（每个用户、每个类别特征值）
# 一行向量。表一大，先顶不住的是显存，不是算力。于是人人都在压这张表。本实验要你亲手量三件事：
#
# 1. 三种压法各自的**参数量、冲突率、效果**，画成一条曲线；
# 2. **拐点在哪儿**——哪一档是“省了一大截而效果几乎不掉”的最后一档；
# 3. 把量出来的压缩比套到一张**上百万行的真表**上，看显存真的省下多少。
#
# **先把口径说清楚**：
#
# * 本实验的数据**全是合成的**（不联网、不下载任何推荐数据集）：一个在线课程平台，
#   课程的真实质量与标题吸引力**独立抽样**，用户有自己的主题偏好；历史日志由一版
#   “曝光势能 + 弱个性化 + 随机”的旧策略跑出来——与教材第 28 章的算例同一套假设；
# * 这里的“效果”是**离线指标**（增益@10、命中率@10），在一份按时间划分的测试集上算。
#   **离线提升不等于在线效果**：这份日志本身就是上一版策略挑出来给人看的那一小撮
#   （28.3 节的反馈回路），线上还有位置偏置、新鲜度、运营干预——本实验回答不了线上的问题；
# * 本实验**不印任何平台的内部指标**，也不与任何论文、任何厂家的成绩比较：
#   数据集不同、划分口径不同，两个数就不可比。
# %%
import sys; sys.path.insert(0, "..")
import time

import numpy as np
import wqgpu
env = wqgpu.check(("gpu", "torch"))

import torch
dev = "cuda"
torch.backends.cuda.matmul.allow_tf32 = False      # 这一步要解小方程组，关掉 TF32 免得条件数吃亏
print(torch.cuda.get_device_name(0), torch.__version__)

# %% [markdown]
# ## 1. 合成一个在线课程平台（任务 2）
# 400 个用户、1000 门课、8 个主题。两层行为模型，与教材第 28 章共用：
#
# * **点击概率** = σ(b + 1.60·标题吸引力 + 4.20·(主题匹配度 − 均值))，再乘位置偏置 1/(1+j)^0.55；
# * **学完概率** = σ(b + 3.20·(真实质量 − 0.5) + 1.60·(主题匹配度 − 均值))，**与标题吸引力无关**。
#
# 历史日志用一版旧策略跑 8 轮攒出来：分数 = 0.9·log(曝光势能) + 3.0·主题匹配度 + 噪声。
# **日志不是从“所有用户 × 所有课”里随机抽的**，它是上一版策略挑出来给人看的那一小撮——
# 这是本章最要紧的一条口径，也是本实验所有离线数字的前提。
# %%
N_USERS, N_ITEMS, N_TOPICS, K = 400, 1000, 8, 10
ROUNDS, SEEDS, D = 8, (0, 1), 8
ALPHA, REG, ITERS = 18.0, 0.3, 8
TOL = 0.95                                  # 容差：效果守住满表的 95% 才算“基本不掉”


def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


def make_platform(seed, n_users=N_USERS, n_items=N_ITEMS, n_topics=N_TOPICS):
    g = np.random.default_rng(seed + 20281)
    main = g.integers(0, n_topics, n_items)
    side = (main + g.integers(1, n_topics, n_items)) % n_topics
    item_topic = np.zeros((n_items, n_topics))
    item_topic[np.arange(n_items), main] = 0.78
    item_topic[np.arange(n_items), side] = 0.22
    quality = g.beta(2.0, 2.0, n_items)          # 真实质量
    appeal = g.beta(2.0, 2.0, n_items)           # 标题吸引力，与质量独立
    pref = g.dirichlet(np.full(n_topics, 0.45), n_users)
    prior = g.lognormal(0.0, 0.90, n_items)
    prior /= prior.sum()
    m = pref @ item_topic.T
    m = m / max(float(m.max()), 1e-12)
    p_click = sigmoid(-1.60 + 1.60 * appeal[None, :] + 4.20 * (m - m.mean()))
    p_done = sigmoid(-0.55 + 3.20 * (quality[None, :] - 0.5) + 1.60 * (m - m.mean()))
    return {"n_users": n_users, "n_items": n_items, "match": m, "prior": prior,
            "p_click": p_click, "p_done": p_done, "quality": quality}


def build_log(P, rounds=ROUNDS, k=K, seed=0):
    """旧策略跑 rounds 轮，逐轮记下点击。按时间划分时要用到轮次。"""
    rng = np.random.default_rng(seed + 40817)
    base = 0.9 * np.log(P["prior"] + 1e-12)
    pb = 1.0 / (1.0 + np.arange(k)) ** 0.55
    per_round = []
    for _ in range(rounds):
        s = base[None, :] + 3.0 * P["match"] + rng.normal(0.0, 1.1, (P["n_users"], P["n_items"]))
        lists = np.argsort(-s, axis=1)[:, :k]
        rows = np.repeat(np.arange(P["n_users"])[:, None], k, axis=1)
        clicked = rng.random((P["n_users"], k)) < P["p_click"][rows, lists] * pb[None, :]
        rng.random((P["n_users"], k))                 # 学完也采一次，但它要几周后才看得到
        C = np.zeros((P["n_users"], P["n_items"]))
        np.add.at(C, (rows, lists), clicked.astype(float))
        per_round.append(C)
    return per_round


def split_time(per_round, n_test=2):
    """**按时间划分**：最后两轮当测试，之前的当训练。预测的是“以后”，不是“别处”。"""
    tr = sum(per_round[:-n_test])
    te = sum(per_round[-n_test:])
    te_sets = [set(np.flatnonzero((te[u] > 0) & (tr[u] == 0)).tolist()) for u in range(te.shape[0])]
    return tr, te_sets


DATA = []
for sd in SEEDS:
    P = make_platform(sd)
    DATA.append(split_time(build_log(P, seed=sd), 2))
n_train = int(sum((tr > 0).sum() for tr, _ in DATA) / len(DATA))
n_test = int(sum(sum(len(s) for s in te) for _, te in DATA) / len(DATA))
print(f"{len(SEEDS)} 个实例，每个 {N_USERS} 个用户 × {N_ITEMS} 门课；"
      f"训练集平均 {n_train} 条交互，测试集平均 {n_test} 条")
print(f"一行不省的嵌入表：({N_USERS} + {N_ITEMS}) × {D} = {(N_USERS + N_ITEMS) * D} 个参数")

# %% [markdown]
# ## 2. 在显卡上训嵌入表（任务 3）
# 训练用交替最小二乘（隐式反馈的那一种）：目标 min Σ c·(p − uᵀv)² + λ(‖U‖²+‖V‖²)，
# 其中 p = 1{有交互}、c = 1 + α·次数。两组参数轮流解闭式解，每轮要解
# (用户数 + 嵌入行数) 个 d×d 的小方程组——**正好是显卡最擅长的那种活**：
# 几千个独立的小矩阵一起解（`torch.linalg.solve` 支持成批）。
#
# `group`（课程号 → 嵌入行号）就是三种压法的全部区别：**同一行就是共用一行，也就是哈希冲突**。
# %%
def als_gpu(R, grp, d=D, reg=REG, alpha=ALPHA, iters=ITERS, seed=0):
    """成批解方程的交替最小二乘，全程在显卡上。返回用户矩阵与嵌入表。"""
    n_u, n_i = R.shape
    n_g = int(grp.max()) + 1
    g = np.random.default_rng(seed + 991)
    U = torch.tensor(0.08 * g.standard_normal((n_u, d)), dtype=torch.float32, device=dev)
    V = torch.tensor(0.08 * g.standard_normal((n_g, d)), dtype=torch.float32, device=dev)
    Rg = np.zeros((n_u, n_g), dtype=np.float32)
    np.add.at(Rg.T, grp, R.T.astype(np.float32))
    Rt = torch.tensor(Rg, device=dev)
    Pm = (Rt > 0).to(torch.float32)
    Cm = 1.0 + alpha * Rt
    I = torch.eye(d, device=dev) * reg
    for _ in range(iters):
        A = torch.einsum("ug,ga,gb->uab", Cm, V, V) + I
        b = (Pm * Cm) @ V
        U = torch.linalg.solve(A, b.unsqueeze(2)).squeeze(2)
        A = torch.einsum("gu,ua,ub->gab", Cm.T, U, U) + I
        b = (Pm * Cm).T @ U
        V = torch.linalg.solve(A, b.unsqueeze(2)).squeeze(2)
    return U, V


def ndcg_at_k(lists, truth, k=K):
    """归一化折损累计增益@k：命中越靠前越值钱，1/log2(位次+1)，理想排序归一。"""
    disc = 1.0 / np.log2(np.arange(k) + 2.0)
    tot, n = 0.0, 0
    for u, s in enumerate(truth):
        if not s:
            continue
        n += 1
        gain = np.array([1.0 if int(i) in s else 0.0 for i in lists[u, :k]])
        tot += float((gain * disc).sum()) / disc[:min(len(s), k)].sum()
    return tot / max(n, 1)


def hit_at_k(lists, truth, k=K):
    hits, n = 0, 0
    for u, s in enumerate(truth):
        if not s:
            continue
        n += 1
        if any(int(i) in s for i in lists[u, :k]):
            hits += 1
    return hits / max(n, 1)


def collision_rate(grp):
    """冲突率：有多少比例的课和别的课挤在同一行嵌入上。"""
    _, cnt = np.unique(grp, return_counts=True)
    return float(cnt[cnt > 1].sum()) / grp.size


def run(group_fn):
    """按给定的“课程 → 嵌入行号”映射训一遍，返回增益、命中率、嵌入行数、冲突率。"""
    nd, hr, rows, coll = [], [], [], []
    for sd, (tr, te) in zip(SEEDS, DATA):
        grp = np.asarray(group_fn(tr), dtype=np.int64)
        U, V = als_gpu(tr, grp)
        S = (U @ V.T).cpu().numpy()[:, grp]
        S[tr > 0] = -np.inf                               # 学过的课不再推
        lists = np.argsort(-S, axis=1)[:, :K]
        nd.append(ndcg_at_k(lists, te))
        hr.append(hit_at_k(lists, te))
        rows.append(int(grp.max()) + 1)
        coll.append(collision_rate(grp))
    r = {"nd": float(np.mean(nd)), "hr": float(np.mean(hr)),
         "rows": float(np.mean(rows)), "coll": float(np.mean(coll))}
    r["params"] = (N_USERS + r["rows"]) * D
    r["frac"] = r["params"] / ((N_USERS + N_ITEMS) * D)
    return r


t0 = time.perf_counter()
full = run(lambda tr: np.arange(N_ITEMS))
torch.cuda.synchronize()
train_s = float(time.perf_counter() - t0)
params_full = float((N_USERS + N_ITEMS) * D)
ndcg_full, hr_full = full["nd"], full["hr"]


def popularity(tr):
    return np.repeat(tr.sum(axis=0)[None, :], tr.shape[0], axis=0)


pop = []
for tr, te in DATA:
    S = popularity(tr).astype(float)
    S[tr > 0] = -np.inf
    pop.append(ndcg_at_k(np.argsort(-S, axis=1)[:, :K], te))
pop_ndcg = float(np.mean(pop))
print(f"满表（一行不省）：参数量 {params_full:.0f}，增益@10 = {ndcg_full:.4f}，"
      f"命中率@10 = {hr_full:.4f}，训练用时 {train_s:.2f} 秒")
print(f"**先打赢笨基线**：推最热门的那一种，增益@10 = {pop_ndcg:.4f}")
if ndcg_full <= pop_ndcg:
    print("**模型没打赢流行度基线** —— 先查迭代轮数与 α，不要急着往下压参数")

# %% [markdown]
# ## 3. 压法一：均匀哈希分桶（任务 4）
# 最省事的一种：课程号哈希到 B 个桶，同桶共用一行。**它对所有课一视同仁。**
# 先猜一猜：你觉得曲线会是“先平后崖”，还是一开始就掉？
# %%
HEAD = f"{'设置':>10}{'冲突率':>10}{'嵌入行数':>10}{'参数量':>10}{'占满表':>10}{'增益@10':>10}{'相对满表':>10}"


def report(tag, label, r):
    r["rel"] = r["nd"] / ndcg_full
    print(f"{label:>10}{r['coll']:10.3f}{r['rows']:10.0f}{r['params']:10.0f}"
          f"{r['frac']:10.3f}{r['nd']:10.4f}{r['rel']:10.3f}")
    r["tag"] = tag
    return r


def hash_bucket(n_items, n_buckets, seed=0):
    return np.random.default_rng(seed + 3307).integers(0, n_buckets, n_items)


print("【一】均匀哈希分桶\n" + HEAD)
c1 = [report(b, f"B={b}", run(lambda tr, _b=b: hash_bucket(N_ITEMS, _b))) for b in (1000, 600, 400, 200, 100)]
hash_rel = float(max(c["rel"] for c in c1))
hash_first = next(c for c in c1 if c["tag"] == N_ITEMS)
hash_coll, hash_frac = float(hash_first["coll"]), float(hash_first["frac"])
hash_knee = float(min([c["frac"] for c in c1 if c["rel"] >= TOL], default=0.0))
print(f"\n桶数与课程数一样多（B={N_ITEMS}、**一分钱参数都没省**）时冲突率就已经是 {hash_coll:.2f}："
      f"生日问题——N 个球扔进 N 个桶，约 1−1/e 的球会和别人同桶。")
print(f"均匀哈希这一档最好也只有满表的 {hash_rel:.3f}，"
      f"{'有拐点' if hash_knee > 0 else '**一档都守不住容差，根本没有拐点**'}。")

# %% [markdown]
# ## 4. 压法二：频次截断（任务 5）
# 训练集里交互少于 τ 次的课，全部并到一行“生僻”向量。**它顺着频次分布省。**
# %%
def cutoff_group(tr, tau):
    keep = tr.sum(axis=0) >= tau
    grp = np.empty(tr.shape[1], dtype=np.int64)
    grp[keep] = np.arange(int(keep.sum()))
    grp[~keep] = int(keep.sum())
    return grp


print("【二】频次截断\n" + HEAD)
c2 = [report(t, f"τ={t}", run(lambda tr, _t=t: cutoff_group(tr, _t))) for t in (0, 1, 2, 5, 10, 20, 40)]
ok2 = [c for c in c2 if c["rel"] >= TOL]
knee2 = min(ok2, key=lambda c: c["frac"])
cut_tau, cut_frac, cut_coll, cut_rel = int(knee2["tag"]), float(knee2["frac"]), float(knee2["coll"]), float(knee2["rel"])
below2 = [c for c in c2 if c["frac"] < cut_frac]
cut_after_rel = float(max(below2, key=lambda c: c["frac"])["rel"]) if below2 else 0.0
print(f"\n**频次截断的拐点在 τ = {cut_tau}**：参数量占满表 {cut_frac:.3f}（省 {(1 - cut_frac) * 100:.0f}%），"
      f"冲突率 {cut_coll:.3f}，效果还有 {cut_rel:.3f}；再紧一档就掉到 {cut_after_rel:.3f}")

# %% [markdown]
# ## 5. 压法三：频次感知哈希（任务 6）
# 工业界实际在用的那一种：**最热的 H 门课各占一行**，剩下的长尾哈希进 H/4 个共享桶。
# 它既顺着频次分布省，又不像截断那样把整条长尾压成一个点。
# %%
def head_hash_group(tr, head):
    n_i = tr.shape[1]
    order = np.argsort(-tr.sum(axis=0))
    nb = max(1, head // 4)
    g = np.random.default_rng(28507)
    grp = np.empty(n_i, dtype=np.int64)
    grp[order[:head]] = np.arange(min(head, n_i))
    if head < n_i:
        grp[order[head:]] = head + g.integers(0, nb, n_i - head)
    return grp


print("【三】频次感知哈希（热门各占一行 + 长尾共享桶）\n" + HEAD)
c3 = [report(h, f"H={h}", run(lambda tr, _h=h: head_hash_group(tr, _h))) for h in (1000, 600, 400, 300, 200, 100, 50)]
ok3 = [c for c in c3 if c["rel"] >= TOL]
knee3 = min(ok3, key=lambda c: c["frac"])
hh_head, hh_frac, hh_coll, hh_rel = int(knee3["tag"]), float(knee3["frac"]), float(knee3["coll"]), float(knee3["rel"])
hh_rows = float(knee3["rows"])
hh_saving_pct = (1.0 - hh_frac) * 100.0
below3 = [c for c in c3 if c["frac"] < hh_frac]
hh_after_rel = float(max(below3, key=lambda c: c["frac"])["rel"]) if below3 else 0.0
print(f"\n**拐点在 H = {hh_head}**：参数量占满表 {hh_frac:.3f}（**省 {hh_saving_pct:.0f}%**），"
      f"冲突率已经 {hh_coll:.2f}，效果还有 {hh_rel:.3f}；"
      f"再往下一档就掉到 {hh_after_rel:.3f}——这条曲线才是“**一段平台 + 一个悬崖**”")
print(f"\n同样守住 {TOL:.0%}：均匀哈希能压到 "
      f"{('%.3f' % hash_knee) if hash_knee > 0 else '一档都压不了'}；"
      f"频次截断 {cut_frac:.3f}；频次感知哈希 {hh_frac:.3f}。"
      f"**省参数要顺着频次分布省**：长尾本来就没几条交互，合并它们几乎不损失什么；"
      f"把热门课撞在一起，损失的是模型的全部本钱。")

# %% [markdown]
# ## 6. 把压缩比套到一张真表上，量显存（任务 7）
# 上面那张表只有一千行，显存上看不出什么。真实嵌入表是上百万甚至上亿行，而且**训练时
# 还要带优化器状态**：Adam 的一阶、二阶动量各一份，于是显存是参数本身的三倍。
# 这一格按 1 000 000 行 × 64 维开一张真表，量满表与压到拐点各占多少显存。
# %%
BIG_ROWS, BIG_D = 1_000_000, 64


def table_mb(rows, d, with_adam=True):
    torch.cuda.empty_cache()
    torch.cuda.reset_peak_memory_stats()
    before = torch.cuda.memory_allocated()
    w = torch.zeros((rows, d), device=dev, dtype=torch.float32)
    states = [torch.zeros_like(w), torch.zeros_like(w)] if with_adam else []
    torch.cuda.synchronize()
    used = (torch.cuda.memory_allocated() - before) / 2 ** 20
    del w, states
    torch.cuda.empty_cache()
    return float(used)


row_frac = hh_rows / N_ITEMS                       # 拐点处嵌入行数占原来的比例
big_rows_hh = max(1, int(round(BIG_ROWS * row_frac)))
mem_full_mb = table_mb(BIG_ROWS, BIG_D)
mem_hh_mb = table_mb(big_rows_hh, BIG_D)
mem_saving_pct = (1.0 - mem_hh_mb / mem_full_mb) * 100.0
print(f"{BIG_ROWS:,} 行 × {BIG_D} 维，含 Adam 的两份动量：{mem_full_mb:.0f} MB")
print(f"按拐点的行数比例 {row_frac:.3f} 压到 {big_rows_hh:,} 行：{mem_hh_mb:.0f} MB"
      f"（省 {mem_saving_pct:.0f}%）")
print("注意这一格量的**只有嵌入表与它的优化器状态**：没算激活、没算梯度通信、"
      "没算多卡切分的副本。真实训练的显存账比这一格大，结构也更复杂。")

# %% [markdown]
# ## 7. 这个实验回答不了什么
# * **“效果”是离线指标。** 增益@10 与命中率@10 都在一份按时间划分的测试集上算，
#   而这份日志本身就是上一版策略挑出来给人看的那一小撮——**离线提升不等于在线效果**，
#   想知道线上怎么样只能做线上实验（28.3 节的反馈回路、本章口径 a）。
# * **只有一个类别特征、一千门课。** 真实嵌入表是上亿行、几十个类别特征，
#   那时冲突率、长尾分布与显存的关系都要重算；跨特征的哈希共享还会带来新的冲突。
# * **压缩比是在小目录上量的。** 第 6 格把它直接套到百万行的表上，是一个**乐观的外推**：
#   目录一大，长尾更长、头部更尖，拐点通常会往更省的方向移，但要实测才算数。
# * **不与任何论文、任何厂家的成绩比较**：数据集不同、划分口径不同，两个数就不可比。
# %% [markdown]
# ## 回传结果
# %%
wqgpu.submit(n_items=N_ITEMS, n_train=n_train, params_full=params_full,
             ndcg_full=ndcg_full, hr_full=hr_full, pop_ndcg=pop_ndcg, train_s=train_s,
             hash_frac=hash_frac, hash_coll=hash_coll, hash_rel=hash_rel, hash_knee=hash_knee,
             cut_tau=cut_tau, cut_frac=cut_frac, cut_coll=cut_coll, cut_rel=cut_rel,
             cut_after_rel=cut_after_rel,
             hh_head=hh_head, hh_frac=hh_frac, hh_coll=hh_coll, hh_rel=hh_rel,
             hh_after_rel=hh_after_rel, hh_saving_pct=hh_saving_pct,
             mem_full_mb=mem_full_mb, mem_hh_mb=mem_hh_mb, mem_saving_pct=mem_saving_pct)
