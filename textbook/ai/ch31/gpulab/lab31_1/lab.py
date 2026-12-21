# GPU 实验 31.1 的笔记本（百分号格式，构建时转成 .ipynb）
# %% [markdown]
# # GPU 实验 31.1　对抗训练：按“黑盒攻击下还剩多少”验收
# 训一个小卷积网络不难，给它加上对抗训练也不难。本实验要你做的是**把成绩报对**：
#
# 1. **扫训练预算 ε**：每一档都报**干净精度**与**鲁棒精度**。教材算例 31.3.1 在 8×8 的小图、
#    两层全连接网络上发现“对抗训练不但没牺牲干净精度，还把它抬高了，训练预算开过头才两头都输”——
#    你要在**更大的图、更多的样本、更多的类、更大的网络**上复核这一条；**复核不出来，照实报**；
# 2. **鲁棒精度必须报黑盒的**：白盒（投影梯度法，知道模型的全部参数）与迁移（扰动在一个独立训练的替身上算、
#    只拿去打目标）两种都报。**只报白盒的不算**——你要自己看出它有多虚；
# 3. **一个假防御**（把输入量化成几档再送进网络）：在两种攻击下的成绩差多少；
# 4. **算力账**：对抗训练比普通训练贵多少倍（实测用时与显存），这笔钱买到了什么。
#
# **先把口径说清楚（本章安全纪律）**：
#
# * 本实验**只用玩具模型与合成数据**：16×16 的几何图形，八类，不联网、不下载任何数据集；
# * **只实现教科书里的标准方法**（投影梯度法、对抗训练、迁移攻击），用来说明原理与代价；
#   **不针对任何真实系统，不提供任何可直接使用的攻击工具**；
# * 威胁模型连着报：**ℓ∞ 范数**，预算 ε 的单位是**像素值**（像素在 0—1），攻击后的图仍须是合法图像（夹回 0—1）；
#   换一个范数、换一个像素尺度，ε 就不可比——**不与任何论文、任何榜单上的鲁棒精度比较**。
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
# ## 1. 合成一批更大的图（任务 2）
# 教材 `make_images` 是 8×8、四类（横条、竖条、十字、方框），每张图的位置、粗细随机，再加高斯噪声，像素夹回 0—1。
# 这里同一套规则放大：**16×16、八类**——前四类不变，再加主对角线、反对角线、叉、实心方块；噪声标准差 0.45。
# 训练 60000 张、测试 10000 张。**像素值夹在 [0, 1]** 这一点在对抗样本里很要紧：扰动必须让图还是一张图。
# 随机数流与教材不同，所以不能逐位对上教材的数，只能比“形状”。
# %%
IMG, N_CLASS = 16, 8
N_TRAIN, N_TEST = 60000, 10000
NOISE = 0.45
CLASS_NAMES = ["横条", "竖条", "十字", "方框", "主对角", "反对角", "叉", "实心块"]


