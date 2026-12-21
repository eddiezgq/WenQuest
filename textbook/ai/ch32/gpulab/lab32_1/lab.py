# GPU 实验 32.1 的笔记本（百分号格式，构建时转成 .ipynb）
# %% [markdown]
# # GPU 实验 32.1　自己跑一条规模定律，外推，再训出来对答案
# 32.1 节说了三件事：一条双对数直线配一个很高的决定系数，**不等于**外推准；外推区间只算了“拟合用的点有限、残差有散布”，
# **算不进“规律本身会变”**；报外推必须连着“用哪一段拟的、外推了多少倍”一起报。这些话读起来都对，
# 本实验让你**用自己训出来的模型亲手验一遍**：
#
# 1. **在几个小尺寸上各训一遍**，记下最终损失（每个尺寸换三个种子取平均，同一套训练配方，一张卡几分钟跑完）；
# 2. **对这几个点拟一条幂律** L = a·N^b，报对数空间的决定系数，**同时报线性空间的相对误差**（本章口径第二条）；
# 3. **外推到一个大得多的尺寸**，给出点估计与自助法的区间，并报外推跨度；**这一步先写下来，再去训**；
# 4. **真的把那个大尺寸训出来**，和外推比。**验收的是“外推对了没有”，不是“损失有多低”**：
#    你要报外推误差是几倍、偏高还是偏低、真值落没落在区间里；
# 5. 再看两件事：把大尺寸那个点加进去重拟，**指数变了多少**（规律本身变没变）；只用小尺寸的一半、或大尺寸的一半拟，
#    **外推差几倍**（用哪一段拟，答案就不同）。
#
# **先把口径说清楚**：
#
# * 本实验**只用合成数据与玩具模型**：一个固定的随机“老师”网络产生目标，学生是不同宽度的小型多层感知机；
#   不联网、不下载任何数据集、不用任何别人训练好的模型；
# * “尺寸”用**参数个数 N**（含偏置）；“损失”是**测试集上的均方误差 ÷ 目标的方差**，即“没被解释掉的方差比例”；
# * 数据是每步现生成的、取之不尽，所以损失只受**模型尺寸**与**训练步数**限制，不是数据量限制；
#   这和真实大模型的规模定律**不是一回事**，本实验量的是“一条看上去很稳的幂律，往外推多远还准”这件事本身；
# * **外推对与不对，都照实报。** 外推错了不是实验坏了，那正是 32.1.4 节的内容；外推对了也只说明这一个玩具、这一次。
# %%
import sys; sys.path.insert(0, "..")
import time

import numpy as np
import wqgpu
env = wqgpu.check(("gpu", "torch"))

import torch
import torch.nn as nn
dev = "cuda"
print(torch.cuda.get_device_name(0), torch.__version__)

# %% [markdown]
# ## 1. 老师、学生与训练配方（任务 2）
# * **老师**：固定种子的随机网络，32 维输入 → 256 → 256 → 8 维输出（tanh），输出再标准化成方差为 1。
#   学生永远看不到老师的参数，只看到“输入与老师的输出”；
# * **学生**：两层隐藏层的多层感知机 32 → w → w → 8（GELU），宽度 w 决定尺寸；
# * **训练配方对所有尺寸完全一样**：3000 步、批 512、Adam、学习率 3e-3·min(1, √(16/w))、前 100 步线性预热后余弦衰减；
#   **大尺寸那个点也用同一套配方，不为它单独调**——否则“对答案”就成了对着答案调；
# * **拟合用的 7 个尺寸**：w = 8、12、16、24、32、48、64；**外推目标**：w = 512，参数个数约是拟合范围上限的 40 多倍。
# %%
D_IN, N_OUT, T_HID = 32, 8, 256
FIT_W = (8, 12, 16, 24, 32, 48, 64)
TARGET_W = 512
SEEDS = (0, 1, 2)
STEPS, BATCH, WARM = 3000, 512, 100
N_TEST = 20000

