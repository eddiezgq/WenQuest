# GPU 实验 26.1 的笔记本（百分号格式，构建时转成 .ipynb）
# %% [markdown]
# # GPU 实验 26.1　合成影像分类：按分组验收 + 校准
# 训练是这个实验里最不要紧的一步。训完之后的三件事才是本实验的内容：
#
# 1. **按分组报**——两家医院加一台新设备，三组分别报灵敏度与特异度，**不许平均**；
# 2. **报校准**——可靠性曲线与期望校准误差；温度缩放与 Platt 缩放各试一次，
#    **照实报哪一种有用**（你会撞上“两把尺子给出相反结论”这件事）；
# 3. **按代价比定阈值**，再报该阈值下的三组成绩。
#
# **先把口径说清楚**：
#
# * **本实验全部用合成数据，不下载任何医学数据集。** 两条理由：公开胸片数据集的标签是用文本工具
#   从放射报告里抽出来的，不是逐张读片，拿它来教“按分组验收”会把两种误差混在一起；而且下载量很大。
#   合成数据让**每一组的难度、患病率、样本量都由你自己设**，于是“总体好看、某一组塌掉”这件事
#   能被你亲手造出来，也能被你亲手量出来。
# * **本实验的任何一个数都不能用来说任何真实设备、任何真实医院、任何真实人群的性能。**
# * 场景与教材第 26 章的算例同一套：健康者的隐变量 x ~ N(0,1)，患病者 x ~ N(sep,1)，
#   `sep` 就是这一组的信噪比；影像由 x 生成（第 1 节）。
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
# ## 1. 合成一批“影像”（任务 2）
# 每张图 24×24。图中央一带有一处病灶样的亮斑（位置有抖动），亮斑的强度由隐变量 x 定；
# 另外加上**各组自己的**背景噪声与整体增益——这就是“换一家医院、换一台设备”在本实验里的含义。
#
# **三组的显式假设**（与教材 `_ch26.GROUPS` 相同，噪声与增益是本实验另加的）：
#
# | 组 | 人数 | 患病率 | 信噪比 sep | 噪声 | 增益 |
# |---|---|---|---|---|---|
# | 医院甲 | 6000 | 0.08 | 2.2 | 0.50 | 1.00 |
# | 医院乙 | 3000 | 0.12 | 1.9 | 0.60 | 0.95 |
# | 新设备 | 1000 | 0.10 | 0.85 | 0.90 | 0.80 |
#
# **训练集是被富集过的**：阳性比例拉到 35%（阳性难找就多收阳性，真实项目里很常见），
# 而且 95% 来自两家医院、只有 5% 来自新设备。部署人群按上表的患病率。
# 这两条假设会在第 3、4 节结出两个果子：**某一组塌掉**，以及**概率整体偏高**。
# %%
SIDE = 24
AMP, BASE_SD, JIT = 0.50, 0.05, 3           # 亮斑强度系数、每张片子的整体亮度抖动、亮斑位置抖动
GROUPS = {"hosp_a": {"zh": "医院甲", "n": 6000, "prev": 0.08, "sep": 2.2, "noise": 0.50, "gain": 1.00},
          "hosp_b": {"zh": "医院乙", "n": 3000, "prev": 0.12, "sep": 1.9, "noise": 0.60, "gain": 0.95},
          "newdev": {"zh": "新设备", "n": 1000, "prev": 0.10, "sep": 0.85, "noise": 0.90, "gain": 0.80}}
TRAIN_PREV = 0.35          # 训练集被富集到的阳性比例——**显式假设**
TRAIN_MIX = [0.65, 0.30, 0.05]
N_TRAIN = 24000
COST_RATIO = 20.0          # 漏诊代价 ÷ 误诊代价——**显式假设**，与算例 26.2.1 的中间那一档相同
OVER = 1.6                 # 第 5 节“过度自信”对照组的对数几率放大倍数——**显式假设**

yy, xx = np.mgrid[0:SIDE, 0:SIDE]