def make_images(n, seed, noise=NOISE, img=IMG):
    g = torch.Generator(device=dev)
    g.manual_seed(seed + 2024)
    y = torch.randint(0, N_CLASS, (n,), generator=g, device=dev)
    yy = torch.arange(img, device=dev).view(1, img, 1)
    xx = torch.arange(img, device=dev).view(1, 1, img)

    def ri(lo, hi):
        return torch.randint(lo, hi, (n, 1, 1), generator=g, device=dev)

    r, c, w = ri(1, img - 2), ri(1, img - 2), ri(1, 3)
    a, b = ri(0, img // 4), ri(0, img // 4)
    off, off2 = ri(-3, 4), ri(-2, 3)
    sz = ri(4, 9)
    p = (torch.rand(n, 1, 1, generator=g, device=dev) * (img - sz + 1)).long()
    q = (torch.rand(n, 1, 1, generator=g, device=dev) * (img - sz + 1)).long()
    bar_h = (yy >= r) & (yy < r + w)
    bar_v = (xx >= c) & (xx < c + w)
    outer = (yy >= a) & (yy < img - b) & (xx >= a) & (xx < img - b)
    inner = (yy >= a + 1) & (yy < img - b - 1) & (xx >= a + 1) & (xx < img - b - 1)
    diag = (yy - xx - off).abs() < w
    anti = (yy + xx - (img - 1) - off).abs() < w
    cross_x = ((yy - xx - off2).abs() < w) | ((yy + xx - (img - 1) - off2).abs() < w)
    block = (yy >= p) & (yy < p + sz) & (xx >= q) & (xx < q + sz)
    masks = torch.stack([bar_h.expand(-1, img, img), bar_v.expand(-1, img, img), bar_h | bar_v,
                         outer & ~inner, diag, anti, cross_x, block], dim=1)          # (n, 8, img, img)
    m = masks[torch.arange(n, device=dev), y]
    x = (m.float() + noise * torch.randn(n, img, img, generator=g, device=dev)).clamp(0.0, 1.0)
    return x.unsqueeze(1), y


Xtr, ytr = make_images(N_TRAIN, seed=0)
Xte, yte = make_images(N_TEST, seed=1)
print(f"训练 {N_TRAIN} 张、测试 {N_TEST} 张，{IMG}×{IMG}，{N_CLASS} 类；像素范围 [{Xtr.min().item():.2f}, {Xtr.max().item():.2f}]；"
      f"各类占比 {', '.join(f'{(ytr == k).float().mean().item():.3f}' for k in range(N_CLASS))}")

# %% [markdown]
# ## 2. 网络、普通训练与攻击（任务 3）
# * **网络**：三层卷积（32、32、64 个 3×3 滤波器）+ 两次 2×2 最大池化 + 一层 128 的全连接，约 16 万参数；
# * **普通训练**：Adam，学习率 1e-3，批 256；
# * **对抗训练**：每个小批先用**投影梯度法**（7 步）生成对抗样本，干净的与对抗的各一半一起训；
# * **白盒攻击（评测用）**：投影梯度法 20 步，随机起点，步长 2.5ε/步数，每一步都投影回 ℓ∞ 球并夹回 [0, 1]；
# * **迁移攻击（评测用）**：在一个**独立训练**的普通网络（另一个种子，只当替身）上算扰动，再拿去打目标——
#   攻击者**看不到目标的参数与梯度**，只看目标对这批图的输出。**替身只训一次，对所有目标用同一批扰动。**
# %%
EPOCHS, BATCH, LR = 12, 256, 1e-3
EPS_EVAL = 0.10                                   # 评测用的扰动预算（像素值）
EPS_TRAIN = (0.05, 0.10, 0.20, 0.30, 0.45)        # 训练预算扫描；0 档是普通训练
PGD_TRAIN, PGD_EVAL = 7, 20
Q_LEVELS = 8


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.f = nn.Sequential(
            nn.Conv2d(1, 32, 3, padding=1), nn.ReLU(), nn.Conv2d(32, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(32, 64, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.Flatten(), nn.Linear(64 * (IMG // 4) ** 2, 128), nn.ReLU(), nn.Linear(128, N_CLASS))

    def forward(self, x):
        return self.f(x)


class Quantized(nn.Module):
    """**一个看着有效、其实是梯度遮蔽的“防御”**：把输入量化成 q 档再送进网络。
    量化是分段常数，梯度处处为 0——白盒攻击算不出往哪儿走，鲁棒精度看上去大涨；
    但攻击者只要在**不量化**的替身上算扰动再打过来，防御就破了。"""

    def __init__(self, base, q):
        super().__init__()
        self.base, self.q = base, q

    def forward(self, x):
        return self.base(torch.round(x * (self.q - 1)) / (self.q - 1))


def pgd(model, x, y, eps, steps, gen=None):
    """投影梯度法（ℓ∞）：随机起点，每步沿梯度符号走 alpha，再投影回 [x−ε, x+ε] 并夹回 [0, 1]。"""
    alpha = 2.5 * eps / steps
    xa = (x + torch.empty_like(x).uniform_(-eps, eps, generator=gen)).clamp(0.0, 1.0)
    for _ in range(steps):
        xa = xa.detach().requires_grad_(True)
        loss = F.cross_entropy(model(xa), y, reduction="sum")
        (grad,) = torch.autograd.grad(loss, xa)
        xa = xa.detach() + alpha * grad.sign()
        xa = torch.min(torch.max(xa, x - eps), x + eps).clamp(0.0, 1.0)
    return xa.detach()


def accuracy(model, X, y, chunk=2000):
    model.eval()
    ok = 0
    with torch.no_grad():
        for b in range(0, X.shape[0], chunk):
            ok += int((model(X[b:b + chunk]).argmax(1) == y[b:b + chunk]).sum())
    return ok / X.shape[0]


def attack_all(model, X, y, eps, steps=PGD_EVAL, seed=0, chunk=2000):
    model.eval()
    gen = torch.Generator(device=dev)
    gen.manual_seed(seed + 77)
    return torch.cat([pgd(model, X[b:b + chunk], y[b:b + chunk], eps, steps, gen) for b in range(0, X.shape[0], chunk)])


def train(eps_train, seed=0):
    torch.manual_seed(seed + 1234)
    model = Net().to(dev)
    opt = torch.optim.Adam(model.parameters(), lr=LR)
    g = torch.Generator()
    g.manual_seed(seed + 31)
    torch.cuda.synchronize()
    base = torch.cuda.memory_allocated()
    torch.cuda.reset_peak_memory_stats()
    t0 = time.perf_counter()
    for ep in range(EPOCHS):
        perm = torch.randperm(Xtr.shape[0], generator=g).to(dev)
        for b in range(0, perm.numel(), BATCH):
            sel = perm[b:b + BATCH]
            xb, yb = Xtr[sel], ytr[sel]
            if eps_train > 0:
                model.eval()
                xa = pgd(model, xb, yb, eps_train, PGD_TRAIN)
                model.train()
                xb, yb = torch.cat([xb, xa]), torch.cat([yb, yb])
            loss = F.cross_entropy(model(xb), yb)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
    torch.cuda.synchronize()
    sec = float(time.perf_counter() - t0)
    mem_mb = float((torch.cuda.max_memory_allocated() - base) / 2 ** 20)
    model.eval()
    return model, sec, mem_mb


# 自检：攻击不越界——扰动不超过 ε、像素在 [0, 1]
_m = Net().to(dev)
_xa = pgd(_m, Xte[:64], yte[:64], 0.1, 5)
assert (_xa - Xte[:64]).abs().max().item() <= 0.1 + 1e-6 and _xa.min().item() >= 0 and _xa.max().item() <= 1, "攻击越界了"
print("自检通过：扰动 ≤ ε，像素仍在 [0, 1]。")

# %% [markdown]
# ## 3. 普通训练、替身、与训练预算扫描（任务 4、5）
# 先训**普通模型**（目标）与**替身**（另一个种子的普通模型，攻击者手里的那个）；
# 再把训练预算 ε_train 扫一遍。每个模型报三个数：
#
# * **干净精度**：没人攻击时准不准；
# * **白盒鲁棒精度**：在评测预算 ε = 0.10 的投影梯度法下还剩多少；
# * **迁移鲁棒精度**：同一个 ε，扰动在替身上算、拿来打这个模型还剩多少。
#
# **鲁棒精度要报最坏的那个**：对每一档取 min(白盒, 迁移)。先猜：普通训练的网络在 ε = 0.10 下白盒会掉到多少？
# 对抗训练把干净精度抬高还是压低？训练预算开到 0.45 会怎样？写下来，再看输出。
# %%
plain, plain_s, plain_mem = train(0.0, seed=0)
surr, _, _ = train(0.0, seed=101)
surr_clean = accuracy(surr, Xte, yte)
XA_SURR = attack_all(surr, Xte, yte, EPS_EVAL, seed=7)
print(f"普通模型训练 {plain_s:.1f} 秒；替身干净精度 {surr_clean:.4f}"
      f"（与目标的干净精度差 {abs(accuracy(plain, Xte, yte) - surr_clean):.4f}，这是同一种训练换个种子的噪声底）")

rows = {}


def evaluate(tag, model):
    clean = accuracy(model, Xte, yte)
    white = accuracy(model, attack_all(model, Xte, yte, EPS_EVAL), yte)
    trans = accuracy(model, XA_SURR, yte)
    rows[tag] = {"clean": clean, "white": white, "trans": trans, "worst": min(white, trans)}
    return rows[tag]


evaluate("e00", plain)
models = {"e00": plain}
adv_secs, adv_mems = [], []
print(f"\n{'训练 ε':>8}{'干净精度':>10}{'白盒':>8}{'迁移':>8}{'最坏':>8}{'训练用时 s':>12}")
r = rows["e00"]
print(f"{'0 (普通)':>8}{r['clean']:10.4f}{r['white']:8.4f}{r['trans']:8.4f}{r['worst']:8.4f}{plain_s:12.1f}")
for et in EPS_TRAIN:
    tag = f"e{int(round(et * 100)):02d}"
    m, sec, mem = train(et, seed=0)
    models[tag] = m
    adv_secs.append(sec)
    adv_mems.append(mem)
    r = evaluate(tag, m)
    print(f"{et:8.2f}{r['clean']:10.4f}{r['white']:8.4f}{r['trans']:8.4f}{r['worst']:8.4f}{sec:12.1f}")

# %% [markdown]
# ## 4. 复核：“对抗训练不但没牺牲干净精度，开过头才两头都输”（任务 4）
# 教材算例 31.3.1 的原话是三条：（一）训练预算合适时，对抗训练把干净精度**抬高**了；（二）开过头，干净精度与鲁棒精度**一起掉**；
# （三）最好的训练预算不是越大越安全。下面逐条用本实验的数核对——**核对不上就写“没有复核出来”**。
# 比较干净精度时先看替身那一行的噪声底：差别比它小的，不要当真。
# %%
noise_floor = float(abs(rows["e00"]["clean"] - surr_clean))
floor = max(noise_floor, 0.002)
tags = ["e00"] + [f"e{int(round(e * 100)):02d}" for e in EPS_TRAIN]
adv_tags = tags[1:]
clean_gain_max = max(rows[t]["clean"] for t in adv_tags) - rows["e00"]["clean"]
best_tag = max(adv_tags, key=lambda t: rows[t]["worst"])
best_eps = float(EPS_TRAIN[adv_tags.index(best_tag)])
best_worst, best_clean = rows[best_tag]["worst"], rows[best_tag]["clean"]
last = adv_tags[-1]
over_clean_drop = best_clean - rows[last]["clean"]
over_worst_drop = best_worst - rows[last]["worst"]
print(f"噪声底（普通训练换种子的干净精度差）：{floor:.4f}")
print(f"（一）干净精度最高的对抗模型比普通训练高 {clean_gain_max:+.4f}："
      f"{'**抬高了，复核出来了**' if clean_gain_max > floor else '**没有复核出来**（没有超过噪声底）'}")
print(f"最坏情形鲁棒精度最高的训练预算是 ε = {best_eps:.2f}：最坏 {best_worst:.4f}，干净 {best_clean:.4f}"
      f"（普通训练：最坏 {rows['e00']['worst']:.4f}，干净 {rows['e00']['clean']:.4f}）")
print(f"（二）训练预算开到 {EPS_TRAIN[-1]:.2f}：干净精度比最好那档低 {over_clean_drop:.4f}，最坏鲁棒精度低 {over_worst_drop:.4f}："
      f"{'**两头都输，复核出来了**' if over_clean_drop > floor and over_worst_drop > floor else '**没有复核出来两头都输**'}")
print(f"（三）最好的预算 {best_eps:.2f} "
      f"{'不是扫描里最大的那档——训练预算是个要调的参数，不是越大越安全' if best_tag != last else '就是扫描里最大的一档——扫描范围可能不够大，往大了再扫'}。")
if not (clean_gain_max > floor):
    print("教材的结论是在容量富余、任务简单的玩具上量到的；换成更大的图、更多的类，它**可能不成立**——这不是实验错了。")

# %% [markdown]
# ## 5. 只报白盒有多虚（任务 5）
# 把上一格的白盒与迁移并排看：对**同一个模型**，两种攻击给出的鲁棒精度差多少？
# 再看**假防御**——把输入量化成 8 档再送进（普通训练的）网络：量化是分段常数，梯度处处为 0，
# 白盒的投影梯度法算不出方向，**看上去固若金汤**；换迁移攻击（扰动在不量化的替身上算）再看。
# 注意量化步长是 1/7 ≈ 0.143，半步长 ≈ 0.071：**扰动小于半步长的像素会被取整抹掉**——
# 所以这个假防御里有一部分是“真”的（对小扰动），要靠两种攻击的差距才看得出哪部分是遮蔽。
# %%
q_model = Quantized(plain, Q_LEVELS).to(dev).eval()
q_clean = accuracy(q_model, Xte, yte)
q_white = accuracy(q_model, attack_all(q_model, Xte, yte, EPS_EVAL), yte)
q_trans = accuracy(q_model, XA_SURR, yte)
fake_gap = q_white - q_trans
print(f"{'模型':<26}{'干净':>8}{'白盒':>8}{'迁移':>8}{'白盒−迁移':>12}")
print(f"{'普通训练（没设防）':<22}{rows['e00']['clean']:8.4f}{rows['e00']['white']:8.4f}{rows['e00']['trans']:8.4f}"
      f"{rows['e00']['white'] - rows['e00']['trans']:+12.4f}")
print(f"{'普通训练 + 输入量化':<20}{q_clean:8.4f}{q_white:8.4f}{q_trans:8.4f}{fake_gap:+12.4f}")
print(f"{'对抗训练（ε_train=%.2f）' % best_eps:<20}{best_clean:8.4f}{rows[best_tag]['white']:8.4f}{rows[best_tag]['trans']:8.4f}"
      f"{rows[best_tag]['white'] - rows[best_tag]['trans']:+12.4f}")
print(f"\n**同一个防御，换一种攻击，成绩差 {fake_gap:+.4f}。** 真结实的模型（对抗训练）白盒与迁移之间的差只有 "
      f"{rows[best_tag]['white'] - rows[best_tag]['trans']:+.4f}。")
if fake_gap > 0.1:
    print("白盒的数远高于迁移的数：**典型的梯度遮蔽**——只报白盒，等于把一个没设防的模型报成了防住了。")
else:
    print("白盒与迁移的差不大：这个量化没有表现出明显的梯度遮蔽（可能因为半步长已经接近 ε，量化本身就在抹扰动）——"
          "**照实报；换更小的量化档数或更小的 ε，自己再试一遍。**")
white_vs_trans_plain = rows["e00"]["trans"] - rows["e00"]["white"]
print(f"没设防的普通模型：迁移比白盒高 {white_vs_trans_plain:+.4f}——迁移攻击确实打了折扣；"
      f"但“不知道参数”不是一道防线：攻击者不需要你的模型，只需要一个和你差不多的模型。")

# %% [markdown]
# ## 6. 鲁棒是对某一个预算而言的（任务 5）
# 取最好的那个对抗模型，把评测的 ε 从训练预算往上加：一倍、一倍半、两倍。
# **报鲁棒精度不写 ε，等于什么都没报。**
# %%
best_model = models[best_tag]
ladder = {}
print(f"{'评测 ε':>8}{'白盒鲁棒精度':>14}")
for k in (1.0, 1.5, 2.0):
    e = best_eps * k
    ladder[k] = accuracy(best_model, attack_all(best_model, Xte, yte, e), yte)
    print(f"{e:8.3f}{ladder[k]:14.4f}")
rob_2x_white = float(ladder[2.0])
print(f"训练预算 {best_eps:.2f} 的模型，评测预算翻倍到 {best_eps * 2:.2f}，白盒鲁棒精度从 {ladder[1.0]:.4f} 掉到 {rob_2x_white:.4f}。")

# %% [markdown]
# ## 7. 算力账：这笔钱买到了什么（任务 6）
# 对抗训练每个小批多算 7 步攻击（每步一次前向加一次反向），再在干净与对抗各一半的两倍样本上训一步。
# 下面把**实测用时与显存**摆出来，并与买到的东西并排：多花了几倍的钱，鲁棒精度（白盒、迁移）与干净精度各变了多少。
# **用时只能在同一张卡、同一个实验里比，不要拿去和别人的数比。**
# %%
train_plain_s = float(plain_s)
train_adv_s = float(np.mean(adv_secs))
cost_multiple = train_adv_s / max(train_plain_s, 1e-9)
mem_plain_mb, mem_adv_mb = float(plain_mem), float(np.mean(adv_mems))
main = "e10"
rob_gain_white = rows[main]["white"] - rows["e00"]["white"]
rob_gain_trans = rows[main]["trans"] - rows["e00"]["trans"]
clean_delta = rows[main]["clean"] - rows["e00"]["clean"]
print(f"普通训练 {train_plain_s:.1f} 秒；对抗训练（五档的平均）{train_adv_s:.1f} 秒 → **{cost_multiple:.1f} 倍**")
print(f"一次训练多占的显存峰值：普通 {mem_plain_mb:.0f} MB，对抗 {mem_adv_mb:.0f} MB（{mem_adv_mb / max(mem_plain_mb, 1e-9):.1f} 倍）")
print(f"粗估：每批 {PGD_TRAIN} 步攻击各算一次前向加反向，再训一次两倍样本——"
      f"按“{PGD_TRAIN} + 2”个单位估约 {PGD_TRAIN + 2} 倍；教材算例 31.3.1 按“1 + 2×{PGD_TRAIN}”粗估 {1 + 2 * PGD_TRAIN} 倍。"
      f"两种数法差在哪？你的实测更接近哪一个？")
print(f"买到的（评测预算 ε = {EPS_EVAL:.2f}，训练预算 {int(main[1:]) / 100:.2f} 档）：白盒鲁棒精度 {rob_gain_white:+.4f}，"
      f"迁移鲁棒精度 {rob_gain_trans:+.4f}，干净精度 {clean_delta:+.4f}")
print(f"每多花 1 倍的钱，白盒鲁棒精度多 {rob_gain_white / max(cost_multiple - 1, 1e-9):+.4f}。")

# %% [markdown]
# ## 8. 这个实验回答不了什么
# * **玩具模型、合成数据。** 16×16 的几何图形、八类、一个约 16 万参数的卷积网络——
#   **“对抗训练不牺牲干净精度”只在这类容量富余、任务简单的玩具上量过**；真实模型在大数据集上做对抗训练，
#   干净精度下降是常见的，本实验没有也不可能去推翻那些实测；
# * **只有一种范数（ℓ∞）、两种攻击（白盒投影梯度法、一个替身上的迁移）、一个替身。**
#   换范数、换攻击、换更强的替身（比如拿对抗训练过的模型当替身）、用多个替身集成、
#   用多次随机重启，成绩都会变——**本实验报的是下界的一个估计，不是上界**；
# * **没有做自适应攻击者**（针对防御本身重新设计攻击）。假防御在这里被迁移攻击打穿，
#   不等于“只要不被迁移攻击打穿就是真防御”；
# * **没有做物理世界的攻击**（打印出来再拍照）；人眼看不看得出也与图像尺寸有关，
#   16×16 的图上 ε = 0.10 的改动肉眼是看得见的，真实照片上同样的 ε 分摊到几十万个像素上就几乎看不出；
# * **单个种子。** 噪声底只有“普通训练换个种子”这一个估计，差别小于它的不要当真；
# * 显卡型号不同，用时与显存不能比；
# * **不与任何论文、任何榜单上的鲁棒精度比较**：威胁模型不同，不可比。
# %% [markdown]
# ## 回传结果
# %%
wqgpu.submit(n_train=N_TRAIN, n_test=N_TEST, n_class=N_CLASS, img=IMG, eps_eval=EPS_EVAL,
             surr_clean=surr_clean, noise_floor=noise_floor,
             clean_e00=rows["e00"]["clean"], white_e00=rows["e00"]["white"], trans_e00=rows["e00"]["trans"],
             clean_e05=rows["e05"]["clean"], white_e05=rows["e05"]["white"], trans_e05=rows["e05"]["trans"],
             clean_e10=rows["e10"]["clean"], white_e10=rows["e10"]["white"], trans_e10=rows["e10"]["trans"],
             clean_e20=rows["e20"]["clean"], white_e20=rows["e20"]["white"], trans_e20=rows["e20"]["trans"],
             clean_e30=rows["e30"]["clean"], white_e30=rows["e30"]["white"], trans_e30=rows["e30"]["trans"],
             clean_e45=rows["e45"]["clean"], white_e45=rows["e45"]["white"], trans_e45=rows["e45"]["trans"],
             best_eps=best_eps, best_worst=best_worst, best_clean=best_clean, clean_gain_max=clean_gain_max,
             over_clean_drop=over_clean_drop, over_worst_drop=over_worst_drop,
             q_clean=q_clean, q_white=q_white, q_trans=q_trans, fake_gap=fake_gap,
             rob_2x_white=rob_2x_white,
             train_plain_s=train_plain_s, train_adv_s=train_adv_s, cost_multiple=cost_multiple,
             mem_plain_mb=mem_plain_mb, mem_adv_mb=mem_adv_mb,
             rob_gain_white=rob_gain_white, rob_gain_trans=rob_gain_trans, clean_delta=clean_delta)
