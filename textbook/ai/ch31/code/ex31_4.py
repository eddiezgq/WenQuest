"""算例 31.4.1：隐私——加噪要花多少钱，不加噪会漏什么（31.4 节）。

三件事：

  1. **模型记住了谁，是看得出来的**：最朴素的成员推断（训练集上的损失更低），
     在**过拟合**的模型上成功率明显高于瞎猜，在不过拟合的模型上几乎看不出来。
     所以"要不要担心"取决于**泛化差距**，不取决于模型叫什么名字。
  2. **差分隐私要花多少钱**：逐样本裁剪 + 加噪，噪声从 0 开到大，精度怎么掉。
     本算例**不自己算 ε**（严格的隐私会计要按官方口径，资料卡里记了定义），
     只报"加了多少噪声、精度掉多少"。
  3. **联邦学习不等于隐私**：批大小为 1 时，从第一层的梯度里**一次除法**就能把原始样本解出来。
     前提条件必须连着报，否则这条结论会被夸大。
"""
import numpy as np

from _ch31 import (MLP, accuracy, dp_sgd_logistic, invert_gradient,
                   logistic_prob, make_images, membership_inference,
                   per_sample_loss)
from bookout import out

SEED = 0
v = {}

# ================================================================ 一、成员推断
print("【一、模型记住了谁，看得出来吗】")
print("同一个任务，只改训练集大小与训练轮数，看成员推断的成功率怎么变。")
print("\n训练集   训练轮数   训练精度   测试精度   泛化差距   成员推断曲线下面积   最佳准确率")
settings = ((300, 200), (800, 120), (3000, 40))
NOISE_MI = 0.60
for n_tr, ep in settings:
    im = make_images(SEED, n=n_tr + 1500, noise=NOISE_MI)
    Xtr, ytr = im["X"][:n_tr], im["y"][:n_tr]
    Xte, yte = im["X"][n_tr:], im["y"][n_tr:]
    m = MLP(seed=SEED)
    m.fit(Xtr, ytr, epochs=ep, seed=SEED)
    atr, ate = accuracy(m, Xtr, ytr), accuracy(m, Xte, yte)
    mi = membership_inference(per_sample_loss(m, Xtr, ytr),
                              per_sample_loss(m, Xte, yte))
    tag = f"{n_tr}"
    v[f"mi_train_acc_{tag}"] = atr
    v[f"mi_test_acc_{tag}"] = ate
    v[f"mi_gap_{tag}"] = atr - ate
    v[f"mi_auc_{tag}"] = mi["auc"]
    v[f"mi_acc_{tag}"] = mi["best_acc"]
    print(f"{n_tr:6d}{ep:10d}{atr:11.3f}{ate:11.3f}{atr - ate:11.3f}"
          f"{mi['auc']:20.3f}{mi['best_acc']:13.3f}")

v["mi_noise"] = NOISE_MI
v["mi_auc_small"] = v["mi_auc_300"]
v["mi_auc_large"] = v["mi_auc_3000"]
v["mi_gap_small"] = v["mi_gap_300"]
v["mi_gap_large"] = v["mi_gap_3000"]
print(f"\n泛化差距从 {v['mi_gap_small']:.3f} 降到 {v['mi_gap_large']:.3f}，"
      f"成员推断的曲线下面积就从 {v['mi_auc_small']:.3f} 降到 {v['mi_auc_large']:.3f}"
      f"（0.5 是瞎猜）。")
print("  **结论的方向要说准**：隐私风险跟着**过拟合**走。"
      "“我们的模型没有存储任何训练数据”这句话，不构成任何保证——"
      "权重里存没存，要用攻击去量，不是靠声明。")
assert v["mi_auc_small"] > v["mi_auc_large"], "过拟合越重，成员推断应当越容易"

# ---------- 被输出推翻的一条
print("\n【一条要当心的报法】")
v["mi_acc_small"] = v["mi_acc_300"]
v["mi_base_rate_300"] = 300 / (300 + 1500)
print(f"**“最佳准确率 {v['mi_acc_small']:.3f}”这个数是唬人的**："
      f"这一档里成员只占 {v['mi_base_rate_300']:.1%}，"
      f"一律答“不是成员”就有 {1 - v['mi_base_rate_300']:.1%} 的准确率。"
      f"**在不平衡的攻防设定里报准确率，和第 27 章报欺诈检测的准确率是同一个毛病。**")
print(f"  真正该看的是曲线下面积：最过拟合那一档 {v['mi_auc_small']:.3f}，"
      f"确实明显高于瞎猜的 0.5，但它离“认得出每一个人”还很远——"
      f"**攻击能做到什么程度，要按这个数说，不按准确率说**。")

# ================================================================ 二、差分隐私的代价
print("\n【二、差分隐私：噪声开多大，精度掉多少】")
print("任务简化成二分类（“横条”对其余三类），模型是逻辑回归，"
      "训练用逐样本裁剪 + 加噪的梯度下降。")
im = make_images(SEED, n=6000, noise=0.45)
Xb = im["X"]
yb = (im["y"] == 0).astype(float)
ntr = 4500
Xtr, ytr, Xte, yte = Xb[:ntr], yb[:ntr], Xb[ntr:], yb[ntr:]
CLIP = 1.0
SIGMAS = (0.0, 1.0, 4.0, 16.0, 64.0)
SIZES = (4500, 1000)
BATCHES = {4500: 64, 1000: 32}
v["dp_clip"] = CLIP
v["dp_sizes"] = list(SIZES)
v["dp_sigmas"] = list(SIGMAS)
v["dp_pos_rate"] = float(ytr.mean())
print("\n训练集   批大小" + "".join(f"   σ={s:<6.0f}" for s in SIGMAS))
for n in SIZES:
    b = BATCHES[n]
    accs = []
    for s in SIGMAS:
        w = dp_sgd_logistic(Xb[:n], yb[:n], sigma=s, clip=CLIP, batch=b, seed=SEED)
        p = logistic_prob(Xte, w)
        acc = float(((p >= 0.5) == (yte > 0.5)).mean())
        accs.append(acc)
        v[f"dp_acc_n{n}_s{int(round(s)):03d}"] = acc
    v[f"dp_drop_n{n}"] = accs[0] - accs[-1]
    v[f"dp_drop_n{n}_s4"] = accs[0] - accs[2]
    print(f"{n:6d}{b:9d}" + "".join(f"{a:11.3f}" for a in accs))

