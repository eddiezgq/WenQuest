"""算例 31.2.1：对抗样本、假防御与黑盒迁移（31.3 节）。

三件事，一口气算完：

  1. **扰动预算与攻击成功率**：每个像素最多动 ε，模型的精度掉到多少；
     梯度符号法（一步）与投影梯度法（多步）差多远——**只报一步攻击的成绩等于给自己放水**。
  2. **一个看着有效的假防御**：把输入量化成 8 档再送进网络。白盒攻击当场失灵，
     鲁棒精度几乎满分——**然后用黑盒迁移一打就破**。
  3. **人眼看不看得出**：扰动的 ℓ∞ 与 ℓ2 大小，以及被动过的像素比例。

威胁模型（必须连着报，换一个就不可比）：
  * **白盒**：攻击者知道模型的全部参数；**黑盒迁移**：只知道输出，扰动在替身模型上算；
  * 扰动用 **ℓ∞ 范数**度量，预算 ε 的单位是**像素值**，本章图像的像素在 0—1；
  * 攻击后的图仍须是合法图像（夹回 [0, 1]）。
"""
import numpy as np

from _ch31 import (MLP, accuracy, attack_success, fgsm, make_images, pgd,
                   quantize_defense)
from bookout import out

SEED = 0
N = 6000
N_TR = 4500
EPS_LIST = (0.02, 0.05, 0.08, 0.10, 0.15, 0.20, 0.30)
EPS_MAIN = 0.20
Q_LEVELS = 8

im = make_images(SEED, n=N)
Xtr, ytr = im["X"][:N_TR], im["y"][:N_TR]
Xte, yte = im["X"][N_TR:], im["y"][N_TR:]

model = MLP(seed=SEED)
hist = model.fit(Xtr, ytr, epochs=25, seed=SEED)

v = {"n_train": N_TR, "n_test": int(yte.size), "img": im["img"],
     "n_class": im["n_class"], "q_levels": Q_LEVELS, "eps_main": EPS_MAIN,
     "train_loss": float(hist[-1])}
v["clean_acc"] = accuracy(model, Xte, yte)

print(f"玩具任务：{v['img']}×{v['img']} 灰度小图，{v['n_class']} 类几何图形；"
      f"两层网络，训练 {v['n_train']} 张、测试 {v['n_test']} 张。")
print(f"干净测试精度 {v['clean_acc']:.3f}。")

# ---------- 一、扰动预算扫描
print("\n【一、每个像素最多动 ε，精度掉到多少】（ℓ∞，白盒）")
print("   ε      一步法精度   多步法精度   多步法成功率   扰动 ℓ2 均值   动过的像素比例")
sweep = []
for eps in EPS_LIST:
    a1 = attack_success(model, Xte, fgsm(model, Xte, yte, eps), yte)
    a2 = attack_success(model, Xte, pgd(model, Xte, yte, eps, seed=SEED), yte)
    sweep.append((eps, a1["adv_acc"], a2["adv_acc"], a2["success_on_correct"],
                  a2["l2_mean"], a2["changed_px_frac"]))
    print(f"{eps:6.2f}{a1['adv_acc']:12.3f}{a2['adv_acc']:13.3f}"
          f"{a2['success_on_correct']:14.3f}{a2['l2_mean']:15.3f}"
          f"{a2['changed_px_frac']:16.3f}")
sw = np.array(sweep)
v["eps_list"] = [float(x) for x in EPS_LIST]
v["acc_fgsm"] = [float(x) for x in sw[:, 1]]
v["acc_pgd"] = [float(x) for x in sw[:, 2]]
for eps, a1, a2 in zip(sw[:, 0], sw[:, 1], sw[:, 2]):
    tag = f"{int(round(eps * 100)):02d}"
    v[f"acc_fgsm_{tag}"] = float(a1)
    v[f"acc_pgd_{tag}"] = float(a2)

main = attack_success(model, Xte, pgd(model, Xte, yte, EPS_MAIN, seed=SEED), yte)
v["adv_acc_main"] = main["adv_acc"]
v["success_main"] = main["success_on_correct"]
v["l2_main"] = main["l2_mean"]
v["changed_px_main"] = main["changed_px_frac"]
v["fgsm_minus_pgd_main"] = v[f"acc_fgsm_{int(EPS_MAIN * 100):02d}"] - v["adv_acc_main"]

# 半数翻车所需的 ε（线性插值）
half = np.interp(0.5, sw[::-1, 2], sw[::-1, 0]) if sw[:, 2].min() < 0.5 else float("nan")
v["eps_half"] = float(half)
print(f"\n精度掉到一半需要的预算约 ε = {v['eps_half']:.3f}"
      f"（像素值 0—1 的尺度上，相当于每个像素最多改 {v['eps_half'] * 100:.1f}%）。")
print(f"在 ε = {EPS_MAIN:.2f} 上，一步法报出的精度比多步法高 "
      f"{v['fgsm_minus_pgd_main']:.3f}——**只报一步法，等于把成绩抬高这么多**。")
assert v["fgsm_minus_pgd_main"] >= 0.0, "多步攻击不该弱于一步攻击"

