# GPU 实验 29.1 的笔记本（百分号格式，构建时转成 .ipynb）
# %% [markdown]
# # GPU 实验 29.1　深度知识追踪：按学生划分，以及打乱顺序的稳健性
# 训一个门控循环网络当“知识追踪器”不难。本实验要你把它放大到值得上显卡的规模
# （学生上万、序列两百题、知识点二十个），然后做三件**比训练更要紧**的验收：
#
# 1. **三种划分口径并排**：按题随机、按学生、按时间。同一个模型，换一个口径成绩是什么样；
#    按题随机到底**虚高**了多少——**如果量不出虚高，照实报“没量到”**；
# 2. **打乱每个学生序列内部的题目顺序**，看 AUC 掉多少：掉得多，说明模型真的在建模
#    “学习是一个随时间变好的过程”；掉得少，说明它只是在猜这个学生和这个知识点的平均水平；
# 3. **带门与不带门**的对照：结构选错会怎样；**规模上去之后两者的差距是变大还是变小**。
#
# 最后再记一笔**算力账**：序列长度翻倍，显存和用时各涨几倍。
#
# **先把口径说清楚**：
#
# * 本实验的数据**全是合成的**（不联网、不下载任何教育数据集）：生成规则与教材 29.2 节
#   的 `make_class(world="rich")` 逐条相同——有遗忘、题目有难易、学生有个体能力、知识点有先修——
#   只是把学生数、序列长度、知识点个数放大了，并且改成在显卡上成批生成；
# * 这里报的是**对下一题做对与否的预测 AUC**。AUC 高不等于“学生真的掌握了”：
#   掌握状态看不见，这个数只回答“预测下一题对错准不准”；
# * 参照物有两类：**不学习的基线**（只看知识点平均、只看学生此前平均），以及
#   **带真参数的贝叶斯知识追踪**（上帝视角，现实里拿不到，只做参照）；
# * **不与任何公开数据集上的论文成绩比较**：数据不同、划分口径不同，两个数就不可比（第九次露面）。
# %%
import sys; sys.path.insert(0, "..")
import time

import numpy as np
import wqgpu
env = wqgpu.check(("gpu", "torch"))

import torch
import torch.nn as nn
import torch.nn.functional as F
dev = "cuda"
print(torch.cuda.get_device_name(0), torch.__version__)

# %% [markdown]
# ## 1. 在显卡上成批合成一个班（任务 2）
# 每个学生对每个知识点有一个“会 / 不会”的隐状态；每做一题：
#
# * 会的时候以 1−slip 做对，不会的时候以 guess 蒙对，再叠加**学生个体能力**与**这道题自己的难易**（logit 尺度）；
# * 不会的时候有 learn 的概率学会，**先修知识点已会时这个概率乘 2.2**；
# * **会了也可能忘**：每做一题有 3.5% 的概率退回“不会”（贝叶斯知识追踪假设它为 0）。
#
# 八个基础知识点的四个参数与教材 29.2 节完全相同；扩到二十个时，把这八行**循环使用、各自乘一个
# 0.85—1.15 的固定抖动**，先修关系在每一组八个里照旧。**生成顺序与教材的逐学生循环不同，
# 随机数流也不同，所以不能逐位对上教材的数，只能比“形状”。**
# %%
S_BIG, N_BIG, T_BIG = 20, 20000, 200          # 放大后的规模：知识点、学生、每人题数
S_SMALL, N_SMALL, T_SMALL = 8, 1500, 60       # 教材算例 29.1.1 的规模，做“规模上去之后”的对照
TEST_FRAC = 0.25
HIDDEN, EMB, LR, BATCH = 64, 32, 3e-3, 128
EPOCHS_BIG, EPOCHS_SMALL = 20, 60
SEEDS = (0, 1, 2)

BASE = np.array([
    #  init  learn  guess  slip
    [0.20, 0.120, 0.250, 0.080], [0.35, 0.180, 0.200, 0.060], [0.10, 0.070, 0.250, 0.100],
    [0.25, 0.140, 0.150, 0.090], [0.15, 0.090, 0.330, 0.070], [0.30, 0.160, 0.180, 0.050],
    [0.08, 0.055, 0.200, 0.120], [0.40, 0.200, 0.220, 0.070]])
