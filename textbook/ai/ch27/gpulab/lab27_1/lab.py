# GPU 实验 27.1 的笔记本（百分号格式，构建时转成 .ipynb）
# %% [markdown]
# # GPU 实验 27.1　不平衡、固定预算、按时间划分——三件事一起验收
# 训练只是这个实验的一小半。另一大半是按三件事验收，而且**三件事都不许用准确率回答**：
#
# 1. **不报准确率，报两条曲线的面积**：PR 曲线下面积与 ROC 曲线下面积，并解释这两个数
#    为什么给出完全不同的印象；
# 2. **在固定复核预算下报召回率**：每天只看得过来 N 单，扫几档预算，看三个模型的排名变不变；
# 3. **按时间划分与随机划分各报一次**，两行分开写——**不许平均**。
#
# **先把口径说清楚**：
#
# * 本实验的数据**全是合成的**（不联网、不下载任何数据集）：交易时刻、金额、时段、设备与地址、
#   欺诈团伙，全部由一套**显式假设**生成，与教材第 27 章的算例同一套；
# * 欺诈只有**三个弱信号**（金额的尾巴更厚、更容易落在凌晨、成团共用几台设备与几个地址），
#   没有一个单独够用——真实欺诈的信号强度、漂移与标签时滞都不是这个样子；
# * **本实验不印任何收益率、不报任何金额损失，也不构成任何投资或风控建议**；
# * 图特征**只数过去 72 小时的边**（上线时算得出来）。
# %%
import sys; sys.path.insert(0, "..")
import time

import numpy as np

import wqgpu
env = wqgpu.check(("gpu", "torch"))

import torch
dev = "cuda"
print(torch.cuda.get_device_name(0), torch.__version__)

# %% [markdown]
# ## 1. 合成一份交易流水（任务 2）
# 九十天、二十万笔，欺诈占千分之四上下。欺诈**成团出现**：一个团伙在一个时间窗里反复用同几台
# 设备、同几个地址——这是后面图特征唯一能抓到的东西，也是**随机划分会泄漏**的根源。
#
# **显式假设**：正常金额的对数均值 3.40、标准差 0.85；欺诈 4.60 / 1.40（均值只高一点，**尾巴厚得多**）；
# 正常交易 10% 落在 0—6 点，欺诈 78%；一个团伙平均作案 20 笔、手里 4 台设备 4 个地址；
# 另有一小撮“公用终端”（度天生很高的正常设备），用来污染图特征——真系统里它们一定存在。
# %%
import math

TXN = dict(days=90, amt_mu=3.40, amt_sigma=0.85, fraud_amt_mu=4.60, fraud_amt_sigma=1.40,
           night_p_normal=0.10, night_p_fraud=0.78, ring_size=20, ring_span_h=200.0,
           dev_per_txn=2.0, n_ring_dev=4, public_p=0.06, n_public=150, blacklist_every=3)
N, FRAUD_RATE, SEED, WINDOW_H = 200_000, 0.004, 1, 72.0


def txn_stream(n, fraud_rate, seed, txn=TXN):
    g = np.random.default_rng(seed + 2701)
    T = txn["days"] * 24.0
    t = np.sort(g.uniform(0.0, T, n))
    y = np.zeros(n, dtype=bool)
    k = max(6, int(round(n * fraud_rate)))
    n_rings = max(2, int(round(k / txn["ring_size"])))
    per = int(math.ceil(k / n_rings))
    ring = np.full(n, -1, dtype=int)
    for r in range(n_rings):
        t0 = float(g.uniform(0.0, max(T - txn["ring_span_h"], 1.0)))
        lo, hi = int(np.searchsorted(t, t0)), int(np.searchsorted(t, t0 + txn["ring_span_h"]))
        if hi - lo < per:
            lo = max(0, min(lo, n - per * 4))
            hi = lo + per * 4
        pick = g.choice(np.arange(lo, hi), size=min(per, hi - lo), replace=False)
        y[pick] = True
        ring[pick] = r
    n_dev = max(10, int(n / txn["dev_per_txn"]))
    device = g.integers(0, n_dev, n)
    addr = g.integers(0, n_dev, n)
    pub = g.random(n) < txn["public_p"]
    device[pub] = g.integers(0, txn["n_public"], int(pub.sum()))
    pub2 = g.random(n) < txn["public_p"]
    addr[pub2] = g.integers(0, txn["n_public"], int(pub2.sum()))
    nd = txn["n_ring_dev"]
    for r in range(n_rings):
        m = ring == r
        if not m.any():
            continue
        device[m] = g.choice(n_dev + np.arange(nd) + nd * r, size=int(m.sum()))
        addr[m] = g.choice(n_dev + 10_000 + np.arange(nd) + nd * r, size=int(m.sum()))
    log_amt = np.where(y, g.normal(txn["fraud_amt_mu"], txn["fraud_amt_sigma"], n),
                       g.normal(txn["amt_mu"], txn["amt_sigma"], n))
    hour = t % 24.0
    to_night = g.random(n) < np.where(y, txn["night_p_fraud"], txn["night_p_normal"])
    hour = np.where(to_night, g.uniform(0.0, 6.0, n), hour)
    bl = set()
    for r in range(0, n_rings, txn["blacklist_every"]):
        bl.update(int(x) for x in (n_dev + np.arange(nd) + nd * r))
    blacklisted = np.array([int(x) in bl for x in device])
    return {"t": t, "y": y, "log_amount": log_amt, "amount": np.exp(log_amt), "hour": hour,
            "device": device, "addr": addr, "blacklisted": blacklisted, "n": n, "n_fraud": int(y.sum())}


