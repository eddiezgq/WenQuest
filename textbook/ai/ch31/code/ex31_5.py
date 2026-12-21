"""算例 31.5.1：解释靠得住吗（31.5 节）。第 26 章那条账在这里收口。

两个检验，都不看"解释得像不像人话"，只问它**对不对得上模型**：

  1. **参数随机化检验**：把模型的参数打烂，解释应当跟着变成另一副样子。
     如果几乎不变，那它解释的是**图像本身**，不是模型。第 26 章 26.7 节提过这件事，
     这里把它做全：按层逐级随机化，看相似度怎么掉。
  2. **稳定性检验**：同一个样本、同一个模型，只换一个随机种子，
     局部代理解释（LIME 那一套的骨架）给出的结果差多少。

要害一句：**解释是一个模型的输出，它自己也要被检验**，
而检验的办法不是"看着合不合理"——合不合理恰恰是最容易被骗的那一关。
"""
import numpy as np

from _ch31 import (MLP, accuracy, lime_like, make_images, randomize_weights,
                   rank_corr, saliency)
from bookout import out

SEED = 0
N = 5000
N_TR = 4000
N_SHOW = 60              # 参与统计的样本数

im = make_images(SEED, n=N, noise=0.30)
Xtr, ytr = im["X"][:N_TR], im["y"][:N_TR]
Xte, yte = im["X"][N_TR:], im["y"][N_TR:]
model = MLP(seed=SEED)
model.fit(Xtr, ytr, epochs=25, seed=SEED)

v = {"n_train": N_TR, "n_eval": N_SHOW, "img": im["img"],
     "clean_acc": accuracy(model, Xte, yte)}
print(f"玩具任务：{v['img']}×{v['img']} 四类图形，两层网络，测试精度 {v['clean_acc']:.3f}。")

Xs, ys = Xte[:N_SHOW], yte[:N_SHOW]


def four_maps(m, X, y):
    """四种显著图：原始梯度（带符号）、梯度的绝对值、梯度×输入、|梯度×输入|。

    **最后一种是转述里最容易出事的那个**：它乘了输入，图里天然带着输入本身的轮廓；
    再取绝对值，正负抵消那一层也没了，剩下的几乎就是输入的形状——
    模型被打烂之后，这层轮廓还在。
    """
    g = m.input_grad(X, y)
    return {"raw": g, "abs": np.abs(g), "gxi": g * X, "absgxi": np.abs(g * X)}


M0 = four_maps(model, Xs, ys)
KINDS = ("raw", "abs", "gxi", "absgxi")

# ================================================================ 一、参数随机化检验
print("\n【一、把模型打烂，解释跟着变吗】")
print("四种显著图并排。秩相关越接近 0，说明解释跟着模型一起变了（**通过检验**）；")
print("越接近 1，说明模型都打烂了解释还是老样子（**没通过**）。")
print("\n随机化的层            原始梯度   梯度绝对值   梯度×输入   |梯度×输入|   打烂后的精度")
cases = (("只随机化输出层", ("W2", "b2")),
         ("只随机化隐层", ("W1", "b1")),
         ("两层都随机化", ("W1", "b1", "W2", "b2")))
for name, layers in cases:
    m2 = randomize_weights(model, seed=SEED, layers=layers)
    M1 = four_maps(m2, Xs, ys)
    acc = accuracy(m2, Xte, yte)
    key = {"只随机化输出层": "out", "只随机化隐层": "hid", "两层都随机化": "all"}[name]
    vals = {}
    for kind in KINDS:
        vals[kind] = float(np.mean([rank_corr(M0[kind][i], M1[kind][i])
                                    for i in range(N_SHOW)]))
        v[f"corr_{kind}_{key}"] = vals[kind]
    v[f"acc_after_{key}"] = acc
    print(f"{name:<22}{vals['raw']:10.3f}{vals['abs']:13.3f}"
          f"{vals['gxi']:12.3f}{vals['absgxi']:14.3f}{acc:14.3f}")

v["acc_random_guess"] = 1.0 / im["n_class"]
print(f"\n（四类任务，瞎猜的精度是 {v['acc_random_guess']:.3f}；"
      f"两层都随机化之后模型已经和瞎猜差不多。）")

v["corr_gap_absgxi_vs_raw"] = v["corr_absgxi_all"] - v["corr_raw_all"]
# 这几种图各自与**输入本身**有多像：失效的那种，其实画的就是输入
v["input_corr_abs"] = float(np.mean([rank_corr(M0["abs"][i], Xs[i])
                                     for i in range(N_SHOW)]))
v["input_corr_absgxi"] = float(np.mean([rank_corr(M0["absgxi"][i], Xs[i])
                                        for i in range(N_SHOW)]))
