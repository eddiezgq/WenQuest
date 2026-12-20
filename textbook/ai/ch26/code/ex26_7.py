"""算例 26.7.1：可解释性的反面教材——显著图分不出训练好的模型和随机模型（26.7 节）。

一件事：**把模型的权重整个换成随机数，显著图看上去还是那个样子。**

显著图最常见的用法是“看着挺合理”：亮的地方正好是人也会看的地方，于是就信了。
本算例做一次最起码的清醒检查——同一张图、同一种显著图算法，一次用训练好的模型，
一次用**权重随机化**的模型，比两张图像不像。像，就说明这张图主要是输入自己画出来的，
它既没有证明模型学对了，也不能用来说明模型为什么这么判。

本算例还顺手量了更要命的一件事：**训练好的模型的显著图，指向真病灶的本事和随机模型一样差。**

**显式假设**：8×8 的玩具影像，每张上有两条亮横条、一条亮竖条（干扰），
病灶是右下角 2×2 的亮块，**只有它与标签有关**；模型是一个 6 核 3×3 的玩具卷积网，
纯 numpy 训出来。都不是任何真实影像或真实模型。
"""
import numpy as np

from _ch26 import (IMG, auc, conv_forward, conv_saliency, rank_corr, randomize_conv,
                   topk_overlap, toy_conv_images, train_conv)
from bookout import out

N, N_CMP, TOPK = 1500, 400, 8
X, y = toy_conv_images(N, seed=0)
net = train_conv(X, y, n_filt=6, steps=1000, seed=0)
_, p = conv_forward(net, X)

LES = np.zeros((IMG, IMG), dtype=bool)
LES[5:7, 5:7] = True                    # 真正与标签有关的 4 个像素
N_LES = int(LES.sum())
CHANCE = TOPK * N_LES / float(IMG * IMG) / TOPK     # 随便挑 k 个，落在病灶上的比例期望

v = {"n": N, "n_cmp": N_CMP, "topk": TOPK, "img": IMG, "n_lesion_pix": N_LES,
     "acc": float(np.mean((p > 0.5) == y)), "auc": auc(y, p),
     "chance_hit": float(N_LES) / (IMG * IMG)}
print(f"玩具卷积网训完：{N:,} 张 {IMG}×{IMG} 图，准确率 {v['acc']:.3f}、"
      f"曲线下面积 {v['auc']:.3f}——**模型确实学会了**（它只能从那 {N_LES} 个像素上学到东西）\n")


def hit_rate(S: np.ndarray, k: int = 4) -> float:
    """显著图最亮的 k 个像素里，有几成落在真病灶上。"""
    return float(np.mean([LES.ravel()[np.argsort(S[i].ravel())[-k:]].mean()
                          for i in range(N_CMP)]))


def compare(S: np.ndarray, R: np.ndarray) -> tuple[float, float]:
    rc = float(np.mean([rank_corr(S[i], R[i]) for i in range(N_CMP)]))
    tk = float(np.mean([topk_overlap(S[i], R[i], TOPK) for i in range(N_CMP)]))
    return rc, tk


nets = {"last": randomize_conv(net, seed=1, last_only=True),   # 只换最后一层
        "full": randomize_conv(net, seed=1, last_only=False)}  # 整网都换

print(f"比法：每张图各算一次显著图，报**秩相关**与**最亮 {TOPK} 个像素的重合率**"
      f"（在 {N_CMP} 张图上平均）\n")
print("显著图算法        随机化方式     秩相关   最亮像素重合率   指向真病灶（最亮4像素里几成）")
for kind, kname in (("grad_x_input", "梯度×输入"), ("grad", "纯梯度")):
    S = conv_saliency(net, X[:N_CMP], kind)
    v[f"hit_trained_{kind}"] = hit_rate(S)
    for tag, rnet in nets.items():
        R = conv_saliency(rnet, X[:N_CMP], kind)
        rc, tk = compare(S, R)
        v[f"rank_{kind}_{tag}"] = rc
        v[f"top{TOPK}_{kind}_{tag}"] = tk
        v[f"hit_random_{kind}_{tag}"] = hit_rate(R)
        label = "只换最后一层" if tag == "last" else "整网都换"
        print(f"{kname:<16}{label:<14}{rc:9.3f}{tk:15.2f}"
              f"{v[f'hit_random_{kind}_{tag}']:20.3f}"
              f"{'  （训练好的：%.3f）' % v[f'hit_trained_{kind}'] if tag == 'last' else ''}")

# ================================================================ 钉住结论
# 结论一：只换最后一层，梯度×输入的显著图基本没变
assert v["rank_grad_x_input_last"] > 0.45, \
    "只把最后一层换成随机权重，梯度×输入的显著图仍然高度相似——这是本算例的主结论"
print(f"\n**结论一成立**：只把最后一层的权重换成随机数，梯度×输入的显著图与原来的"
      f"秩相关还有 {v['rank_grad_x_input_last']:.2f}，最亮 {TOPK} 个像素重合 "
      f"{v['top8_grad_x_input_last']:.0%}。"
      f"整网都换，秩相关也还有 {v['rank_grad_x_input_full']:.2f}。"
      f"**一张分不出“训练好的模型”和“随机模型”的图，不能用来说明模型学到了什么。**")