def degree_past(ids, t, window_h=WINDOW_H):
    """**只数过去的边**：这笔交易发生时，同一台设备／同一个地址在过去 window_h 小时里出现过几次。"""
    import bisect
    seen, out = {}, np.zeros(len(ids))
    for i in range(len(ids)):
        lst = seen.setdefault(int(ids[i]), [])
        out[i] = len(lst) - bisect.bisect_left(lst, t[i] - window_h)
        lst.append(float(t[i]))
    return out


d = txn_stream(N, FRAUD_RATE, SEED)
y = d["y"]
deg_dev, deg_addr = degree_past(d["device"], d["t"]), degree_past(d["addr"], d["t"])
h = d["hour"]
X = np.column_stack([d["log_amount"], np.sin(2 * np.pi * h / 24), np.cos(2 * np.pi * h / 24),
                     (h < 6).astype(float), np.log1p(deg_dev), np.log1p(deg_addr)]).astype(np.float32)
fraud_rate_pct = 100.0 * d["n_fraud"] / N
print(f"{N:,} 笔合成交易，欺诈 {d['n_fraud']} 笔，占 {fraud_rate_pct:.3f}%"
      f"（约每 {N / max(d['n_fraud'], 1):.0f} 笔 1 笔）")

# %% [markdown]
# ## 2. 两种划分：按时间切，和随机切（任务 3）
# **按时间切**（前 70% 训练、后 30% 测试）是本章认的口径：上线时你只有过去。
# **随机切**是报告上最常见的做法，而它会把同一个团伙的交易分到两边——模型在测试集上
# 其实已经见过这个团伙了。两套划分各训一次，最后**分两行报**。
# %%
cut = int(N * 0.70)
tr_time = np.zeros(N, bool); tr_time[:cut] = True
rs = np.random.default_rng(7).permutation(N)
tr_rand = np.zeros(N, bool); tr_rand[rs[:cut]] = True
n_train = int(tr_time.sum())
n_fraud_test = int(y[~tr_time].sum())
days_test = float((d["t"][-1] - d["t"][cut]) / 24.0)
print(f"按时间切：训练 {n_train:,} 笔（含欺诈 {int(y[tr_time].sum())} 笔），"
      f"测试 {N - n_train:,} 笔（含欺诈 {n_fraud_test} 笔），测试期 {days_test:.1f} 天")
print(f"随机切：  训练 {int(tr_rand.sum()):,} 笔（含欺诈 {int(y[tr_rand].sum())} 笔），"
      f"测试 {int((~tr_rand).sum()):,} 笔（含欺诈 {int(y[~tr_rand].sum())} 笔）")

# %% [markdown]
# ## 3. 先把准确率这把尺子弄坏（任务 4）
# “全判正常”这个模型一行代码都不用写，它的准确率就是 1 − 欺诈占比。
# 记下这个数，**然后这辈子都别再用它给不平衡问题打分**（本章口径 a）。
# %%
acc_all_normal = float(100.0 * (1 - y[~tr_time].mean()))
print(f"“全判正常”：准确率 {acc_all_normal:.3f}%，召回率 0.0%，漏掉全部 {n_fraud_test} 笔欺诈")
print("**准确率 99% 以上，可它什么都没做。** 后面所有的验收都不报准确率。")