PREREQ8 = [-1, 0, 1, -1, 0, 1, 2, -1]
RICH = {"forget": 0.035, "item_sd": 0.55, "ability_sd": 0.65, "prereq_boost": 2.2}


def skill_table(n_skills):
    """n_skills 个知识点的 (init, learn, guess, slip) 与先修关系（-1 = 没有先修）。"""
    g = np.random.default_rng(29101)
    P = np.zeros((n_skills, 4))
    pre = np.full(n_skills, -1)
    for s in range(n_skills):
        P[s] = BASE[s] if s < 8 else BASE[s % 8] * g.uniform(0.85, 1.15, 4)
        q = PREREQ8[s % 8]
        pre[s] = q + 8 * (s // 8) if q >= 0 else -1
    P[:, 0] = P[:, 0].clip(0.02, 0.80)
    P[:, 1] = P[:, 1].clip(0.02, 0.40)
    P[:, 2] = P[:, 2].clip(0.05, 0.40)
    P[:, 3] = P[:, 3].clip(0.02, 0.30)
    return P, pre


def make_class(n, T, S, seed=0):
    """造 n 个学生、每人 T 题、S 个知识点的作答。全部张量都在显卡上，循环只有 T 步。"""
    P, pre = skill_table(S)
    Pt = torch.tensor(P, dtype=torch.float32, device=dev)
    pre_t = torch.tensor(pre, device=dev)
    g = torch.Generator(device=dev)
    g.manual_seed(seed + 29001)
    ar = torch.arange(n, device=dev)
    skills = torch.randint(0, S, (n, T), generator=g, device=dev)
    ability = torch.randn(n, generator=g, device=dev) * RICH["ability_sd"]
    item = torch.randn(n, T, generator=g, device=dev) * RICH["item_sd"]
    u1 = torch.rand(n, T, generator=g, device=dev)
    u2 = torch.rand(n, T, generator=g, device=dev)
    state = torch.rand(n, S, generator=g, device=dev) < Pt[:, 0][None, :]
    correct = torch.zeros(n, T, dtype=torch.long, device=dev)
    known = torch.zeros(n, T, dtype=torch.bool, device=dev)

    def logit(p):
        return torch.log(p / (1.0 - p))

    for t in range(T):
        s = skills[:, t]
        k = state[ar, s]
        known[:, t] = k
        base = torch.where(k, logit(1.0 - Pt[s, 3]), logit(Pt[s, 2]))
        p_right = torch.sigmoid(base + ability - item[:, t])
        correct[:, t] = (u1[:, t] < p_right).long()
        pl = Pt[s, 1]
        pr = pre_t[s]
        pre_known = state[ar, pr.clamp(min=0)] & (pr >= 0)
        pl = torch.where(pre_known, (pl * RICH["prereq_boost"]).clamp(max=0.95), pl)
        learn = (~k) & (u2[:, t] < pl)
        forget = k & (u2[:, t] < RICH["forget"])
        state[ar, s] = (k | learn) & ~forget
    return {"skills": skills, "correct": correct, "known": known, "n": n, "T": T, "S": S, "P": Pt}


def shuffled(d, seed=0):
    """把每个学生序列内部的题目打乱（对错跟着题一起搬）——“学习”这件事就没了。"""
    g = torch.Generator(device=dev)
    g.manual_seed(seed + 1717)
    perm = torch.rand(d["n"], d["T"], generator=g, device=dev).argsort(dim=1)
    out = dict(d)
    out["skills"] = d["skills"].gather(1, perm)
    out["correct"] = d["correct"].gather(1, perm)
    out["known"] = d["known"].gather(1, perm)
    return out


def split_masks(n, T, frac=TEST_FRAC, seed=0):
    """同一套作答，三种划分口径，各返回（训练掩码, 测试掩码）。"""
    rng = np.random.default_rng(seed + 404)
    out = {}
    m = rng.random((n, T)) < frac                        # 按题随机：同一个学生的前后两题会被分到两边
    out["random"] = (~m, m)
    pick = rng.random(n) < frac                          # 按学生：测试学生在训练里一条都没有
    tr = np.ones((n, T), bool)
    te = np.zeros((n, T), bool)
    tr[pick], te[pick] = False, True
    out["student"] = (tr, te)
    cut = int(round(T * (1 - frac)))                     # 按时间：每人最后一段当测试
    tr = np.zeros((n, T), bool)
    te = np.zeros((n, T), bool)
    tr[:, :cut], te[:, cut:] = True, True
    out["time"] = (tr, te)
    return {k: (torch.tensor(a, device=dev), torch.tensor(b, device=dev)) for k, (a, b) in out.items()}


d_big = make_class(N_BIG, T_BIG, S_BIG, seed=0)
masks_big = split_masks(N_BIG, T_BIG)
acc_all = d_big["correct"].float().mean().item()
known_end = d_big["known"][:, -1].float().mean().item()
print(f"{N_BIG} 个学生 × {T_BIG} 题 × {S_BIG} 个知识点；总体正确率 {acc_all:.3f}；"
      f"做完最后一题时有 {known_end:.2f} 的（学生, 题）对应的知识点是“会”的状态（上帝视角）。")

# %% [markdown]
# ## 2. 模型、指标与参照物（任务 3）
# * **深度知识追踪**：把每一题的（知识点, 对错）嵌成向量，送进一个单层循环网络，
#   每一步输出“下一题各知识点做对的概率”，**只在下一题实际考的那个知识点上**算交叉熵。
#   带门的用 GRU，不带门的用 tanh 循环网络（对照：结构选错了会怎样）。
#   损失用**掩码**决定哪些格子参与——三种划分口径就是靠换掩码实现的：同一套数据、同一个模型，只换哪些格子算分；
# * **AUC**：按秩算（Mann–Whitney 的等价形式），**并列的分取平均秩**，不调包；
# * **参照物**：只看知识点平均、只看学生此前平均（拉普拉斯平滑），以及带真参数的贝叶斯知识追踪
#   （每个知识点各算各的后验：对了往上抬、错了往下压，做完一题再按 learn 加一点）。
# %%
class DKT(nn.Module):
    def __init__(self, S, hidden=HIDDEN, emb=EMB, gated=True):
        super().__init__()
        self.S = S
        self.emb = nn.Embedding(2 * S, emb)
        self.rnn = (nn.GRU(emb, hidden, batch_first=True) if gated
                    else nn.RNN(emb, hidden, nonlinearity="tanh", batch_first=True))
        self.head = nn.Linear(hidden, S)

    def forward(self, skills, correct):
        idx = skills[:, :-1] + self.S * (1 - correct[:, :-1])      # 第 t 步喂进去的是第 t 题（知识点, 对错）
        h, _ = self.rnn(self.emb(idx))
        return self.head(h)                                         # (批, T-1, S)：对下一题各知识点的预测


def batch_loss(model, sk, co, mk):
    z = model(sk, co)
    zz = z.gather(2, sk[:, 1:].unsqueeze(2)).squeeze(2)             # 只取下一题实际考的那个知识点
    l = F.binary_cross_entropy_with_logits(zz, co[:, 1:].float(), reduction="none")
    m = mk[:, 1:].float()
    return (l * m).sum() / m.sum().clamp(min=1.0)


def fit(model, d, train_mask, epochs, seed=0, lr=LR, batch=BATCH):
    rows = torch.nonzero(train_mask.any(dim=1)).squeeze(1)
    opt = torch.optim.Adam(model.parameters(), lr=lr)
    g = torch.Generator()
    g.manual_seed(seed + 55)
    last = float("nan")
    for ep in range(epochs):
        perm = rows[torch.randperm(rows.numel(), generator=g).to(dev)]
        tot, nb = 0.0, 0
        for b in range(0, perm.numel(), batch):
            sel = perm[b:b + batch]
            loss = batch_loss(model, d["skills"][sel], d["correct"][sel], train_mask[sel])
            opt.zero_grad(set_to_none=True)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 5.0)       # 长序列上偶发的大梯度会把权重掀翻
            opt.step()
            tot += float(loss.detach())
            nb += 1
        last = tot / max(nb, 1)
    return last