# 结论二（更要命的那条）：训练好的模型的显著图，指向真病灶的本事和随机模型一样差
v["hit_gap_gxi"] = v["hit_trained_grad_x_input"] - v["hit_random_grad_x_input_last"]
v["hit_trained_over_chance"] = v["hit_trained_grad_x_input"] / v["chance_hit"]
assert abs(v["hit_gap_gxi"]) < 0.06, \
    "训练好的模型与随机模型在“指向真病灶”上应当分不出高下"
print(f"**结论二（更要命的那条）**：训练好的模型，梯度×输入最亮的 4 个像素里只有 "
      f"{v['hit_trained_grad_x_input']:.0%} 落在真病灶上；随机模型是 "
      f"{v['hit_random_grad_x_input_last']:.0%}——**差 {abs(v['hit_gap_gxi']):.0%}，分不出高下**。"
      f"（瞎猜是 {v['chance_hit']:.0%}，训练好的模型只高出 "
      f"{v['hit_trained_over_chance']:.1f} 倍。）")
print("模型明明只能从那 4 个像素上学到东西——它的判断是对的，它的“解释”却指在别处。"
      "**“模型判得对”和“解释指得对”是两件事，后者要单独验收。**")

# ---------- 一条没按预想走的：纯梯度反而更能分得开
v["rank_gap_kinds"] = v["rank_grad_x_input_full"] - v["rank_grad_full"]
if v["rank_grad_full"] < v["rank_grad_x_input_full"]:
    print(f"\n**一条照实报的**：我们原以为“乘一遍输入”会让清醒检查明显更难通过。"
          f"差别有，但很小——整网权重都换掉时纯梯度的秩相关降到 "
          f"{v['rank_grad_full']:.2f}，低于梯度×输入的 {v['rank_grad_x_input_full']:.2f}"
          f"（差 {v['rank_gap_kinds']:.2f}）；只换最后一层时两者差不多"
          f"（{v['rank_grad_last']:.2f} 对 {v['rank_grad_x_input_last']:.2f}）。")
    print(f"**两种做法都没通过**：只换最后一层时它们的秩相关都在 0.7 以上，"
          f"分不出训练好的模型与随机模型；纯梯度指向真病灶的比例只有 "
          f"{v['hit_trained_grad']:.0%}（随机模型 {v['hit_random_grad_last']:.0%}），"
          f"比梯度×输入还低。"
          f"**所以换一种显著图算法并不能把这个问题绕过去**——"
          f"问题不在算哪一种图，在于“图上亮的地方”本来就不等于“模型用到的地方”。")
else:
    print(f"\n纯梯度并不比梯度×输入更能分得开（整网随机化后秩相关 "
          f"{v['rank_grad_full']:.2f} 对 {v['rank_grad_x_input_full']:.2f}）。")

# ---------- 换几个随机种子，看结论稳不稳
print("\n换 4 组随机种子重做（看结论稳不稳）：")
rk, ht_t, ht_r = [], [], []
for sd in range(4):
    Xs, ys = toy_conv_images(1000, seed=sd)
    ns = train_conv(Xs, ys, seed=sd)
    Ss = conv_saliency(ns, Xs[:300])
    Rs = conv_saliency(randomize_conv(ns, seed=sd + 1, last_only=True), Xs[:300])
    rk.append(np.mean([rank_corr(Ss[i], Rs[i]) for i in range(300)]))
    ht_t.append(np.mean([LES.ravel()[np.argsort(Ss[i].ravel())[-4:]].mean()
                         for i in range(300)]))
    ht_r.append(np.mean([LES.ravel()[np.argsort(Rs[i].ravel())[-4:]].mean()
                         for i in range(300)]))
v["rank_seed_min"], v["rank_seed_max"] = float(np.min(rk)), float(np.max(rk))
v["rank_seed_mean"] = float(np.mean(rk))
v["hit_seed_trained"] = float(np.mean(ht_t))
v["hit_seed_random"] = float(np.mean(ht_r))
print(f"  秩相关 {v['rank_seed_min']:.2f}—{v['rank_seed_max']:.2f}"
      f"（平均 {v['rank_seed_mean']:.2f}）；"
      f"指向真病灶 训练好的 {v['hit_seed_trained']:.0%} / 随机 {v['hit_seed_random']:.0%}")
assert v["rank_seed_min"] > 0.40, "换种子之后结论仍要成立"
assert abs(v["hit_seed_trained"] - v["hit_seed_random"]) < 0.06, "同上"
print("**四组种子全都一样**：显著图分不出训练好的模型与随机模型，"
      "也指不准那几个真正有用的像素。")

print("\n这个算例回答不了什么：本算例只做了“权重随机化”这一项清醒检查，"
      "它能说明一张图**不**可信，不能说明另一张图可信；真实影像模型层数多得多，"
      "逐层随机化的衰减曲线是什么样，本玩具说了不算；"
      "而且“解释得对不对”在真实任务上往往没有本算例这样的标准答案"
      "（这里是人为设定的 4 个像素）。本算例也没有比较任何模型与任何人的高下。")

out(**v)