# %% [markdown]
# ## 4. 训一个小网络（按时间划分，任务 5）
# 六列特征进去，一个分数出来。网络很小（两层 64），因为本实验要量的不是模型大小，
# 是**三种验收口径差多少**。两类样本极不平衡，所以损失里给正样本加权（否则模型会把
# 全部概率压到 0 附近，排序还行，阈值完全没法用）。
# %%
def train(mask, epochs=400, seed=0):
    torch.manual_seed(seed)
    xt = torch.tensor(X[mask], device=dev)
    yt = torch.tensor(y[mask].astype(np.float32), device=dev)
    mu, sd = xt.mean(0, keepdim=True), xt.std(0, keepdim=True) + 1e-6
    net = torch.nn.Sequential(torch.nn.Linear(X.shape[1], 64), torch.nn.ReLU(),
                              torch.nn.Linear(64, 64), torch.nn.ReLU(),
                              torch.nn.Linear(64, 1)).to(dev)
    opt = torch.optim.Adam(net.parameters(), lr=3e-3)
    pos_w = torch.tensor([float((~yt.bool()).sum()) / max(float(yt.sum()), 1.0)], device=dev)
    lossf = torch.nn.BCEWithLogitsLoss(pos_weight=pos_w)
    t0 = time.perf_counter()
    for _ in range(epochs):
        opt.zero_grad()
        loss = lossf(net((xt - mu) / sd).squeeze(1), yt)
        loss.backward()
        opt.step()
    torch.cuda.synchronize()
    el = time.perf_counter() - t0

    def score(mask2):
        with torch.no_grad():
            z = torch.tensor(X[mask2], device=dev)
            return net((z - mu) / sd).squeeze(1).cpu().numpy()
    return score, float(el)


score_time, train_s = train(tr_time)
s_net = score_time(~tr_time)
print(f"训练用时 {train_s:.1f} 秒（只能在同一张卡上比）")

# %% [markdown]
# ## 5. 验收①：两条曲线的面积，不报准确率（任务 6）
# ROC 曲线的横轴分母是**正常交易**（几十万笔），PR 曲线的横轴分母是**欺诈**（几百笔）。
# 正常交易一多，假阳率就被稀释得看不见了——所以同一个模型，两个数会给出完全不同的印象。
# **两个都要报**，而且要写明测试集的欺诈占比（PR 的“瞎猜”基线就是它）。
# %%
def roc_auc(yy, s):
    yy = np.asarray(yy, bool)
    order = np.argsort(s, kind="mergesort")
    ranks = np.empty(len(s))
    ss = np.asarray(s)[order]
    i = 0
    while i < len(s):
        j = i
        while j + 1 < len(s) and ss[j + 1] == ss[i]:
            j += 1
        ranks[order[i:j + 1]] = 0.5 * (i + j) + 1.0
        i = j + 1
    np_, nn = float(yy.sum()), float((~yy).sum())
    return float((ranks[yy].sum() - np_ * (np_ + 1) / 2) / (np_ * nn))


def pr_auc(yy, s):
    """阶梯和（average precision）——不用梯形，梯形会高估。"""
    yy = np.asarray(yy, bool)
    order = np.argsort(-np.asarray(s))
    hit = yy[order].astype(float)
    tp = np.cumsum(hit)
    prec = tp / np.arange(1, len(yy) + 1)
    return float((prec * hit).sum() / max(yy.sum(), 1))


y_te = y[~tr_time]
roc_auc_time, pr_auc_time = roc_auc(y_te, s_net), pr_auc(y_te, s_net)
pr_base = float(y_te.mean())
auc_ratio = roc_auc_time / max(pr_auc_time, 1e-9)
print(f"ROC 曲线下面积 {roc_auc_time:.3f}（瞎猜 0.500）——看着很体面")
print(f"PR  曲线下面积 {pr_auc_time:.3f}（瞎猜 {pr_base:.5f}）——贴着地板")
print(f"**两个数差 {auc_ratio:.1f} 倍。** 报告里只写前一个，等于报喜不报忧。")

# %% [markdown]
# ## 6. 验收②：固定复核预算下的召回率（任务 7）
# 人工复核队伍是有限的：一天看得过来 N 单就是 N 单。把三个打分器放在同一条预算轴上：
#
# * **甲 · 名单规则**：历史案件确认过的设备名单，名单内按金额从大到小看（极准，但有天花板）；
# * **乙 · 只看金额**：一列特征，最笨的基线；
# * **丙 · 小网络**：刚训的那个。
#
# **看排名变不变**——如果在不同预算下排名会换，那么“哪个模型好”这句话在给定预算之前没有答案。
# %%
def recall_at(yy, s, budget):
    idx = np.argsort(-np.asarray(s))[:int(budget)]
    hits = int(np.asarray(yy)[idx].sum())
    return hits / max(int(np.sum(yy)), 1), hits / max(int(budget), 1)


