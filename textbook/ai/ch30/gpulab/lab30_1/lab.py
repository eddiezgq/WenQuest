# GPU 实验 30.1 的笔记本（百分号格式，构建时转成 .ipynb）
# %% [markdown]
# # GPU 实验 30.1　路网流量预测：打不打得过历史平均
# 训一个时空模型（图卷积 + 门控时序）不难。本实验要你把它放到值得上显卡的规模
# （检测器一百多个、跨四个月、五百多万个读数），然后按**四件比训练更要紧的事**验收：
#
# 1. **先打赢基线**：同星期几同时段的历史平均、最近一个读数、全时段均值——三条都要报。
#    学习模型打不赢，就照实报“打不赢”；
# 2. **把历史平均当特征喂进去**那一档：在它之上还能多赚多少，赚的钱落在哪些时段；
# 3. **按时间划分是唯一允许的划分**——你要亲手试一次按行随机划分，看成绩虚高多少；
# 4. **插补过的数据**与**剔除缺失**两种口径下成绩差多少。
#
# **先把口径说清楚**：
#
# * 本实验的数据**全是合成的**（不联网、不下载任何公开路网数据集）：生成规则与教材 30.1 节
#   的 `make_corridor` 逐条相同——周效应、上游的扰动向下游传、事故、缺数——
#   只是把检测器与天数放大了；
# * 这里报的是**预测误差 MAE（辆/小时）**，对的是**真实流量**，不是插补后的读数；
# * **预测准不等于控制好**：本实验不碰预测之后的决策（算例 30.1.2 才算预测误差降一成换来多少延误）；
# * **不与任何公开数据集（METR-LA、PEMS 等）上的论文成绩比较**：数据、划分、缺失处理、
#   指标定义任意一样不同，两个数就不可比（第九次露面）。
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
# ## 1. 合成一条长走廊（任务 2）
# 每 5 分钟一个读数（一天 288 个）。四件要紧的事，与教材 `make_corridor` 相同：
#
# * **周效应**：周末需求只有工作日的 0.62 / 0.55；一天里两个高峰（早 8 点、晚 18 点）加一个午间平台；
# * **空间相关**：上游的扰动向下游传（滞后一步、系数 0.55）——这是时空模型能赢的全部来源；
# * **事件**：随机时刻在随机位置掉一块容量（35%—75%），持续 30—120 分钟，向下游两个检测器传播。
#   教材 12 个检测器每天 0.7 次，这里按检测器个数**等比放大**；
# * **缺数**：检测器坏掉或丢包，随机缺失 6% 的读数；公开数据集的常规做法是**线性插补**把缺口补上。
#
# 流量的真值（`flow`）、插补后的读数（`obs_imp`）、带缺口的原始读数（`obs_raw`）三样都留着。
# %%
N_DET, DAYS, MISSING = 150, 120, 0.06
STEP_DAY = 288
TEST_DAYS = 21
CAPACITY = 1800.0
PEAKS = ((8.0, 1.00, 1.3), (18.0, 0.95, 1.6), (12.5, 0.45, 2.2))
WEEK = np.array([1.0, 1.0, 1.0, 1.0, 1.0, 0.62, 0.55])