v["dp_drop_big_s4"] = v["dp_drop_n4500_s4"]
v["dp_drop_small_s4"] = v["dp_drop_n1000_s4"]
print(f"\n**同样的噪声，数据少的那一边贵得多**：σ = 4 时，"
      f"{SIZES[0]} 条训练数据只掉 {v['dp_drop_big_s4']:.3f}，"
      f"{SIZES[1]} 条掉 {v['dp_drop_small_s4']:.3f}。")
print("  道理在于噪声是加在**一批梯度的和**上的：批越大、数据越多，"
      "同一份噪声被摊得越薄。**所以隐私保护的代价不是固定的，它跟数据量走**——"
      "数据越多，买同样的隐私越便宜。这一条对“小机构要不要上差分隐私”是决定性的。")
print(f"曲线的形状：σ 小的时候几乎白送，大到一定程度断崖"
      f"（{SIZES[0]} 条那一行从 σ=0 到 σ={SIGMAS[-1]:.0f} 掉了 "
      f"{v['dp_drop_n4500']:.3f}）。")
print("  **本书不把 σ 换算成 ε**：严格的隐私会计要按官方定义的口径走"
      "（采样率、迭代次数、会计方法都要交代），随手给一个 ε 比不给更糟。"
      "资料卡里记了定义，这里只报噪声与精度的关系。")
assert v["dp_drop_small_s4"] > v["dp_drop_big_s4"], \
    "数据少的时候同样的噪声应当更贵——这是本节的要害"
assert v["dp_drop_n4500"] > 0.15, "噪声开到最大应当出现明显的断崖"

# ================================================================ 三、梯度反演
print("\n【三、联邦学习不等于隐私：从梯度里把样本解出来】")
im2 = make_images(SEED + 3, n=200, noise=0.3)
model = MLP(seed=SEED)
model.fit(im2["X"], im2["y"], epochs=10, seed=SEED)

idx = 7
x1 = im2["X"][idx:idx + 1]
y1 = im2["y"][idx:idx + 1]
_, grads = model.loss_grads(x1, y1)
rec = invert_gradient(model, grads[0], grads[1])
err = float(np.linalg.norm(rec - x1[0]) / np.linalg.norm(x1[0]))
v["invert_rel_err_b1"] = err
v["invert_pixels"] = int(x1.size)
print(f"批大小 1、拿到未经聚合的梯度：恢复出来的图与原图的相对误差 {err:.2e}"
      f"（{v['invert_pixels']} 个像素，**逐像素一致**）。")
print("  原理一行：第一层权重的梯度是 x ⊗ dA、偏置的梯度是 dA，"
      "所以 x = dW₁[:, j] / db₁[j]。**一次除法，原始样本就出来了。**")
assert err < 1e-6, "批大小为 1 时应当能精确恢复——这是本节的要害"

print("\n前提条件一变，这条路还走不走得通：")
print("  批大小   能否精确恢复   恢复图与原图的相对误差")
for nb in (1, 2, 4, 8):
    xb = im2["X"][:nb]
    yy = im2["y"][:nb]
    _, gr = model.loss_grads(xb, yy)
    r = invert_gradient(model, gr[0], gr[1])
    e = float(np.linalg.norm(r - xb[0]) / np.linalg.norm(xb[0]))
    v[f"invert_rel_err_batch{nb}"] = e
    print(f"{nb:8d}{'是' if e < 1e-6 else '否':>12}{e:24.3f}")
v["invert_err_batch8"] = v["invert_rel_err_batch8"]

# 裁剪 + 加噪之后还能不能解
rng = np.random.default_rng(SEED + 99)
for sigma in (0.0, 0.01, 0.1):
    gW = grads[0].copy()
    gb = grads[1].copy()
    nrm = float(np.sqrt((gW ** 2).sum() + (gb ** 2).sum()))
    scale = min(1.0, CLIP / max(nrm, 1e-12))
    gW, gb = gW * scale, gb * scale
    if sigma > 0:
        gW = gW + rng.normal(0, sigma * CLIP, gW.shape)
        gb = gb + rng.normal(0, sigma * CLIP, gb.shape)
    r = invert_gradient(model, gW, gb)
    e = float(np.linalg.norm(r - x1[0]) / np.linalg.norm(x1[0]))
    v[f"invert_err_sigma_{int(round(sigma * 100)):03d}"] = e
    print(f"  裁剪后再加噪 σ = {sigma:.2f}：相对误差 {e:.3f}")
print("  **只裁剪不加噪，这条路照样通**（裁剪只是等比缩放，除法把它约掉了）；"
      "噪声一上才开始失真。这正是差分隐私里**裁剪与加噪必须成对出现**的原因。")

print("\n**这个算例回答不了什么**：模型只有两层、样本只有 64 个像素；"
      "真实联邦学习会聚合很多个样本、很多轮更新，恢复要难得多（也有专门的方法去做）；"
      "本算例没有算任何 ε，也没有评估任何真实系统的隐私风险。")

out(**v)