@torch.no_grad()
def predict(model, d, chunk=1024):
    model.eval()
    outs = []
    for b in range(0, d["n"], chunk):
        sk, co = d["skills"][b:b + chunk], d["correct"][b:b + chunk]
        z = model(sk, co).gather(2, sk[:, 1:].unsqueeze(2)).squeeze(2)
        outs.append(torch.sigmoid(z))
    model.train()
    return torch.cat(outs)                                           # (n, T-1)


def auc(y, p):
    """按秩算的 AUC；并列的分取平均秩（否则会把“全给同一个分”的模型算成 1.0）。"""
    y = y.reshape(-1).double()
    p = p.reshape(-1).double()
    n1 = float(y.sum())
    n0 = y.numel() - n1
    if n1 == 0 or n0 == 0:
        return float("nan")
    _, inv, cnt = torch.unique(p, return_inverse=True, return_counts=True)
    avg_rank = cnt.cumsum(0).double() - (cnt.double() - 1.0) / 2.0
    r = avg_rank[inv]
    return float((r[y == 1].sum() - n1 * (n1 + 1) / 2.0) / (n1 * n0))


def score(P, d, test_mask):
    tm = test_mask[:, 1:]
    return auc(d["correct"][:, 1:][tm], P[tm])


def base_skill_pred(d, train_mask):
    """基线一：只看知识点的平均正确率（在训练格子上数）。"""
    m = torch.zeros(d["S"], device=dev)
    for s in range(d["S"]):
        sel = (d["skills"] == s) & train_mask
        m[s] = d["correct"][sel].float().mean() if sel.any() else 0.5
    return m[d["skills"][:, 1:]]