def make_corridor(seed=0, days=DAYS, n_det=N_DET, missing=MISSING):
    g = np.random.default_rng(seed + 30011)
    steps = days * STEP_DAY
    t = np.arange(STEP_DAY) * 5 / 60.0
    prof = np.full(STEP_DAY, 0.12)
    for c, a, w in PEAKS:
        prof = prof + a * np.exp(-0.5 * ((t - c) / w) ** 2)
    prof = prof / prof.max()
    dow = np.repeat(WEEK[np.arange(days) % 7], STEP_DAY)
    scale = g.uniform(0.75, 1.25, n_det) * CAPACITY * 0.9
    flow = np.outer(np.tile(prof, days) * dow, scale)
    shock = g.normal(0, 0.045, (steps, n_det))
    for j in range(1, n_det):
        shock[1:, j] += 0.55 * shock[:-1, j - 1]
    flow *= (1.0 + shock)
    inc = np.zeros((steps, n_det), bool)
    n_inc = g.poisson(0.7 * (n_det / 12.0) * days)
    for _ in range(int(n_inc)):
        t0 = int(g.integers(0, steps - 24))
        j0 = int(g.integers(0, n_det))
        dur = int(g.integers(6, 24))
        drop = g.uniform(0.35, 0.75)
        for d in range(3):
            j = j0 + d
            if j >= n_det:
                break
            lo, hi = t0 + d, min(steps, t0 + d + dur)
            flow[lo:hi, j] *= (1.0 - drop * (1.0 - 0.3 * d))
            inc[lo:hi, j] = True
    flow = np.maximum(flow + g.normal(0, 18.0, flow.shape), 0.0)
    miss = g.random(flow.shape) < missing
    raw = flow.copy()
    raw[miss] = np.nan
    imp = raw.copy()
    idx = np.arange(steps)
    for j in range(n_det):                       # 线性插补：公开交通数据集最常见的做法
        bad = miss[:, j]
        if bad.all():
            imp[:, j] = 0.0
        elif bad.any():
            imp[bad, j] = np.interp(idx[bad], idx[~bad], raw[~bad, j])
    return flow, imp, raw, miss, inc


t0 = time.perf_counter()
flow_np, imp_np, raw_np, miss_np, inc_np = make_corridor()
T = flow_np.shape[0]
print(f"合成走廊：{N_DET} 个检测器 × {DAYS} 天 × {STEP_DAY} 步 = {T * N_DET / 1e6:.1f} 百万个读数；"
      f"缺数 {miss_np.mean() * 100:.1f}%；事故占 {inc_np.mean() * 100:.2f}% 的读数；"
      f"生成用时 {time.perf_counter() - t0:.1f} 秒")