print("\n**这一节与第 26 章的结论不一样，这件事本身就是结论**：")
print(f"第 26 章在一个卷积网络 + 病灶图像的玩具上，**两种显著图都没通过**清醒检查"
      f"（那里的两种图都取了绝对值）。本章这个两层网络 + 几何图形的玩具上，"
      f"原始梯度 {v['corr_raw_all']:+.3f}、梯度绝对值 {v['corr_abs_all']:+.3f} "
      f"都在 0 附近，**通过了**。")
print(f"真正没通过的只有 |梯度×输入|：{v['corr_absgxi_all']:+.3f}，几乎没变。"
      f"它与**输入本身**的秩相关是 {v['input_corr_absgxi']:.3f}"
      f"（梯度绝对值只有 {v['input_corr_abs']:.3f}）——**它画的其实是输入的形状**。")
print(f"而且坏就坏在“取绝对值”这一步：不取绝对值的梯度×输入，秩相关只有 "
      f"{v['corr_gxi_all']:+.3f}，是通过的；一取绝对值就跳到 "
      f"{v['corr_absgxi_all']:+.3f}。")
print("  把两章放在一起，该记住的不是“显著图不可信”，而是：")
print("  **这类检验的结果，同时取决于模型结构、显著图怎么算、相似度拿什么量。**")
print("  所以引用“显著图通不过清醒检查”这句话时，必须连这三样一起说；"
      "只说结论不说口径，两章的数就会被当成互相矛盾——其实它们量的根本不是同一件事。")
assert v["corr_raw_all"] < 0.3, "本玩具上原始梯度应当通过检验"
assert v["corr_absgxi_all"] > 0.6, "|梯度×输入| 应当明显赖着不变——这是本节的要害"
assert v["input_corr_absgxi"] > v["input_corr_abs"] + 0.3, \
    "失效的那种图应当与输入本身高度相似"

# ================================================================ 二、稳定性检验
print("\n【二、同一个样本、同一个模型，只换一个随机种子】")
print("样本号   两次解释的秩相关   前 8 个重要像素里重合几个")
pairs = []
for i in range(10):
    x = Xs[i]
    a = lime_like(model, x, seed=SEED + 100 + i)
    b = lime_like(model, x, seed=SEED + 900 + i)
    rc = rank_corr(a, b)
    top_a = set(np.argsort(-np.abs(a))[:8].tolist())
    top_b = set(np.argsort(-np.abs(b))[:8].tolist())
    ov = len(top_a & top_b)
    pairs.append((rc, ov))
    if i < 5:
        print(f"{i:6d}{rc:19.3f}{ov:24d}")
arr = np.array(pairs)
v["lime_rank_corr_mean"] = float(arr[:, 0].mean())
v["lime_rank_corr_min"] = float(arr[:, 0].min())
v["lime_top8_overlap_mean"] = float(arr[:, 1].mean())
v["lime_n_pairs"] = int(arr.shape[0])
print(f"\n{v['lime_n_pairs']} 个样本平均：秩相关 {v['lime_rank_corr_mean']:.3f}"
      f"（最差 {v['lime_rank_corr_min']:.3f}），"
      f"前 8 个重要像素平均重合 {v['lime_top8_overlap_mean']:.1f} 个。")

# 采样数加大能不能稳住
print("\n采样数   两次解释的秩相关   前 8 个像素重合")
for ns in (100, 400, 1600):
    rcs, ovs = [], []
    for i in range(6):
        a = lime_like(model, Xs[i], n_samples=ns, seed=SEED + 11 + i)
        b = lime_like(model, Xs[i], n_samples=ns, seed=SEED + 77 + i)
        rcs.append(rank_corr(a, b))
        ovs.append(len(set(np.argsort(-np.abs(a))[:8].tolist())
                       & set(np.argsort(-np.abs(b))[:8].tolist())))
    v[f"lime_corr_ns{ns}"] = float(np.mean(rcs))
    v[f"lime_overlap_ns{ns}"] = float(np.mean(ovs))
    print(f"{ns:6d}{np.mean(rcs):19.3f}{np.mean(ovs):18.1f}")

v["lime_corr_gain"] = v["lime_corr_ns1600"] - v["lime_corr_ns100"]
print(f"\n采样数从 100 加到 1600，秩相关只涨 {v['lime_corr_gain']:.3f}——"
      f"**不稳定不是采样少，是这套解释本身就带随机**。"
      f"要用它，就得报“跑了几次、每次差多少”，像报实验误差一样。")

print("\n**这个算例回答不了什么**：它只检验了两种解释方法、一个玩具模型；"
      "没有回答“哪种解释方法最好”（这取决于要解释什么）；"
      "更没有回答“解释给谁看”——给工程师看的解释和给被决定的人看的解释不是一回事，"
      "后者在很多法域是有要求的，那是治理问题，不是算法问题。")

out(**v)