def images(x, noise, gain, seed):
    """隐变量 x → 影像。亮斑强度随 x 走；噪声与增益是这一组的性质。"""
    g = np.random.default_rng(seed)
    n = len(x)
    cy = g.integers(SIDE // 2 - JIT, SIDE // 2 + JIT + 1, n)
    cx = g.integers(SIDE // 2 - JIT, SIDE // 2 + JIT + 1, n)
    im = np.empty((n, 1, SIDE, SIDE), dtype=np.float32)
    for i in range(n):
        blob = np.exp(-(((yy - cy[i]) ** 2 + (xx - cx[i]) ** 2) / 8.0))
        base = 0.35 + BASE_SD * g.normal()                 # 每张片子的整体亮度不一样
        im[i, 0] = gain * (base + AMP * x[i] * blob) + noise * g.normal(0.0, 1.0, (SIDE, SIDE))
    return im


def make_group(n, prev, sep, noise, gain, seed):
    g = np.random.default_rng(seed + 7703)
    y = (g.random(n) < prev).astype(np.int64)
    x = g.normal(0.0, 1.0, n) + sep * y
    return images(x, noise, gain, seed + 11), y


def make_train(n, seed):
    """训练集：阳性被富集到 35%，而且 95% 来自两家医院。"""
    g = np.random.default_rng(seed)
    y = (g.random(n) < TRAIN_PREV).astype(np.int64)
    src = g.choice(list(GROUPS), size=n, p=TRAIN_MIX)
    im = np.empty((n, 1, SIDE, SIDE), dtype=np.float32)
    for j, (k, c) in enumerate(GROUPS.items()):
        m = src == k
        if not m.any():
            continue
        xs = g.normal(0.0, 1.0, int(m.sum())) + c["sep"] * y[m]
        im[m] = images(xs, c["noise"], c["gain"], seed + 97 + j)
    return im, y


t0 = time.perf_counter()
X_tr, y_tr = make_train(N_TRAIN, 5)
data = {k: make_group(c["n"], c["prev"], c["sep"], c["noise"], c["gain"], 300 + i * 17)
        for i, (k, c) in enumerate(GROUPS.items())}
n_train = int(len(y_tr))
print(f"训练集 {n_train} 张，阳性 {y_tr.mean():.1%}（**富集过**，不是部署人群的患病率）")
for k, c in GROUPS.items():
    print(f"  {c['zh']}：{len(data[k][1])} 张，阳性 {data[k][1].mean():.2%}，"
          f"信噪比 {c['sep']}，噪声 {c['noise']}，增益 {c['gain']}")
print(f"合成用时 {time.perf_counter() - t0:.1f} 秒")

# %% [markdown]
# ## 2. 训一个小卷积网络（任务 3）
# 两层卷积、全局最大池化、一个线性层——亮斑是局部的，所以池化用最大值而不是平均值。
# 网络很小，几十秒就训完：本实验要量的不是模型多大，是训完之后那三件事。
# 训练用时一并记下来（**只在同一张卡上可比**）。
# %%
def train(epochs=15, bs=256, lr=2e-3, seed=0):
    torch.manual_seed(seed)
    net = torch.nn.Sequential(
        torch.nn.Conv2d(1, 16, 5, padding=2), torch.nn.ReLU(),
        torch.nn.Conv2d(16, 32, 3, padding=1), torch.nn.ReLU(),
        torch.nn.AdaptiveMaxPool2d(1), torch.nn.Flatten(),
        torch.nn.Linear(32, 1)).to(dev)
    opt = torch.optim.Adam(net.parameters(), lr=lr)
    lossf = torch.nn.BCEWithLogitsLoss()
    xt = torch.tensor(X_tr, device=dev)
    yt = torch.tensor(y_tr, device=dev, dtype=torch.float32)
    t1 = time.perf_counter()
    for _ in range(epochs):
        perm = torch.randperm(len(yt), device=dev)
        for i in range(0, len(yt), bs):
            idx = perm[i:i + bs]
            opt.zero_grad()
            loss = lossf(net(xt[idx]).squeeze(1), yt[idx])
            loss.backward()
            opt.step()
    torch.cuda.synchronize()
    return net, time.perf_counter() - t1


net, train_s = train()
train_s = float(train_s)


def predict(im, bs=2048):
    out = []
    with torch.no_grad():
        for i in range(0, len(im), bs):
            z = net(torch.tensor(im[i:i + bs], device=dev)).squeeze(1)
            out.append(torch.sigmoid(z).cpu().numpy())
    return np.concatenate(out).astype(np.float64)


probs = {k: predict(data[k][0]) for k in GROUPS}
labels = {k: data[k][1].astype(np.int64) for k in GROUPS}
p_all = np.concatenate([probs[k] for k in GROUPS])
y_all = np.concatenate([labels[k] for k in GROUPS])
grp_all = np.concatenate([np.full(len(labels[k]), i) for i, k in enumerate(GROUPS)])
print(f"训练用时 {train_s:.1f} 秒；部署人群 {len(y_all)} 人，实际阳性 {y_all.mean():.2%}")
print(f"模型给出的平均概率 {p_all.mean():.3f}——**第一眼就不对**，先记住这个数，第 4 节要用")

# %% [markdown]
# ## 3. 先按分组看一眼（任务 4）
# 这里先用最常见的那个阈值 0.5 看一遍：总体一个数、三组各一个数。
# 要看的不是总体那个数好不好看，是**三组之间差多远**。
#
# **不要把分组成绩平均。** 平均等于按样本量加权，而样本量最小的那一组往往正是出问题的那一组——
# 它在总体数字里几乎没有重量。
# %%
def table(y, p, thr):
    yb = np.asarray(y).astype(bool)
    tb = np.asarray(p) >= thr
    return {"tp": float(np.sum(yb & tb)), "fp": float(np.sum(~yb & tb)),
            "fn": float(np.sum(yb & ~tb)), "tn": float(np.sum(~yb & ~tb))}


def sens_spec(y, p, thr):
    t = table(y, p, thr)
    se = t["tp"] / (t["tp"] + t["fn"]) if t["tp"] + t["fn"] > 0 else float("nan")
    sp = t["tn"] / (t["tn"] + t["fp"]) if t["tn"] + t["fp"] > 0 else float("nan")
    return float(se), float(sp), t


def auc(y, p):
    y = np.asarray(y).astype(int)
    p = np.asarray(p, dtype=float)
    n1, n0 = int((y == 1).sum()), int((y == 0).sum())
    if n1 == 0 or n0 == 0:
        return float("nan")
    order = np.argsort(p, kind="mergesort")
    ranks = np.empty(len(p), dtype=float)
    sp = p[order]
    i = 0
    while i < len(sp):
        j = i
        while j + 1 < len(sp) and sp[j + 1] == sp[i]:
            j += 1
        ranks[order[i:j + 1]] = 0.5 * (i + j) + 1.0
        i = j + 1
    return float((ranks[y == 1].sum() - n1 * (n1 + 1) / 2.0) / (n1 * n0))


print("组别        人数   患病率   灵敏度(0.5)  特异度(0.5)  曲线下面积")
for k, c in GROUPS.items():
    se0, sp0, _ = sens_spec(labels[k], probs[k], 0.5)
    print(f"{c['zh']:<10}{len(labels[k]):7d}{labels[k].mean():9.2%}{se0:12.3f}{sp0:12.3f}"
          f"{auc(labels[k], probs[k]):12.3f}")
se0, sp0, _ = sens_spec(y_all, p_all, 0.5)
print(f"{'总体':<10}{len(y_all):7d}{y_all.mean():9.2%}{se0:12.3f}{sp0:12.3f}"
      f"{auc(y_all, p_all):12.3f}")
print("\n**把三组的数抄下来再往下走。** 总体那一行回答不了“这台新设备上行不行”，"
      "而新设备那一组恰恰是最需要帮手的那一组。")

# %% [markdown]
# ## 4. 校准：模型吐出来的“概率”是不是概率（任务 5）
# **区分度**问的是“高风险的人排在前面吗”（曲线下面积量这个）；
# **校准**问的是“说 0.7 的那一批人里真有七成出事吗”（期望校准误差量这个）。
# 这是两件事，报告里要分别报。
#
# 把部署人群对半分开：前一半当**校准集**，后一半当**测试集**，在校准集上拟两种标定、
# 在测试集上报成绩：
#
# * **温度缩放**：一个参数 T，p ← sigmoid(logit(p)/T)，治得了“整体被拉伸”（过度自信）；
# * **Platt 缩放**：多一个截距，p ← sigmoid(a·logit(p) + c)，还治得了**整体平移**。
#
# 本实验的训练集被富集到 35%，部署人群只有 ~9%，所以毛病里有一半是**平移**——
# 多出来的那个截距治得了，单个温度治不了。**照实报你拿到的数。**
# %%
def logit(p, eps=1e-12):
    p = np.clip(np.asarray(p, dtype=float), eps, 1 - eps)
    return np.log(p / (1 - p))


def sigmoid(z):
    return 1.0 / (1.0 + np.exp(-np.asarray(z, dtype=float)))


def reliability(y, p, n_bins=10):
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    idx = np.clip(np.digitize(p, edges[1:-1], right=False), 0, n_bins - 1)
    conf, frac, cnt = np.full(n_bins, np.nan), np.full(n_bins, np.nan), np.zeros(n_bins)
    for b in range(n_bins):
        m = idx == b
        cnt[b] = float(m.sum())
        if cnt[b] > 0:
            conf[b] = float(np.mean(np.asarray(p)[m]))
            frac[b] = float(np.mean(np.asarray(y)[m]))
    return conf, frac, cnt


def ece(y, p, n_bins=10):
    conf, frac, cnt = reliability(y, p, n_bins)
    m = cnt > 0
    return float(np.sum(cnt[m] / cnt.sum() * np.abs(frac[m] - conf[m])))


def nll(y, p):
    p = np.clip(np.asarray(p, dtype=float), 1e-12, 1 - 1e-12)
    y = np.asarray(y, dtype=float)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def fit_temperature(y, p):
    z = logit(p)
    best_t, best = 1.0, float("inf")
    for t in np.linspace(0.2, 8.0, 2000):
        loss = nll(y, sigmoid(z / t))
        if loss < best:
            best, best_t = loss, float(t)
    return best_t


def fit_platt(y, p, steps=3000, lr=0.5):
    z = logit(p)
    y = np.asarray(y, dtype=float)
    a, c = 1.0, 0.0
    for _ in range(steps):
        q = sigmoid(a * z + c)
        g = q - y
        a -= lr * float(np.mean(g * z))
        c -= lr * float(np.mean(g))
    return float(a), float(c)


rs = np.random.default_rng(909)
perm = rs.permutation(len(y_all))
half = len(y_all) // 2
cal_i, tst_i = perm[:half], perm[half:]
y_cal, p_cal_in = y_all[cal_i], p_all[cal_i]
y_ts, p_ts = y_all[tst_i], p_all[tst_i]
grp_ts = grp_all[tst_i]

ece_raw, nll_raw, auc_raw = ece(y_ts, p_ts), nll(y_ts, p_ts), auc(y_ts, p_ts)
T = fit_temperature(y_cal, p_cal_in)
p_temp = sigmoid(logit(p_ts) / T)
ece_temp, nll_temp, auc_temp = ece(y_ts, p_temp), nll(y_ts, p_temp), auc(y_ts, p_temp)
A, C = fit_platt(y_cal, p_cal_in)
p_platt = sigmoid(A * logit(p_ts) + C)
ece_platt, nll_platt, auc_cal = ece(y_ts, p_platt), nll(y_ts, p_platt), auc(y_ts, p_platt)
ece_temp_change_pct = (ece_temp / ece_raw - 1) * 100

print(f"测试集 {len(y_ts)} 人，实际阳性 {y_ts.mean():.3%}，模型平均概率 {p_ts.mean():.3f}")
print(f"校准前　　：期望校准误差 {ece_raw:.4f}　负对数似然 {nll_raw:.4f}　曲线下面积 {auc_raw:.4f}")
print(f"温度缩放  ：T = {T:.3f}　期望校准误差 {ece_temp:.4f}（{ece_temp_change_pct:+.0f}%）"
      f"　负对数似然 {nll_temp:.4f}　曲线下面积 {auc_temp:.4f}")
print(f"Platt 缩放：a = {A:.3f}, c = {C:.3f}　期望校准误差 {ece_platt:.4f}"
      f"　负对数似然 {nll_platt:.4f}　曲线下面积 {auc_cal:.4f}")
print(f"Platt 比温度缩放好 {ece_temp / max(ece_platt, 1e-12):.1f} 倍（按期望校准误差）——"
      f"**多出来的那个截距治的就是平移**")
print("可靠性曲线（测试集，10 箱；只打印样本数 ≥ 30 的箱）：")
print("箱        样本数   校准前 平均预测/实际   Platt 后 平均预测/实际")
c0, f0, nb0 = reliability(y_ts, p_ts)
c1, f1, nb1 = reliability(y_ts, p_platt)
for b in range(10):
    if nb0[b] < 30 and nb1[b] < 30:
        continue
    print(f"{b / 10:.1f}–{(b + 1) / 10:.1f}{nb0[b]:9.0f}{c0[b]:14.3f} /{f0[b]:7.3f}"
          f"{c1[b]:17.3f} /{f1[b]:7.3f}")
print("\n**曲线下面积几乎没动**：标定是单调变换，一个人的名次都没改。"
      "所以“曲线下面积 0.9x”这句话，对“说 0.7 的那批人里有没有七成出事”完全不置一词。")

# %% [markdown]
# ## 5. 两把尺子会打架（任务 6）
# 上一节里温度缩放是帮了忙还是帮了倒忙，取决于你这一次训出来的模型有多**过度自信**。
# 为了让这件事一定看得见，这里做一个**对照**：把同一个模型的对数几率乘以 1.6
# （**显式假设**：模拟一个训练到过拟合、说话过头的模型，其余一切不变），再做一次温度缩放。
#
# 你会看到：**负对数似然降了，期望校准误差却变差了**。两把尺子给出相反的结论——
# 这不是 bug，这是要讲的东西：选哪把尺子，取决于你拿这个概率去做什么。
# 要按代价比定阈值，看的是期望校准误差那一把。
# %%
p_over_cal = sigmoid(OVER * logit(p_cal_in))
p_over = sigmoid(OVER * logit(p_ts))
T_over = fit_temperature(y_cal, p_over_cal)
p_over_temp = sigmoid(logit(p_over) / T_over)
ece_over_raw, ece_over_temp = ece(y_ts, p_over), ece(y_ts, p_over_temp)
nll_over_raw, nll_over_temp = nll(y_ts, p_over), nll(y_ts, p_over_temp)
over_ece_change_pct = (ece_over_temp / ece_over_raw - 1) * 100
over_nll_change_pct = (nll_over_temp / nll_over_raw - 1) * 100
print(f"过度自信的对照（对数几率 ×{OVER}）：拟出 T = {T_over:.3f}")
print(f"  期望校准误差 {ece_over_raw:.4f} → {ece_over_temp:.4f}（{over_ece_change_pct:+.0f}%）")
print(f"  负对数似然　 {nll_over_raw:.4f} → {nll_over_temp:.4f}（{over_nll_change_pct:+.0f}%）")
if over_ece_change_pct > 0 and over_nll_change_pct < 0:
    print("**两把尺子相反**：按负对数似然，温度缩放“有用”；按期望校准误差，它把事情弄得更糟。"
          "温度只有一个参数，它治拉伸、不治平移；这个对照里两种毛病都有。")
else:
    print("这一次两把尺子没有打架。把你拿到的两个数照实写进报告，并说明你这一次的毛病里"
          "“拉伸”与“平移”各占多少——结论与书中不同不是错，隐瞒才是。")
print("**报告里两把尺子都要写，并写明你按哪一把下的结论。**")

# %% [markdown]
# ## 6. 按代价比定阈值，再报三组成绩（任务 7）
# 代价比取 20:1（漏诊比误诊贵二十倍，**显式假设**）。概率校准得好时，成本最优阈值的闭式解是
# 误诊代价/(漏诊代价+误诊代价) = 1/21 ≈ 0.0476。这里不照抄这个数，而是在**校准集**上
# 扫一遍阈值、取总代价最小的那一个（用 Platt 校准过的概率），再把它用到测试集的三组上。
#
# **三组分开报，不要平均。** 最后算一个数：总体灵敏度减去最差那一组的灵敏度——
# 这就是“只报总体”会藏起来的东西。
# %%
p_cal_platt = sigmoid(A * logit(p_cal_in) + C)
grid = np.linspace(0.002, 0.6, 600)
costs = []
for t in grid:
    tb = table(y_cal, p_cal_platt, float(t))
    costs.append(COST_RATIO * tb["fn"] + tb["fp"])
thr_used = float(grid[int(np.argmin(costs))])
print(f"代价比 {COST_RATIO:.0f}:1　校准集上扫出来的阈值 {thr_used:.4f}"
      f"（闭式解 {1 / (1 + COST_RATIO):.4f}）")

keys = list(GROUPS)
se, spv = {}, {}
print("\n组别        测试集人数   阳性   灵敏度   特异度   漏诊/误诊（人）")
for i, k in enumerate(keys):
    m = grp_ts == i
    s, q, tb = sens_spec(y_ts[m], p_platt[m], thr_used)
    se[k], spv[k] = s, q
    print(f"{GROUPS[k]['zh']:<10}{int(m.sum()):10d}{y_ts[m].mean():9.2%}{s:9.3f}{q:9.3f}"
          f"{tb['fn']:10.0f}/{tb['fp']:.0f}")
sens_all, spec_all, _ = sens_spec(y_ts, p_platt, thr_used)
worst = min(keys, key=lambda k: se[k])
worst_sp = min(keys, key=lambda k: spv[k])
sens_gap = float(sens_all - se[worst])
spec_gap = float(spec_all - spv[worst_sp])
print(f"{'总体':<10}{len(y_ts):10d}{y_ts.mean():9.2%}{sens_all:9.3f}{spec_all:9.3f}")
print(f"\n**灵敏度**：总体 {sens_all:.3f}，最差的一组（{GROUPS[worst]['zh']}）{se[worst]:.3f}，"
      f"差 {sens_gap:.3f}")
print(f"**特异度**：总体 {spec_all:.3f}，最差的一组（{GROUPS[worst_sp]['zh']}）{spv[worst_sp]:.3f}，"
      f"差 {spec_gap:.3f}")
print("**两列都要分组报。** 阈值定得低（漏诊贵），三组的灵敏度会被一起抬上去、看着差不多，"
      "塌方就从灵敏度那一列挪到特异度那一列去了——第 3 节在阈值 0.5 上看到的那条沟还在，"
      "只是换了一列。只报一列的验收表，换个阈值就会得出相反的结论。")
print("报告里写三行，不要写一行平均值；并写明阈值、代价比与各组的患病率。")
sens_a, spec_a = se["hosp_a"], spv["hosp_a"]
sens_b, spec_b = se["hosp_b"], spv["hosp_b"]
sens_dev, spec_dev = se["newdev"], spv["newdev"]

# %% [markdown]
# ## 回传结果
# %%
wqgpu.submit(n_train=n_train, train_s=train_s, thr_used=thr_used,
             sens_a=sens_a, spec_a=spec_a, sens_b=sens_b, spec_b=spec_b,
             sens_dev=sens_dev, spec_dev=spec_dev,
             sens_all=float(sens_all), spec_all=float(spec_all),
             sens_gap=sens_gap, spec_gap=spec_gap,
             ece_raw=float(ece_raw), ece_temp=float(ece_temp), ece_platt=float(ece_platt),
             ece_temp_change_pct=float(ece_temp_change_pct),
             nll_raw=float(nll_raw), nll_temp=float(nll_temp),
             auc_raw=float(auc_raw), auc_cal=float(auc_cal),
             over_ece_change_pct=float(over_ece_change_pct),
             over_nll_change_pct=float(over_nll_change_pct))