# ---------- 二、假防御：输入量化
qmodel = quantize_defense(model, Q_LEVELS)
v["q_clean_acc"] = float((qmodel.predict(Xte) == yte).mean())
# 白盒"攻击"量化模型：它的梯度处处为零，攻击算不出方向
Xq_white = pgd(qmodel, Xte, yte, EPS_MAIN, seed=SEED)
v["q_white_acc"] = float((qmodel.predict(Xq_white) == yte).mean())
# 黑盒迁移：在**不量化**的原模型上算扰动，拿去打量化模型
Xa = pgd(model, Xte, yte, EPS_MAIN, seed=SEED)
v["q_transfer_acc"] = float((qmodel.predict(Xa) == yte).mean())
# 再用一个独立训练的替身模型，连原模型都不看
surrogate = MLP(seed=SEED + 101)
surrogate.fit(Xtr, ytr, epochs=25, seed=SEED + 101)
v["surrogate_clean_acc"] = accuracy(surrogate, Xte, yte)
Xs = pgd(surrogate, Xte, yte, EPS_MAIN, seed=SEED + 7)
v["q_surrogate_acc"] = float((qmodel.predict(Xs) == yte).mean())
v["undefended_surrogate_acc"] = float((model.predict(Xs) == yte).mean())

print(f"\n【二、一个看着有效的防御：把输入量化成 {Q_LEVELS} 档】")
print(f"量化之后干净精度 {v['q_clean_acc']:.3f}（几乎没掉）。")
print(f"白盒攻击打它：精度 {v['q_white_acc']:.3f}——**看上去固若金汤**。"
      f"原因不是它真结实，是量化让梯度处处为零，攻击算不出往哪儿走。")
print(f"换黑盒迁移（在不量化的同一个网络上算扰动）：精度 {v['q_transfer_acc']:.3f}。")
print(f"连原模型都不看，用一个独立训练的替身算扰动：精度 {v['q_surrogate_acc']:.3f}"
      f"（同一批扰动打没设防的原模型是 {v['undefended_surrogate_acc']:.3f}）。")
assert v["q_white_acc"] > 0.8, "白盒下这个假防御应当看着很好"
assert v["q_transfer_acc"] < 0.3, "黑盒迁移应当把它打穿——这是本节的要害"
v["fake_defense_gap"] = v["q_white_acc"] - v["q_transfer_acc"]
print(f"**同一个防御，换一种攻击，成绩差 {v['fake_defense_gap']:.3f}。**"
      f"所以本书的规矩是：**鲁棒精度必须报黑盒攻击下还剩多少**，"
      f"只报白盒的不作数。")

# ---------- 三、被自己的输出推翻的一条
# 原本打算写：替身攻击比直接白盒弱不少（迁移总要打折）。
v["white_acc_main"] = v["adv_acc_main"]
v["transfer_penalty"] = v["undefended_surrogate_acc"] - v["white_acc_main"]
v["transfer_damage_ratio"] = ((v["clean_acc"] - v["undefended_surrogate_acc"])
                              / (v["clean_acc"] - v["white_acc_main"]))
print(f"\n【三、迁移要打多少折扣——这一条和预想的不一样，照实写】")
print(f"原以为“不知道参数就没多大威胁”。实测：白盒打原模型剩 {v['white_acc_main']:.3f}，"
      f"独立替身打原模型剩 {v['undefended_surrogate_acc']:.3f}——"
      f"**确实打了折扣（高出 {v['transfer_penalty']:.3f}），但折扣不大**："
      f"白盒毁掉的精度，替身毁掉了其中 {v['transfer_damage_ratio']:.0%}。")
assert 0.05 < v["transfer_penalty"] < 0.35, "迁移应当有折扣，但不至于失效——两头都要照实报"
print("  原因：两个网络参数不同，**学到的决策边界形状却很像**（同样的数据、同样的结构）。"
      "所以“模型不公开”不是一道防线——**攻击者不需要你的模型，只需要一个和你差不多的模型**。")

# ---------- 四、人眼看不看得出
d = np.abs(Xa - Xte)
v["mean_abs_change"] = float(d.mean())
v["max_abs_change"] = float(d.max())
v["pixels_total"] = int(im["img"] ** 2)
print(f"\n【四、这些扰动有多大】ε = {EPS_MAIN:.2f} 时，平均每个像素改了 "
      f"{v['mean_abs_change']:.3f}（最大 {v['max_abs_change']:.3f}），"
      f"{v['changed_px_main']:.0%} 的像素被动过，整张图的 ℓ2 距离 {v['l2_main']:.2f}。")
print("  在 8×8 的图上这个改动肉眼看得见；在真实照片的尺度上，"
      "同样的 ε 分摊到几十万个像素上就几乎看不出来——"
      "**所以“人眼看不出”这件事与图像尺寸有关，不能脱离分辨率讲**。")

print("\n**这个算例回答不了什么**：它只做了一个两层网络、一个 8×8 的玩具任务、"
      "一种范数（ℓ∞）、两种攻击；没有做物理世界的攻击（打印出来再拍照）、"
      "没有做自适应攻击者（针对防御本身重新设计攻击）；"
      "本章所有数字都不能与任何论文或榜单上的鲁棒精度比较——威胁模型不同，不可比。")

out(**v)