def base_run_pred(d):
    """基线二：只看这个学生此前的平均正确率（拉普拉斯平滑），不看知识点。"""
    csum = d["correct"].cumsum(dim=1)[:, :-1].float()
    cnt = torch.arange(1, d["T"], device=dev).float()[None, :]
    return (csum + 1.0) / (cnt + 2.0)


def bkt_true_pred(d):
    """带真参数的贝叶斯知识追踪（上帝视角）：对每一步下一题做对的概率。"""
    n, T, Pt = d["n"], d["T"], d["P"]
    ar = torch.arange(n, device=dev)
    pk = Pt[:, 0][None, :].repeat(n, 1)
    out = torch.zeros(n, T - 1, device=dev)
    for t in range(T - 1):
        s = d["skills"][:, t]
        c = d["correct"][:, t].bool()
        p0, g_, sl, lr_ = pk[ar, s], Pt[s, 2], Pt[s, 3], Pt[s, 1]
        num = torch.where(c, p0 * (1 - sl), p0 * sl)
        den = torch.where(c, p0 * (1 - sl) + (1 - p0) * g_, p0 * sl + (1 - p0) * (1 - g_))
        post = num / den.clamp(min=1e-12)
        pk[ar, s] = post + (1 - post) * lr_                            # 做完这一题，可能刚学会
        s2 = d["skills"][:, t + 1]
        p2 = pk[ar, s2]
        out[:, t] = p2 * (1 - Pt[s2, 3]) + (1 - p2) * Pt[s2, 2]
    return out


def timed_fit(gated, d, mask, epochs, seed):
    torch.manual_seed(seed + 1301)
    m = DKT(d["S"], gated=gated).to(dev)
    torch.cuda.synchronize()
    t0 = time.perf_counter()
    loss = fit(m, d, mask, epochs, seed=seed)
    torch.cuda.synchronize()
    return m, float(time.perf_counter() - t0), loss