rank_amt = np.argsort(np.argsort(d["amount"][~tr_time])) / len(y_te)
S = {"甲 · 名单规则": d["blacklisted"][~tr_time].astype(float) + 0.4 * rank_amt,
     "乙 · 只看金额": d["log_amount"][~tr_time],
     "丙 · 小网络": s_net}
DAILY = [2, 5, 10, 20, 50, 100, 200]
orders, rec = [], {}
print(f"每天复核单数 " + "".join(f"{k:>24}" for k in S))
for b in DAILY:
    tot = max(1, int(round(b * days_test)))
    row, vals = "", {}
    for k, s in S.items():
        r, hit = recall_at(y_te, s, tot)
        vals[k] = r
        rec[(k, b)] = (r, hit)
        row += f"{r * 100:16.1f}%{hit * 100:7.1f}%"
    orders.append(tuple(sorted(S, key=lambda k: -vals[k])))
    print(f"{b:>6}（共 {tot:5d} 单）{row}")
n_rank_orders = len(set(orders))
rec_b10 = rec[("丙 · 小网络", 10)][0] * 100
rec_b50 = rec[("丙 · 小网络", 50)][0] * 100
rec_b200 = rec[("丙 · 小网络", 200)][0] * 100
best_small, best_large = orders[0][0], orders[-1][0]
print(f"\n**排名在预算轴上出现了 {n_rank_orders} 种**：每天 2 单时第一是{best_small}，"
      f"每天 200 单时第一是{best_large}。")
print("这就是本章口径 b：报指标必须连“在哪个预算下”一起报。")

# %% [markdown]
# ## 7. 验收③：按时间划分与随机划分，各报一行（任务 8）
# 同一个网络结构、同一套超参，只换划分口径再训一次。欺诈是成团出现的，随机划分把同一个
# 团伙的交易分到了训练集与测试集两边；同时它还把两边的欺诈占比和时间分布都打乱了。
#
# **这两行不能平均，也不能只报好看的那一个。** 第一行回答“上线以后还准不准”，
# 第二行回答“在一份被打乱过的数据上拟合得好不好”，而后者不是任何人要的问题。
#
# **注意方向没有保证**：随机划分既可能更好看（团伙两边都有），也可能更难看（测试期的欺诈
# 占比与时间分布都变了）。本实验要你记住的不是哪一行更高，而是**它们回答的是两个问题**，
# 所以必须分两行写、各自注明口径。谁把两行平均成一个数，谁就把这两个问题都答没了。
# %%
score_rand, train_s_rand = train(tr_rand, seed=1)
s_rand = score_rand(~tr_rand)
y_rand = y[~tr_rand]
roc_auc_rand, pr_auc_rand = roc_auc(y_rand, s_rand), pr_auc(y_rand, s_rand)
pr_ratio_rs = pr_auc_rand / max(pr_auc_time, 1e-9)
print(f"按时间划分（上线以后还准不准）：ROC {roc_auc_time:.3f}　PR {pr_auc_time:.3f}"
      f"　测试集欺诈占比 {100 * y_te.mean():.3f}%")
print(f"随机划分（打乱过的数据上拟合得好不好）：ROC {roc_auc_rand:.3f}　PR {pr_auc_rand:.3f}"
      f"　测试集欺诈占比 {100 * y_rand.mean():.3f}%")
print(f"两者的 PR 面积之比 {pr_ratio_rs:.2f}——**这个比值本身不是结论**，"
      f"换一个团伙跨度或欺诈占比，它可能大于 1 也可能小于 1。")
print("要上报表的是上面两行，分开写、各自注明划分口径与测试集欺诈占比"
      "——这是本批共用口径的第 1 条。把它们平均成一个数，两个问题就都答没了。")

# %% [markdown]
# ## 回传结果
# 回传的是上面这些**比值与百分比**：本实验不回传任何金额、任何收益率。
# %%
wqgpu.submit(n_train=n_train, n_fraud_test=n_fraud_test, fraud_rate_pct=fraud_rate_pct,
             acc_all_normal=acc_all_normal, roc_auc_time=roc_auc_time, pr_auc_time=pr_auc_time,
             auc_ratio=auc_ratio, rec_b10=rec_b10, rec_b50=rec_b50, rec_b200=rec_b200,
             n_rank_orders=n_rank_orders, roc_auc_rand=roc_auc_rand, pr_auc_rand=pr_auc_rand,
             pr_ratio_rs=pr_ratio_rs, train_s=train_s)