gt = torch.Generator(device=dev)
gt.manual_seed(32001)
TW = [torch.randn(D_IN, T_HID, generator=gt, device=dev) / D_IN ** 0.5,
      torch.randn(T_HID, T_HID, generator=gt, device=dev) / T_HID ** 0.5,
      torch.randn(T_HID, N_OUT, generator=gt, device=dev) / T_HID ** 0.5]


def teacher_raw(x):
    return torch.tanh(torch.tanh(x @ TW[0]) @ TW[1]) @ TW[2]


with torch.no_grad():
    _ref = teacher_raw(torch.randn(100000, D_IN, generator=gt, device=dev))
    T_MEAN, T_STD = _ref.mean(0), _ref.std(0)


def teacher(x):
    return (teacher_raw(x) - T_MEAN) / T_STD


gte = torch.Generator(device=dev)
gte.manual_seed(32002)
X_TEST = torch.randn(N_TEST, D_IN, generator=gte, device=dev)
with torch.no_grad():
    Y_TEST = teacher(X_TEST)


def make_student(w):
    return nn.Sequential(nn.Linear(D_IN, w), nn.GELU(), nn.Linear(w, w), nn.GELU(), nn.Linear(w, N_OUT)).to(dev)


def n_params(w):
    return sum(p.numel() for p in make_student(w).parameters())


def train_one(w, seed):
    """训一个宽度为 w 的学生，返回测试损失（没被解释掉的方差比例）与用时。"""
    torch.manual_seed(1000 * seed + w)
    model = make_student(w)
    lr = 3e-3 * min(1.0, (16.0 / w) ** 0.5)
    opt = torch.optim.Adam(model.parameters(), lr=lr)
    sched = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda s: (s + 1) / WARM if s < WARM else 0.5 * (1 + np.cos(np.pi * (s - WARM) / (STEPS - WARM))))
    g = torch.Generator(device=dev)
    g.manual_seed(7000 + 31 * seed + w)
    torch.cuda.synchronize()
    t0 = time.perf_counter()
    for _ in range(STEPS):
        x = torch.randn(BATCH, D_IN, generator=g, device=dev)
        with torch.no_grad():
            y = teacher(x)
        loss = ((model(x) - y) ** 2).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        sched.step()
    torch.cuda.synchronize()
    sec = float(time.perf_counter() - t0)
    model.eval()
    with torch.no_grad():
        test = float(((model(X_TEST) - Y_TEST) ** 2).mean())
    assert np.isfinite(test), "训练发散了（损失不是有限数）：换个种子再跑，并把这一条写进报告"
    return test, sec


N_FIT = np.array([n_params(w) for w in FIT_W], float)
N_TARGET = float(n_params(TARGET_W))
SPAN = N_TARGET / N_FIT.max()
print(f"拟合用的 7 个尺寸（参数个数）：{', '.join(f'{int(n)}' for n in N_FIT)}")
print(f"外推目标 w = {TARGET_W}：{int(N_TARGET)} 个参数，是拟合范围上限的 {SPAN:.1f} 倍（外推跨度）。")

# %% [markdown]
# ## 2. 在 7 个小尺寸上各训一遍（任务 3）
# 每个尺寸三个种子，取**平均损失**当那个点的值；同时记下种子之间的相对波动（标准差 ÷ 平均）——
# 这是**噪声底**：外推误差比它小，才谈得上“准”。**先猜**：7 个点连起来，在双对数纸上有多直？
# 决定系数会是 0.9 几？写下来，再看输出。
# %%
loss_mean, loss_spread, t_fit = {}, {}, 0.0
print(f"{'宽度 w':>7}{'参数个数 N':>12}{'平均损失':>12}{'种子间相对波动':>16}")
for w in FIT_W:
    vals = []
    for s in SEEDS:
        v, sec = train_one(w, s)
        vals.append(v)
        t_fit += sec
    loss_mean[w] = float(np.mean(vals))
    loss_spread[w] = float(np.std(vals) / np.mean(vals))
    print(f"{w:7d}{n_params(w):12d}{loss_mean[w]:12.5f}{loss_spread[w]:16.3f}")