# 先自检两件事：AUC 的并列处理、贝叶斯知识追踪在没有信息时的预测
_y = torch.tensor([1, 0, 1, 0, 1, 0], device=dev)
assert abs(auc(_y, torch.zeros(6, device=dev)) - 0.5) < 1e-9, "全给同一个分，AUC 必须是 0.5"
assert abs(auc(_y, torch.tensor([.9, .1, .8, .2, .7, .3], device=dev)) - 1.0) < 1e-9
print("AUC 自检通过（并列取平均秩）。")

# %% [markdown]
# ## 3. 三种划分口径并排（任务 4）
# 同一批数据、同一个带门的网络，只换训练掩码与测试掩码。
# 按题随机：同一个学生的前后两题会被分到训练与测试两边；按学生：测试学生在训练里一条都没有；
# 按时间：每个学生序列的**后 25%**当测试，预测的是“以后”。
# **按学生划分的那个数才是本章（口径 a）要报的**，其余两个只做对照。
# 先问自己：你预期按题随机会虚高多少？写下来，再看输出。
# %%
t_split = {}
mods = {}
auc_split = {}
for sp in ("random", "student", "time"):
    tr, te = masks_big[sp]
    m, sec, loss = timed_fit(True, d_big, tr, EPOCHS_BIG, seed=0)
    P = predict(m, d_big)
    auc_split[sp] = score(P, d_big, te)
    t_split[sp], mods[sp] = sec, m
    print(f"划分 {sp:<8} 训练 {sec:6.1f} 秒，末轮训练损失 {loss:.4f}，测试 AUC = {auc_split[sp]:.4f}")

train_s = float(t_split["student"])
auc_random, auc_student, auc_time = auc_split["random"], auc_split["student"], auc_split["time"]
inflate_random = auc_random - auc_student
time_minus_student = auc_time - auc_student

# 参照物：全部在“按学生划分”的测试学生上算
tr_s, te_s = masks_big["student"]
base_skill_auc = score(base_skill_pred(d_big, tr_s), d_big, te_s)
base_run_auc = score(base_run_pred(d_big), d_big, te_s)
bkt_P = bkt_true_pred(d_big)
bkt_auc = score(bkt_P, d_big, te_s)
print(f"\n参照（按学生划分的测试学生）：只看知识点平均 {base_skill_auc:.4f}；只看学生此前平均 {base_run_auc:.4f}；"
      f"带真参数的贝叶斯知识追踪 {bkt_auc:.4f}")
if auc_student <= max(base_skill_auc, base_run_auc):
    print("**模型没打赢“什么都没学”的基线**——先查训练轮数、学习率与数据，不要急着往下做。")
print(f"\n按题随机 − 按学生 = {inflate_random:+.4f}；按时间 − 按学生 = {time_minus_student:+.4f}")
if inflate_random > 0.01:
    print(f"**按题随机虚高了 {inflate_random:.3f}**——超过 0.01，口径不能省。")
elif inflate_random > 0.003:
    print("按题随机略高，但差别不到 0.01，**别急着叫它虚高**——换个种子重跑，看这个差别是不是比种子噪声还小。")
else:
    print("**没有量到虚高。** 教材算例 29.1.1 在小规模上也是这样（三个主要模型的差别都在 0.005 以内）："
          "这里每个学生的作答是独立产生的，没有“同一个学生在训练与测试两边重复出现”的东西可抄。"
          "口径要报，是因为真实数据里它可能虚高，不是因为这里量出了虚高。")
print(f"按时间划分测的是另一个问题（预测“以后”），它与按学生的差 {time_minus_student:+.4f} "
      f"不能叫虚高或偏低：训练只见过序列前 75%，测试落在学习已经发生之后。")