FLOW = torch.tensor(flow_np, dtype=torch.float32, device=dev)          # 真值：评测对着它
OBS_IMP = torch.tensor(imp_np, dtype=torch.float32, device=dev)        # 插补后的读数：模型吃它
OBS_RAW = torch.tensor(raw_np, dtype=torch.float32, device=dev)        # 带缺口的原始读数
MISS = torch.tensor(miss_np, device=dev)
INC = torch.tensor(inc_np, device=dev)
TT = torch.arange(T, device=dev)
SLOT = TT % STEP_DAY
KEY = ((TT // STEP_DAY) % 7) * STEP_DAY + SLOT                          # 星期几 × 时段，共 2016 个格子
TOD = SLOT.float() / STEP_DAY
CLK = torch.stack([torch.sin(2 * np.pi * TOD), torch.cos(2 * np.pi * TOD),
                   (((TT // STEP_DAY) % 7) >= 5).float()], dim=1)       # 与教材一样：只有 sin、cos、是不是周末

# %% [markdown]
# ## 2. 基线、划分与特征（任务 3）
# **三条基线**（都对着时刻 t 预测 t+H 的流量，H=3 是 15 分钟、H=12 是 60 分钟）：
#
# * **同星期几同时段的历史平均**：训练期里同一个星期几、同一个五分钟时段的平均值；
# * **最近一个读数**：把 t 时刻的读数原样当作 t+H 的预测；
# * **全时段均值**：每个检测器训练期的总平均（最弱的那个，拿来当下界）。
#
# **划分**：时间划分——最后 21 天当测试集，训练样本的目标也都落在测试期之前；
# 按行随机划分留到第 5 格，只为让你看它怎么骗人。
# **特征**：每个样本是“时刻 t 的一整窗”——最近 12 步、全部检测器的读数（按各检测器训练期的均值与标准差标准化）、
# 一天中的时刻（sin、cos）与是不是周末；“带历史平均”那一档再多一个通道：**目标时刻的历史平均**（只用训练期算出来的表）。
# %%
L = 12                                  # 窗口长度：最近 12 步（1 小时）
R = 2                                   # 模型的感受野半径：两层图卷积，每层看左右各一个邻居
LAGS = torch.arange(-(L - 1), 1, device=dev)


class Ctx:
    """一次划分对应的一套统计量：标准化用的均值与标准差、历史平均表。**全部只从训练样本的目标时刻算。**"""

    def __init__(self, train_s, H, raw=False):
        tt = train_s + H
        vals = OBS_RAW if raw else OBS_IMP
        valid = (~MISS) if raw else torch.ones_like(MISS)
        v = torch.where(valid[tt], vals[tt], torch.zeros_like(vals[tt]))
        w = valid[tt].float()
        cnt_all = w.sum(0).clamp(min=1.0)
        self.mu = v.sum(0) / cnt_all                                      # 每个检测器的训练期均值（全时段均值基线就是它）
        self.sd = ((v * v).sum(0) / cnt_all - self.mu ** 2).clamp(min=1e-6).sqrt() + 1e-6
        sums = torch.zeros(7 * STEP_DAY, N_DET, device=dev)
        cnt = torch.zeros(7 * STEP_DAY, N_DET, device=dev)
        sums.index_add_(0, KEY[tt], v)
        cnt.index_add_(0, KEY[tt], w)
        self.tab = torch.where(cnt > 0, sums / cnt.clamp(min=1.0), self.mu[None, :].expand_as(sums))
        self.haz = (self.tab[KEY] - self.mu) / self.sd                   # 每个时刻的历史平均（标准化后）
        base = torch.where(valid, vals, self.mu[None, :].expand_as(vals))   # 缺口（不插补那一档）用均值填：标准化后是 0
        self.Xz = (base - self.mu) / self.sd


def samples(H, days=DAYS, test_days=TEST_DAYS):
    """时间划分：训练样本的目标 s+H 落在 cut 之前，测试样本 s ≥ cut。"""
    cut = (days - test_days) * STEP_DAY
    tr = torch.arange(L - 1, cut - H, device=dev)
    te = torch.arange(cut, T - H, device=dev)
    return tr, te


def baselines(ctx, te, H):
    """三条基线在测试样本上的绝对误差矩阵 (样本数, 检测器数)；对着真实流量。"""
    y = FLOW[te + H]
    return {"ha": (ctx.tab[KEY[te + H]] - y).abs(),
            "last": (OBS_IMP[te] - y).abs(),
            "mean": (ctx.mu[None, :] - y).abs()}


def feats(ctx, s, H, mode):
    idx = s[:, None] + LAGS[None, :]
    x = torch.cat([ctx.Xz[idx].unsqueeze(-1), CLK[idx].unsqueeze(2).expand(-1, -1, N_DET, -1)], dim=-1)
    if mode == "ha":
        h = ctx.haz[s + H]
        x = torch.cat([x, h[:, None, :, None].expand(-1, L, -1, 1)], dim=-1)
    return x


def clean_rows(miss, L=L, R=R):
    """(时刻, 检测器) 这一行的感受野（本检测器左右各 R 个、最近 L 步）里一个缺口都没有 → True。"""
    m = miss.float()
    mp = F.pad(m, (R, R))
    sp = sum(mp[:, R + k:R + k + N_DET] for k in range(-R, R + 1))
    cs = torch.cat([torch.zeros(1, N_DET, device=dev), sp.cumsum(0)], dim=0)
    s = torch.arange(T, device=dev)
    win = cs[s + 1] - cs[(s + 1 - L).clamp(min=0)]
    win[:L - 1] = 1.0                                                      # 窗口还没攒满的前几步不算
    return win == 0


CLEAN = clean_rows(MISS)
print(f"感受野 {2 * R + 1} 个检测器 × {L} 步 = {(2 * R + 1) * L} 个读数；"
      f"其中一个都不缺的行占 {CLEAN.float().mean().item() * 100:.1f}%"
      f"（{1 - MISSING:.2f} 的 {(2 * R + 1) * L} 次方 ≈ {(1 - MISSING) ** ((2 * R + 1) * L) * 100:.1f}%）")

# %% [markdown]
# ## 3. 模型：图卷积 + 门控时序（任务 3）
# 检测器沿走廊连成一条链，邻接矩阵 Â = D^(−1/2)(A + I)D^(−1/2)（每个检测器连自己和左右各一个邻居）。
# **每一步**先过两层图卷积（H ← ReLU(Â · H · W)，感受野半径正好是 R=2），
# 再把每个检测器的 12 步序列送进**同一个 GRU**，取最后一步的隐状态，线性映射成这个检测器 t+H 的流量（标准化后）。
# 损失是**标准化后的平方误差**（与教材里的岭回归同一个口径），评测报的是**辆/小时的平均绝对误差**。
# 图卷积放在时间门之前，所以一行的预测**只依赖本检测器左右各 R 个、最近 L 步**的读数——
# 第 6 格“剔除缺失”靠的就是这一点。
# %%
def make_A():
    A = torch.eye(N_DET, device=dev)
    i = torch.arange(N_DET - 1, device=dev)
    A[i, i + 1] = 1.0
    A[i + 1, i] = 1.0
    d = A.sum(1)
    return A / torch.sqrt(d[:, None] * d[None, :])


class STNet(nn.Module):
    def __init__(self, f_in, d=32, h=64):
        super().__init__()
        self.register_buffer("A", make_A())
        self.g1 = nn.Linear(f_in, d)
        self.g2 = nn.Linear(d, d)
        self.gru = nn.GRU(d, h, batch_first=True)
        self.out = nn.Linear(h, 1)

    def forward(self, x):                                   # (批, L, N, F)
        h = F.relu(torch.einsum("nm,blmf->blnf", self.A, self.g1(x)))
        h = F.relu(torch.einsum("nm,blmf->blnf", self.A, self.g2(h)))
        b, l, n, d = h.shape
        o, _ = self.gru(h.permute(0, 2, 1, 3).reshape(b * n, l, d))
        return self.out(o[:, -1]).reshape(b, n)


EPOCHS, BATCH, LR = 10, 64, 2e-3


def train_model(ctx, train_s, H, mode, seed=0, weight=None):
    torch.manual_seed(seed + 3001)
    model = STNet(5 if mode == "ha" else 4).to(dev)
    opt = torch.optim.Adam(model.parameters(), lr=LR)
    g = torch.Generator()
    g.manual_seed(seed + 77)
    torch.cuda.synchronize()
    t0 = time.perf_counter()
    for ep in range(EPOCHS):
        perm = train_s[torch.randperm(train_s.numel(), generator=g).to(dev)]
        for b in range(0, perm.numel(), BATCH):
            s = perm[b:b + BATCH]
            yz = (FLOW[s + H] - ctx.mu) / ctx.sd
            e = (model(feats(ctx, s, H, mode)) - yz) ** 2
            if weight is None:
                loss = e.mean()
            else:
                w = weight[s].float()
                loss = (e * w).sum() / w.sum().clamp(min=1.0)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            opt.step()
    torch.cuda.synchronize()
    return model, float(time.perf_counter() - t0)


@torch.no_grad()
def model_err(model, ctx, te, H, mode):
    model.eval()
    out = []
    for b in range(0, te.numel(), 256):
        s = te[b:b + 256]
        pred = model(feats(ctx, s, H, mode)) * ctx.sd + ctx.mu
        out.append((pred - FLOW[s + H]).abs())
    model.train()
    return torch.cat(out)


def mae(e, mask=None):
    return float(e.double().mean()) if mask is None else float(e[mask].double().mean())


def pct(a, b):
    """a 相对 b 变了百分之几。"""
    return (a - b) / b * 100.0


# 自检：基线表只能用训练期——把测试期的流量放大十倍，历史平均不能动
tr3, te3 = samples(3)
_ctx = Ctx(tr3, 3)
_tab0 = _ctx.tab.clone()
_save = OBS_IMP[te3[0]:].clone()
OBS_IMP[te3[0]:] *= 10.0
assert torch.allclose(Ctx(tr3, 3).tab, _tab0), "历史平均表偷看了测试期"
OBS_IMP[te3[0]:] = _save
print("自检通过：历史平均表只从训练期算。")

# %% [markdown]
# ## 4. 先打赢基线；再把历史平均当特征喂进去（任务 4、5）
# 两个预测时域：15 分钟（H=3）与 60 分钟（H=12）。每个时域报三条基线、纯学习模型、带历史平均的学习模型。
# **带历史平均**那一档在 H=3 上训三个种子，看“多赚的那几个点”比种子噪声大不大。
# 先猜：纯学习模型（只有 sin、cos、是不是周末，没有历史平均表）能不能打得过历史平均？
# 带上历史平均之后，在它之上还能多赚几个百分点？60 分钟时域会比 15 分钟多还是少？
# %%
res = {}
store = {}
for H in (3, 12):
    tr, te = samples(H)
    ctx = Ctx(tr, H)
    base = baselines(ctx, te, H)
    r = {k: mae(v) for k, v in base.items()}
    m_pure, sec_pure = train_model(ctx, tr, H, "pure", seed=0)
    e_pure = model_err(m_pure, ctx, te, H, "pure")
    r["pure"] = mae(e_pure)
    seeds = (0, 1, 2) if H == 3 else (0,)
    gains, e_ha_main, sec_main = [], None, None
    for sd in seeds:
        m_ha, sec = train_model(ctx, tr, H, "ha", seed=sd)
        e = model_err(m_ha, ctx, te, H, "ha")
        gains.append(-pct(mae(e), r["ha"]))
        if sd == 0:
            r["hafeat"], e_ha_main, sec_main = mae(e), e, sec
    r["gains"] = gains
    res[H] = r
    store[H] = (tr, te, ctx, base, e_pure, e_ha_main, sec_main)
    print(f"\n=== 预测 {H * 5} 分钟之后（测试样本 {te.numel()} 个时刻 × {N_DET} 个检测器）===")
    print(f"{'预测器':<28}{'MAE(辆/小时)':>14}{'相对历史平均':>14}")
    for name, key in (("同星期几同时段历史平均", "ha"), ("最近一个读数", "last"), ("全时段均值", "mean"),
                      ("学习模型（纯）", "pure"), ("学习模型 + 历史平均特征", "hafeat")):
        print(f"{name:<28}{r[key]:14.1f}{pct(r[key], r['ha']):+13.1f}%")
    print(f"带历史平均特征的提升（相对历史平均，正数 = 更准）：{', '.join(f'{x:+.2f}%' for x in gains)}"
          f"{'（三个种子）' if H == 3 else '（单个种子）'}")

train_s = float(store[3][6])
r3, r12 = res[3], res[12]
n_test_rows = int(store[3][1].numel() * N_DET)
mae_ha_h3, mae_last_h3, mae_mean_h3 = r3["ha"], r3["last"], r3["mean"]
mae_pure_h3, mae_hafeat_h3 = r3["pure"], r3["hafeat"]
mae_ha_h12, mae_last_h12, mae_mean_h12 = r12["ha"], r12["last"], r12["mean"]
mae_pure_h12, mae_hafeat_h12 = r12["pure"], r12["hafeat"]
pure_vs_ha_h3_pct, pure_vs_ha_h12_pct = pct(mae_pure_h3, mae_ha_h3), pct(mae_pure_h12, mae_ha_h12)
gain_h3_pct, gain_h12_pct = r3["gains"][0], r12["gains"][0]
gain_h3_min, gain_h3_max = float(min(r3["gains"])), float(max(r3["gains"]))
print("\n【先打赢基线】")
for H, r in ((3, r3), (12, r12)):
    best_base = min(r["ha"], r["last"], r["mean"])
    verdict = "打赢了最强的基线" if r["pure"] < best_base else "**打不赢最强的基线**"
    print(f"  {H * 5} 分钟：纯学习模型 MAE {r['pure']:.1f}，最强基线 {best_base:.1f}（"
          f"{'历史平均' if best_base == r['ha'] else '别的基线'}）——{verdict}")
print("【在它之上多赚多少】")
noise = max(gain_h3_max - gain_h3_min, 0.1)
print(f"  15 分钟：{gain_h3_pct:+.2f}%（三个种子 {gain_h3_min:.2f}%—{gain_h3_max:.2f}%，种子噪声约 {noise:.2f} 个百分点）；"
      f"60 分钟：{gain_h12_pct:+.2f}%")
if gain_h3_pct < noise:
    print("  15 分钟的提升没有比种子之间的波动大——**“多赚了”还不能下结论**。")
if gain_h12_pct < gain_h3_pct:
    print("  时域拉长后提升缩小：60 分钟之后的流量，当前读数几乎说明不了什么，周期里的东西历史平均已经给全了。")
else:
    print("  60 分钟的提升不比 15 分钟小——和教材算例 30.1.1（时域一长，提升几乎没有）**不一致**，照实报，别替它圆。")

# 提升落在哪些时段（15 分钟，带历史平均 对 历史平均）
tr, te, ctx, base, e_pure, e_ha, _ = store[3]
tgt = te + 3
hour = (SLOT[tgt].float() * 5 / 60.0)[:, None].expand(-1, N_DET)
peak = ((hour >= 7) & (hour < 10)) | ((hour >= 17) & (hour < 20))
night = (hour < 5) | (hour >= 22)
inc = INC[tgt]
print(f"\n{'分组':<20}{'行数占比':>10}{'历史平均 MAE':>14}{'学习+历史平均':>14}{'提升':>9}")
grp = {}
for name, key, msk in (("早晚高峰(7-10,17-20)", "peak", peak), ("夜间(22-5 点)", "night", night),
                       ("出事故的行", "inc", inc), ("没出事故的行", "noinc", ~inc)):
    a, b = mae(base["ha"], msk), mae(e_ha, msk)
    grp[key] = -pct(b, a)
    print(f"{name:<20}{msk.float().mean().item() * 100:9.1f}%{a:14.1f}{b:14.1f}{grp[key]:+8.1f}%")
gain_peak_pct, gain_night_pct, gain_inc_pct = grp["peak"], grp["night"], grp["inc"]
inc_share_pct = float(inc.float().mean().item() * 100)

# %% [markdown]
# ## 5. 按行随机划分：亲手试一次（任务 6）
# 交通预测**只能按时间划分**：按行（时刻）随机划分，会让测试时刻的前后几个五分钟都在训练集里——
# 它们的读数几乎一模一样，测试目标的邻居就是训练样本。
# 这里测试样本的个数与时间划分**相同**（也是 21/120 的样本），其余随机抽；历史平均表照样只从训练样本的目标时刻算。
# 注意：两种划分的**测试行不是同一批**，所以不比 MAE 的绝对数，比**相对历史平均的提升**——
# 历史平均是对照：它在两种划分下只会因为表里的样本变多了而略有变化，**模型的数不该跟着虚高**。
# %%
H = 3
tr_t, te_t = samples(H)
n_all = (T - H) - (L - 1)
g_np = np.random.default_rng(5051)
allv = torch.arange(L - 1, T - H, device=dev)
perm = torch.tensor(g_np.permutation(allv.numel()), device=dev)
te_r = allv[perm[:te_t.numel()]].sort().values
tr_r = allv[perm[te_t.numel():]].sort().values
ctx_r = Ctx(tr_r, H)
base_r = baselines(ctx_r, te_r, H)
mae_rand_ha = mae(base_r["ha"])
m_rp, _ = train_model(ctx_r, tr_r, H, "pure", seed=0)
mae_rand_pure = mae(model_err(m_rp, ctx_r, te_r, H, "pure"))
m_rm, _ = train_model(ctx_r, tr_r, H, "ha", seed=0)
mae_rand_model = mae(model_err(m_rm, ctx_r, te_r, H, "ha"))
rand_pure_vs_ha_pct = pct(mae_rand_pure, mae_rand_ha)
rand_gain_pct = -pct(mae_rand_model, mae_rand_ha)
inflate_pts = rand_gain_pct - gain_h3_pct
print(f"{'划分':<12}{'历史平均 MAE':>14}{'纯学习 MAE':>12}{'学习+历史平均 MAE':>18}{'纯学习相对历史平均':>18}{'带历史平均的提升':>16}")
print(f"{'按时间':<12}{mae_ha_h3:14.1f}{mae_pure_h3:12.1f}{mae_hafeat_h3:18.1f}{pure_vs_ha_h3_pct:+17.1f}%{gain_h3_pct:+15.2f}%")
print(f"{'按行随机':<12}{mae_rand_ha:14.1f}{mae_rand_pure:12.1f}{mae_rand_model:18.1f}{rand_pure_vs_ha_pct:+17.1f}%{rand_gain_pct:+15.2f}%")
print(f"\n按行随机比按时间，“带历史平均的提升”多出 {inflate_pts:+.2f} 个百分点；"
      f"纯学习模型相对历史平均从 {pure_vs_ha_h3_pct:+.1f}% 变成 {rand_pure_vs_ha_pct:+.1f}%。")
if mae_pure_h3 > mae_ha_h3 and mae_rand_pure < mae_rand_ha:
    print("**按时间划分时打不赢历史平均的纯学习模型，换成按行随机划分就“赢”了**——赢的是泄漏，不是预测能力。")
elif inflate_pts > gain_h3_min and inflate_pts > 0.5:
    print("按行随机划分的成绩明显好看——泄漏确实在起作用。")
else:
    print("这套数据上按行随机划分没有量出明显虚高：照实报；口径要写，是因为在真实路网上它很可能骗人。")

# %% [markdown]
# ## 6. 插补过的数据，还是剔除缺失（任务 7）
# 公开路网数据集的常规做法是把缺口线性插补上，模型再在补过的数据上训练与评测；
# 另一种做法是**不插补**，把感受野里有缺口的行从训练与评测里**都剔掉**（缺口位置的输入填成均值，
# 它们影响不到留下来的行——一行的预测只看感受野内的读数）。
# 三个数一起看：
#
# * **同一批干净测试行**上，插补版与剔除版的 MAE 差多少——这才是“口径”本身的影响；
# * **全部测试行**上插补版的 MAE——它与剔除版**不是同一批行**，比不得；
# * 剔掉之后**留下多少行**——剔除不是免费的：测试集被砍小了，而且换了一批行。
# %%
H = 3
tr, te = samples(H)
e_imp_all = store[3][5]                                   # 第 4 格训好的“带历史平均”模型（插补版，种子 0）在测试样本上的误差
clean_te = CLEAN[te]                                      # 以时刻 s 为窗口末端：感受野在 s 之前
mae_imp_all = mae(e_imp_all)
mae_imp_clean = mae(e_imp_all, clean_te)
drop_rows_pct = float((~clean_te).float().mean().item() * 100)
train_kept_pct = float(CLEAN[tr].float().mean().item() * 100)

ctx_d = Ctx(tr, H, raw=True)
m_d, sec_d = train_model(ctx_d, tr, H, "ha", seed=0, weight=CLEAN)
e_drop = model_err(m_d, ctx_d, te, H, "ha")
mae_drop_clean = mae(e_drop, clean_te)
imp_vs_drop_pct = pct(mae_imp_clean, mae_drop_clean)
base_d = baselines(ctx_d, te, H)
ha_clean_imp = mae(store[3][3]["ha"], clean_te)
ha_clean_drop = mae(base_d["ha"], clean_te)
ha_bad = mae(store[3][3]["ha"], ~clean_te)
print(f"测试行里被剔掉 {drop_rows_pct:.1f}%，训练行里被剔掉 {100 - train_kept_pct:.1f}%（留下 {train_kept_pct:.1f}%）")
print(f"同一批干净测试行：插补版 MAE {mae_imp_clean:.1f}，剔除版 MAE {mae_drop_clean:.1f}，差 {imp_vs_drop_pct:+.1f}%")
print(f"插补版在全部测试行上 MAE {mae_imp_all:.1f}（与剔除版不是同一批行）")
print(f"历史平均在干净行 {ha_clean_imp:.1f}、在有缺口的行 {ha_bad:.1f}：两批行的难度差 {pct(ha_bad, ha_clean_imp):+.1f}%")
if abs(imp_vs_drop_pct) < 2.0:
    print("同一批行上插补与否差不到 2%：**插补没有明显送分**。真正变的是行数——剔除把测试集砍成了原来的一小部分。")
elif imp_vs_drop_pct < 0:
    print("插补版更准：差别里要分清是**插补本身**，还是**剔除版训练样本少了**（训练行只留下一小部分）——两件事混在一起。")
else:
    print("剔除版更准：同样要分清是不是因为它的训练样本少、过拟合轻——本实验不能把这两件事拆开。")
print("论文报成绩时必须写明：缺失怎么处理、剔掉了多少行、评的是哪一批行。")

# %% [markdown]
# ## 7. 这个实验回答不了什么
# * **数据是合成的。** 周期是三个高斯峰加周末系数，所以历史平均天然很强；真实路网有天气、节假日、
#   施工、信号配时，历史平均弱得多，这里的提升不能搬过去，也不能与任何公开数据集上的成绩比；
# * **模型是一个小的图卷积 + GRU，不是任何论文里的某个具体架构。** 这里证明的是“基线必须先算、
#   划分必须按时间”，**不是“图模型没用”或“图模型有用”**；换结构、换超参、训更久，数都会变；
# * **邻接矩阵是一条链、只连左右各一个邻居。** 真实路网是图，有分叉、有汇合、有平行路；
# * **只训了十轮、种子很少。** 带历史平均那一档在 15 分钟上有三个种子，其余都是单个种子——
#   差别小于种子波动的不要当真；
# * **“剔除缺失”的评测行是随机缺口之后留下的**：本实验的缺口是独立随机的，
#   所以留下的行与全体没有系统差异；真实数据里缺口常常成片出现（整个检测器坏一天），那时剔除会剔掉最难的时段；
# * **预测准不等于控制好。** 本实验一个字也没有讲预测之后的决策，**不能引它说“这样就能治堵”**；
# * 显卡型号不同，训练用时不能比；MAE 的小数位在不同显卡上也可能不同（浮点累加顺序不同）。
# %% [markdown]
# ## 回传结果
# %%
wqgpu.submit(n_det=N_DET, days=DAYS, n_test_rows=n_test_rows, missing_rate_pct=float(miss_np.mean() * 100),
             train_s=train_s,
             mae_ha_h3=mae_ha_h3, mae_last_h3=mae_last_h3, mae_mean_h3=mae_mean_h3,
             mae_pure_h3=mae_pure_h3, mae_hafeat_h3=mae_hafeat_h3,
             pure_vs_ha_h3_pct=pure_vs_ha_h3_pct, gain_h3_pct=gain_h3_pct,
             gain_h3_min=gain_h3_min, gain_h3_max=gain_h3_max,
             mae_ha_h12=mae_ha_h12, mae_last_h12=mae_last_h12, mae_mean_h12=mae_mean_h12,
             mae_pure_h12=mae_pure_h12, mae_hafeat_h12=mae_hafeat_h12,
             pure_vs_ha_h12_pct=pure_vs_ha_h12_pct, gain_h12_pct=gain_h12_pct,
             gain_peak_pct=gain_peak_pct, gain_night_pct=gain_night_pct, gain_inc_pct=gain_inc_pct,
             inc_share_pct=inc_share_pct,
             mae_rand_ha=mae_rand_ha, mae_rand_pure=mae_rand_pure, mae_rand_model=mae_rand_model,
             rand_pure_vs_ha_pct=rand_pure_vs_ha_pct, rand_gain_pct=rand_gain_pct, inflate_pts=inflate_pts,
             drop_rows_pct=drop_rows_pct, train_kept_pct=train_kept_pct,
             mae_imp_all=mae_imp_all, mae_imp_clean=mae_imp_clean, mae_drop_clean=mae_drop_clean,
             imp_vs_drop_pct=imp_vs_drop_pct, ha_clean_imp=ha_clean_imp, ha_clean_drop=ha_clean_drop)