spread_fit = float(np.median(list(loss_spread.values())))
print(f"\n拟合用的 21 次训练共 {t_fit:.0f} 秒；种子间相对波动的中位数 {spread_fit:.3f}。")

# %% [markdown]
# ## 3. 拟一条幂律，并把拟合“量”两次（任务 4）
# 在对数空间做最小二乘：log L = log a + b·log N，即 L = a·N^b。**量两次**：
#
# * **对数空间的决定系数**：它量的是“这条线大体朝哪个方向走”；
# * **线性空间的相对误差**：它量的才是“这个数准到什么程度”。
#
# 32.1.2 节说这两把尺子相差很远。你的 7 个点上相差多少？
# %%
def fit_powerlaw(N, L):
    X, Y = np.log(N), np.log(L)
    b, loga = np.polyfit(X, Y, 1)
    res = Y - (loga + b * X)
    ss_tot = float(((Y - Y.mean()) ** 2).sum())
    return {"a": float(np.exp(loga)), "b": float(b), "r2": 1.0 - float((res ** 2).sum()) / max(ss_tot, 1e-12),
            "sigma": float(np.sqrt((res ** 2).sum() / max(len(X) - 2, 1))), "n": len(X), "n_max": float(N.max())}


def curve(f, N):
    return f["a"] * np.asarray(N, float) ** f["b"]


def extrapolate(N, L, N_new, n_boot=400, seed=0):
    """点估计 + 自助法区间。区间只覆盖“点数有限”与“残差散布”两件事；“规律本身会变”它覆盖不了。"""
    g = np.random.default_rng(seed + 32001)
    base = fit_powerlaw(N, L)
    draws = []
    for _ in range(n_boot):
        idx = g.integers(0, len(N), len(N))
        if np.unique(N[idx]).size < 3:
            idx = g.permutation(len(N))
        f = fit_powerlaw(N[idx], L[idx])
        draws.append(float(curve(f, N_new)) * float(np.exp(g.normal(0, f["sigma"]))))
    lo, hi = np.percentile(draws, [2.5, 97.5])
    return {"fit": base, "point": float(curve(base, N_new)), "lo": float(lo), "hi": float(hi), "band_ratio": float(hi / lo)}


L_FIT = np.array([loss_mean[w] for w in FIT_W])
fit = fit_powerlaw(N_FIT, L_FIT)
rel = np.abs(curve(fit, N_FIT) - L_FIT) / L_FIT
fit_exponent, fit_r2 = fit["b"], fit["r2"]
fit_mean_rel, fit_max_rel = float(rel.mean()), float(rel.max())
print(f"拟合：L = {fit['a']:.4g} · N^({fit_exponent:+.3f})")
print(f"对数空间的决定系数 {fit_r2:.4f}；线性空间的平均相对误差 {fit_mean_rel:.1%}，最大 {fit_max_rel:.1%}。")
print(f"（线性误差最大那一点是 w = {FIT_W[int(np.argmax(rel))]}；对照种子间噪声 {spread_fit:.1%}。）")

# %% [markdown]
# ## 4. 外推：**先写下来，再去训**（任务 5）
# 把这条线延长到 w = 512 的参数个数，给点估计与 95% 自助区间，**和外推跨度一起报**。
# 然后在表 3 下面**写下三个预期**：真值会比点估计高还是低；会不会落进区间；差几倍。
# 写完再运行下一格——**先看答案再写预期，等于没做这个实验**。
# %%
ex = extrapolate(N_FIT, L_FIT, N_TARGET)
pred_point, pred_lo, pred_hi, band_ratio = ex["point"], ex["lo"], ex["hi"], ex["band_ratio"]
print(f"外推到 N = {int(N_TARGET)}（w = {TARGET_W}，是拟合范围上限的 {SPAN:.1f} 倍）：")
print(f"  点估计 {pred_point:.5f}，95% 区间 [{pred_lo:.5f}, {pred_hi:.5f}]，上界 ÷ 下界 = {band_ratio:.2f}")
print("  这个区间只算了“拟合点有限”和“残差有散布”；规律在 N 更大处会不会变，它没有算。")