# %% [markdown]
# ## 4. 打乱每个学生序列内部的顺序（任务 5）
# 取上一格“按学生划分”训好的模型，在**测试学生**身上换两份数据各算一次 AUC：原顺序，与题目顺序打乱后。
# 打乱之后“学习”这件事就没了：掌握状态不再随时间单调变好，只剩下“这个学生大致什么水平、这个知识点大致多难”。
#
# * **靠建模学习过程取胜的模型会掉下来**；**靠猜平均水平取胜的基线几乎不动**；
# * 注意要和**带真参数的贝叶斯知识追踪**比：它显式建模了学习，打乱后掉多少，
#   就是“把学习过程建对了”的模型应该掉的幅度。深度模型掉得**比它多**，才说得上“它靠捷径”；
#   掉得**差不多**，说明两类模型都建模了。
# %%
d_sh = shuffled(d_big, seed=0)
model_s = mods["student"]
auc_shuf = score(predict(model_s, d_sh), d_sh, te_s)
bkt_shuf = score(bkt_true_pred(d_sh), d_sh, te_s)
skill_shuf = score(base_skill_pred(d_sh, tr_s), d_sh, te_s)
run_shuf = score(base_run_pred(d_sh), d_sh, te_s)
drop_model = auc_student - auc_shuf
drop_bkt = bkt_auc - bkt_shuf
drop_base_skill = base_skill_auc - skill_shuf
drop_base_run = base_run_auc - run_shuf
print(f"{'预测器':<22}{'原顺序':>9}{'打乱后':>9}{'掉了':>9}")
for name, a0, a1 in (("深度知识追踪（带门）", auc_student, auc_shuf), ("贝叶斯知识追踪（真参数）", bkt_auc, bkt_shuf),
                     ("基线：只看知识点平均", base_skill_auc, skill_shuf), ("基线：只看学生此前平均", base_run_auc, run_shuf)):
    print(f"{name:<22}{a0:9.4f}{a1:9.4f}{a0 - a1:9.4f}")
if drop_model > 0.02 and drop_base_skill < 0.01:
    print(f"\n深度模型掉了 {drop_model:.3f}，“只看知识点平均”只掉 {drop_base_skill:.3f}：它**确实在建模学习过程**。")
else:
    print(f"\n深度模型只掉了 {drop_model:.3f}：它更像是在猜平均水平——先别说它“学到了学习”。")
if drop_model > drop_bkt + 0.01:
    print(f"它比真参数的贝叶斯知识追踪（掉 {drop_bkt:.3f}）掉得更多——**更像是靠顺序里的捷径**，值得进一步查。")
elif drop_model < drop_bkt - 0.01:
    print(f"它比真参数的贝叶斯知识追踪（掉 {drop_bkt:.3f}）掉得少得多：**还没有学到顺序里的学习信号**——"
          f"先查训练轮数与学习率，不要拿它去回答“深度模型靠不靠捷径”。")
else:
    print(f"它与真参数的贝叶斯知识追踪（掉 {drop_bkt:.3f}）掉得差不多：**打乱顺序区分的是“建模了学习过程”与“没建模”，"
          f"不是深度与贝叶斯**；“深度模型靠捷径、一打乱就塌”这句话在这里没有被量到。")

# %% [markdown]
# ## 5. 带门与不带门；规模上去之后差距怎么变（任务 6）
# 同一个任务、同一个划分（按学生），两种结构，在**两个规模**上各训三个种子：
# 教材规模（1500 学生 × 60 题 × 8 个知识点）与放大后的规模。报三件事：每种结构的 AUC、
# **种子之间的波动**（比波动小的差别不要当真）、两个规模上的差距有没有变。
# 教材算例 29.1.1 在小规模上量到：不带门的比带门的低好几个点，而且换种子**不稳**。
# 先猜：规模上去之后，这个差距会缩小（数据多了总能学出来）、不变，还是扩大（序列更长、梯度更难传）？
# %%
d_small = make_class(N_SMALL, T_SMALL, S_SMALL, seed=0)
tr_small, te_small = split_masks(N_SMALL, T_SMALL)["student"]


def pair_on(d, tr, te, epochs, label):
    res = {True: [], False: []}
    for gated in (True, False):
        for sd in SEEDS:
            m, sec, _ = timed_fit(gated, d, tr, epochs, seed=sd)
            res[gated].append(score(predict(m, d), d, te))
        print(f"{label}  {'带门 (GRU)' if gated else '不带门 (tanh)':<14}"
              f" {len(SEEDS)} 个种子 AUC：{', '.join(f'{a:.4f}' for a in res[gated])}")
    return res