# %% [markdown]
# ## 5. 真的把那个大尺寸训出来（任务 6）
# 同一套训练配方、同样三个种子。**不许为它调学习率、步数或任何别的东西**——调了就不是“外推对答案”，是“对着答案调”。
# 这一格是整个实验里最贵的一格，但仍只要几十秒。
# %%
tv, t_target = [], 0.0
for s in SEEDS:
    v, sec = train_one(TARGET_W, s)
    tv.append(v)
    t_target += sec
    print(f"  w = {TARGET_W}，种子 {s}：测试损失 {v:.5f}（{sec:.1f} 秒）")
true_loss = float(np.mean(tv))
true_spread = float(np.std(tv) / np.mean(tv))
print(f"真值（三个种子的平均）{true_loss:.5f}，种子间相对波动 {true_spread:.3f}")

# %% [markdown]
# ## 6. 对答案：外推对了没有（任务 7）
# 验收只看三样：**差几倍**（预测与真值之比，取大于 1 的那一侧）、**偏哪一边**、**真值在不在区间里**。
# 损失本身低不低，不在验收之内。再和噪声底比：**外推误差若小于种子间的波动，那叫准；若大得多，那不是运气不好。**
# %%
pred_over_true = pred_point / true_loss
err_factor = float(max(pred_over_true, 1.0 / pred_over_true))
inside_band = float(pred_lo <= true_loss <= pred_hi)
direction = "外推偏高（预测的损失比真值大）" if pred_over_true > 1 else "外推偏低（预测的损失比真值小）"
print(f"外推 {pred_point:.5f}  vs  真值 {true_loss:.5f}  →  差 {err_factor:.2f} 倍，{direction}")
print(f"真值{'落在' if inside_band else '不在'}区间 [{pred_lo:.5f}, {pred_hi:.5f}] 里"
      f"（区间上界÷下界 {band_ratio:.2f}；真实误差 {err_factor:.2f} 倍）")
print(f"外推误差是种子间波动的 {abs(np.log(err_factor)) / max(true_spread, 1e-9):.1f} 倍（对数尺度粗比；"
      f"小于 1 才谈得上“误差被噪声盖住了”）。")
print(f"决定系数是 {fit_r2:.4f}——它事前给你的信心，和这个结果配得上吗？")

# %% [markdown]
# ## 7. 规律变了没有？用哪一段拟，答案就不同（任务 8）
# 32.1.3 与 32.1.4 的两件事，各用手头已有的数量一量，**不需要再训任何模型**：
#
# * **把大尺寸那个点加进去重拟**：指数从事前的 b 变成了多少？指数动得越多，说明“规律本身”动得越多；
# * **换一段来拟**：只用小的四个尺寸、只用大的四个尺寸，各自外推到 w = 512，差几倍？
#   32.1.3 节说“同一条曲线，用前半段和后半段拟，外推差好几倍”；你的 7 个点上差多少？
# %%
N_ALL = np.append(N_FIT, N_TARGET)
L_ALL = np.append(L_FIT, true_loss)
fit_after = fit_powerlaw(N_ALL, L_ALL)
exp_after = fit_after["b"]
exp_shift = exp_after - fit_exponent
f_early = fit_powerlaw(N_FIT[:4], L_FIT[:4])
f_late = fit_powerlaw(N_FIT[-4:], L_FIT[-4:])
exp_early, exp_late = f_early["b"], f_late["b"]
p_early, p_late = float(curve(f_early, N_TARGET)), float(curve(f_late, N_TARGET))
window_factor = float(max(p_early / p_late, p_late / p_early))
print(f"指数：事前 {fit_exponent:+.3f} → 把真值加进去重拟 {exp_after:+.3f}（动了 {exp_shift:+.3f}），重拟后决定系数 {fit_after['r2']:.4f}")
print(f"只用小的 4 个尺寸拟：指数 {exp_early:+.3f}，外推到 w={TARGET_W} 得 {p_early:.5f}（对真值差 {max(p_early / true_loss, true_loss / p_early):.2f} 倍）")
print(f"只用大的 4 个尺寸拟：指数 {exp_late:+.3f}，外推到 w={TARGET_W} 得 {p_late:.5f}（对真值差 {max(p_late / true_loss, true_loss / p_late):.2f} 倍）")
print(f"两段各自外推的结果彼此差 {window_factor:.2f} 倍；整段拟的外推差 {err_factor:.2f} 倍。")
print("所以报一条外推，必须连“用哪一段拟的”一起报。")

# %% [markdown]
# ## 8. 你要写在报告里的四句话
# 照 32.1.9 节的四问，每问一句，用你自己的数回答：
#
# 1. 用哪一段数据拟的？（换一段，外推差几倍——见上一格）
# 2. 外推了多少倍？（外推跨度；不报跨度的外推算漏报）
# 3. 误差是在对数空间量的还是线性空间量的？（你的决定系数与线性相对误差各是多少）
# 4. 这个区间包不包含“规律本身会变”？（你的真值在不在区间里？指数重拟后动了多少？）
#
# **然后写结论：外推对了没有。** 对了，也只说明这一个玩具、这一次；错了，也不是实验坏了。
# %% [markdown]
# ## 9. 这个实验回答不了什么
# * **玩具模型、合成数据、取之不尽的数据。** 损失只受模型尺寸与训练步数限制，真实大模型的规模定律还牵涉数据量、算力分配、
#   数据质量；本实验**不能**说明任何真实规模定律准不准，只说明“一条看上去很稳的幂律往外推”这个动作本身有多靠得住；
# * **一个任务、一个老师、一种网络、一个外推目标、三个种子。** 换一个老师或换一个外推距离，外推误差会变；
#   这是一次抽样，不是统计结论。想知道多稳，改种子或改外推目标再跑一遍；
# * **7 个拟合点，尺寸只跨约两个数量级**；点少、跨度窄，拟出来的指数本身就不稳；
# * **训练步数固定**。尺寸大了，固定步数下可能训不到位，这会让损失偏高，让曲线“拐弯”——
#   这是真实现象，也是 32.1.4 节要说的：它不在任何误差棒里；
# * **“没有拐弯”不等于“不会拐弯”**。这一次外推落在区间里，只说明在这个跨度上规律没来得及变；
# * 用时只用来估算成本，显卡型号不同则不能比；
# * **本章不预测。** 这个实验不能被用来推断任何真实大模型的未来表现。
# %% [markdown]
# ## 回传结果
# %%
train_fit_s, train_target_s = float(t_fit), float(t_target)
wqgpu.submit(n_sizes=len(FIT_W), n_seeds=len(SEEDS), steps=STEPS, target_w=TARGET_W,
             n_fit_min=float(N_FIT.min()), n_fit_max=float(N_FIT.max()), n_target=N_TARGET, span=float(SPAN),
             params_w08=float(N_FIT[0]), loss_w08=loss_mean[8],
             params_w12=float(N_FIT[1]), loss_w12=loss_mean[12],
             params_w16=float(N_FIT[2]), loss_w16=loss_mean[16],
             params_w24=float(N_FIT[3]), loss_w24=loss_mean[24],
             params_w32=float(N_FIT[4]), loss_w32=loss_mean[32],
             params_w48=float(N_FIT[5]), loss_w48=loss_mean[48],
             params_w64=float(N_FIT[6]), loss_w64=loss_mean[64],
             spread_fit=spread_fit,
             fit_exponent=fit_exponent, fit_r2=fit_r2, fit_mean_rel=fit_mean_rel, fit_max_rel=fit_max_rel,
             pred_point=pred_point, pred_lo=pred_lo, pred_hi=pred_hi, band_ratio=band_ratio,
             true_loss=true_loss, true_spread=true_spread,
             pred_over_true=float(pred_over_true), err_factor=err_factor, inside_band=inside_band,
             exp_after=exp_after, exp_shift=exp_shift, exp_early=exp_early, exp_late=exp_late,
             window_factor=window_factor,
             train_fit_s=train_fit_s, train_target_s=train_target_s)