r_small = pair_on(d_small, tr_small, te_small, EPOCHS_SMALL, "教材规模")
small_gated, small_plain = float(np.mean(r_small[True])), float(np.mean(r_small[False]))
small_gap = small_gated - small_plain
small_plain_spread = float(max(r_small[False]) - min(r_small[False]))

r_big = pair_on(d_big, tr_s, te_s, EPOCHS_BIG, "放大规模")
big_gated_mean, big_plain = float(np.mean(r_big[True])), float(np.mean(r_big[False]))
big_gap = big_gated_mean - big_plain
gated_spread = float(max(r_big[True]) - min(r_big[True]))
plain_spread = float(max(r_big[False]) - min(r_big[False]))
gap_change = big_gap - small_gap
print(f"\n教材规模：带门 {small_gated:.4f}，不带门 {small_plain:.4f}，差 {small_gap:+.4f}"
      f"（不带门的种子间波动 {small_plain_spread:.4f}）")
print(f"放大规模：带门 {big_gated_mean:.4f}，不带门 {big_plain:.4f}，差 {big_gap:+.4f}"
      f"（带门波动 {gated_spread:.4f}，不带门波动 {plain_spread:.4f}）")
noise = max(gated_spread, plain_spread, small_plain_spread, 0.002)
if abs(gap_change) <= noise:
    print(f"差距从 {small_gap:+.4f} 变到 {big_gap:+.4f}，变化 {gap_change:+.4f} 没有超过种子波动 {noise:.4f}：**规模没有改变这个结论**。")
elif gap_change > 0:
    print(f"带门相对不带门的优势扩大了 {gap_change:+.4f}：序列更长、梯度更难传，**结构选错的代价随规模上升**。")
else:
    print(f"带门相对不带门的优势缩小了 {gap_change:+.4f}：数据多了，不带门的网络学出来一部分——但仍要看它还差多少、稳不稳。")
if small_gap <= noise:
    print(f"**教材算例 29.1.1 在小规模上量到“不带门的低好几个点、而且不稳”，这里在教材规模上只差 {small_gap:+.4f}、"
          f"没有超过种子波动——没有复现。** 照实报，别替教材圆：本实验的不带门网络隐层 64、带嵌入层、PyTorch 的 tanh 循环网络，"
          f"与教材手写的（隐层 24、独热输入）不是同一个东西，**“结构选错”的代价取决于具体怎么选错**。")

# %% [markdown]
# ## 6. 算力账：序列长度翻倍，显存和用时涨几倍（任务 7）
# 同一个模型、同一个批大小、同样 20 个知识点，只把每人的题数从 100 → 200 → 400。
# 每个长度先预热，再用 `wqgpu.bench` 取单步训练用时的中位数；显存量的是**一步训练多占的峰值**
# （激活与梯度；模型参数与 Adam 的两份动量在预热之后已经常驻，不算在内）。
# 先猜：循环网络按时间一步一步串行地算，用时与显存各随序列长度**线性**涨，还是更快？
# %%
def cost_at(T):
    d = make_class(1024, T, S_BIG, seed=0)
    torch.manual_seed(0)
    m = DKT(S_BIG, gated=True).to(dev)
    opt = torch.optim.Adam(m.parameters(), lr=LR)
    sel = torch.arange(BATCH, device=dev)
    ones = torch.ones(BATCH, T, dtype=torch.bool, device=dev)

    def one():
        loss = batch_loss(m, d["skills"][sel], d["correct"][sel], ones)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()

    for _ in range(3):
        one()
    torch.cuda.synchronize()
    base = torch.cuda.memory_allocated()
    torch.cuda.reset_peak_memory_stats()
    one()
    torch.cuda.synchronize()
    mem_mb = (torch.cuda.max_memory_allocated() - base) / 2 ** 20
    ms = wqgpu.bench(one, repeat=10, warmup=2, sync=torch.cuda.synchronize) * 1e3
    del d, m, opt
    torch.cuda.empty_cache()
    return float(ms), float(mem_mb)


LENS = (100, 200, 400)
cost = [cost_at(T) for T in LENS]
(step_ms_1, mem_mb_1), (step_ms_2, mem_mb_2), (step_ms_3, mem_mb_3) = cost
time_ratio_2x = step_ms_3 / max(step_ms_2, 1e-9)
mem_ratio_2x = mem_mb_3 / max(mem_mb_2, 1e-9)
print(f"{'每人题数':>8}{'单步训练用时 ms':>18}{'一步多占显存 MB':>18}")
for T, (ms, mb) in zip(LENS, cost):
    print(f"{T:>8}{ms:18.2f}{mb:18.1f}")
print(f"\n序列长度 {LENS[1]} → {LENS[2]}（翻倍）：用时 ×{time_ratio_2x:.2f}，显存 ×{mem_ratio_2x:.2f}")
if 1.5 < time_ratio_2x < 2.5 and 1.5 < mem_ratio_2x < 2.5:
    print("两个数都在 2 倍上下——**线性**：每多一步，要多存一步的隐状态、多串行算一步。"
          "这是循环网络的账；换成自注意力，每一对位置都要打分，账就是**平方**（本实验没有测它）。")
else:
    print("至少有一个数偏离 2 倍较多：先看是不是显存的缓存分配器在作怪（多跑一遍），"
          "或者长度太短、固定开销占了大头；**不要拿一次测量下结论**。")

# %% [markdown]
# ## 7. 这个实验回答不了什么
# * **数据是合成的。** 遗忘、先修、题目难易、个体能力都是你在第 1 格里读到的那几个数；
#   真实学生会抄答案、会猜题型、会因为心情而变，真实题库的难度结构也不是这样。
#   这里的任何一个 AUC 都不能用来说任何真实学生、真实班级、真实平台的预测有多准；
# * **AUC 只回答“预测下一题对错准不准”**，不回答“这个学生掌握了没有”，更不回答“该不该给他推下一题”
#   （掌握判据的误判见 29.3 节）；
# * **“按题随机没有虚高”只在这套生成规则下成立**：作答独立产生，没有重复出现的学生或题目。
#   真实数据集里同一道题、同一个学生跨训练与测试出现是常事，那时按题随机就可能虚高；
# * **“深度与贝叶斯掉得一样多”只说明在这套数据里两类模型都建模了学习过程**，
#   不说明深度模型在别的数据上不会走捷径；
# * **算力账只测了一个单层循环网络**，隐层 64、批 128；换结构、换批大小、换精度，倍数都会变。
#   显卡型号不同，用时与显存的绝对数不能比；
# * **不与任何论文、任何榜单上的知识追踪成绩比较**：数据集不同、划分口径不同，不可比。
# %% [markdown]
# ## 回传结果
# %%
wqgpu.submit(n_students=N_BIG, seq_len=T_BIG, n_skills=S_BIG, train_s=train_s,
             auc_random=auc_random, auc_student=auc_student, auc_time=auc_time,
             inflate_random=inflate_random, time_minus_student=time_minus_student,
             base_skill_auc=base_skill_auc, base_run_auc=base_run_auc, bkt_auc=bkt_auc,
             auc_shuf=auc_shuf, drop_model=drop_model, drop_bkt=drop_bkt,
             drop_base_skill=drop_base_skill, drop_base_run=drop_base_run,
             small_gated=small_gated, small_plain=small_plain, small_gap=small_gap,
             big_gated=big_gated_mean, big_plain=big_plain, big_gap=big_gap, gap_change=gap_change,
             gated_spread=gated_spread, plain_spread=plain_spread,
             step_ms_1=step_ms_1, step_ms_2=step_ms_2, step_ms_3=step_ms_3,
             mem_mb_1=mem_mb_1, mem_mb_2=mem_mb_2, mem_mb_3=mem_mb_3,
             time_ratio_2x=time_ratio_2x, mem_ratio_2x=mem_ratio_2x)
