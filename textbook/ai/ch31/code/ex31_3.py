"""算例 31.3.1：对抗训练要花多少钱（31.3 节）。

一件事：**“鲁棒与精度此消彼长”这句话，在本算例里被自己的输出推翻了**——
在合适的训练预算下，对抗训练把干净精度**抬高**了；代价要等训练预算开得过大才出现，
而那时鲁棒精度也一起垮，**两头都输**。

做法：同一套数据、同一个网络，只换训练方式：
  * **普通训练**；
  * **对抗训练**：每个小批先用投影梯度法生成对抗样本，干净的与对抗的各一半一起训。

两个口径都报（本章硬规矩）：**干净精度**（没人攻击时准不准）与**鲁棒精度**
（在同一个 ε 的投影梯度法下还剩多少）。再把训练时的预算 ε 扫一遍，
看代价到底在哪一档上出现。
"""
import numpy as np

from _ch31 import MLP, accuracy, make_images, pgd
from bookout import out

SEED = 0
N = 6000
N_TR = 4500
EPS_EVAL_MAIN = 0.20
EPS_EVAL = (0.10, 0.20, 0.30)
EPS_TRAIN_LIST = (0.20, 0.35, 0.50, 0.70)
EPS_TRAIN_MAIN = 0.20
NOISES = (0.28, 0.60)          # 任务由易到难
EPOCHS = 25
PGD_STEPS_TRAIN = 7

v = {"epochs": EPOCHS, "n_train": N_TR, "eps_train_main": EPS_TRAIN_MAIN,
     "eps_eval_main": EPS_EVAL_MAIN, "pgd_steps_train": PGD_STEPS_TRAIN,
     "noise_easy": NOISES[0], "noise_hard": NOISES[-1]}


def robust_acc(model, X, y, eps, seed=SEED):
    return float((model.predict(pgd(model, X, y, eps, seed=seed)) == y).mean())


def adv_model(Xtr, ytr, eps_train):
    m = MLP(seed=SEED)
    m.fit(Xtr, ytr, epochs=EPOCHS, seed=SEED,
          attack=lambda mm, xb, yb: pgd(mm, xb, yb, eps_train,
                                        steps=PGD_STEPS_TRAIN, seed=SEED))
    return m


print(f"同一套数据、同一个网络，只换训练方式。对抗训练用投影梯度法，"
      f"训练时每批多算 {PGD_STEPS_TRAIN} 步攻击、样本翻倍。")

# ================= 一、两档难度上，普通训练对对抗训练
print(f"\n【一、训练预算固定 ε = {EPS_TRAIN_MAIN:.2f}】")
print("图像噪声  训练方式      干净精度   ε=0.10   ε=0.20   ε=0.30")
data = {}
for noise in NOISES:
    im = make_images(SEED, n=N, noise=noise)
    Xtr, ytr = im["X"][:N_TR], im["y"][:N_TR]
    Xte, yte = im["X"][N_TR:], im["y"][N_TR:]
    data[noise] = (Xtr, ytr, Xte, yte)
    tag = f"{int(round(noise * 100)):02d}"

    plain = MLP(seed=SEED)
    plain.fit(Xtr, ytr, epochs=EPOCHS, seed=SEED)
    adv = adv_model(Xtr, ytr, EPS_TRAIN_MAIN)

    for name, key, mdl in (("普通训练", "plain", plain), ("对抗训练", "adv", adv)):
        ca = accuracy(mdl, Xte, yte)
        ra = [robust_acc(mdl, Xte, yte, e) for e in EPS_EVAL]
        v[f"clean_{key}_{tag}"] = ca
        for e, r in zip(EPS_EVAL, ra):
            v[f"rob_{key}_{tag}_{int(e * 100):02d}"] = r
        print(f"{noise:8.2f}  {name:<12}{ca:9.3f}{ra[0]:9.3f}{ra[1]:9.3f}{ra[2]:9.3f}")

    v[f"clean_delta_{tag}"] = v[f"clean_adv_{tag}"] - v[f"clean_plain_{tag}"]
    v[f"rob_gain_{tag}"] = v[f"rob_adv_{tag}_20"] - v[f"rob_plain_{tag}_20"]

easy = f"{int(round(NOISES[0] * 100)):02d}"
hard = f"{int(round(NOISES[-1] * 100)):02d}"
v["clean_delta_easy"] = v[f"clean_delta_{easy}"]
v["clean_delta_hard"] = v[f"clean_delta_{hard}"]
v["rob_gain_easy"] = v[f"rob_gain_{easy}"]
v["rob_gain_hard"] = v[f"rob_gain_{hard}"]

print(f"\n干净精度的变化：容易那档 {v['clean_delta_easy']:+.3f}，"
      f"难那档 {v['clean_delta_hard']:+.3f}；"
      f"ε=0.20 上鲁棒精度的收益：{v['rob_gain_easy']:+.3f} 与 {v['rob_gain_hard']:+.3f}。")

# ---------- 被自己的输出推翻的一条（本算例的要害）
print("\n【被输出推翻的一条，照实写】")
print("原本打算写：**对抗训练必然牺牲干净精度**，所以要在“结实”和“准”之间权衡。")
print(f"实测两档都**不降反升**：容易那档 {v['clean_delta_easy']:+.3f}，"
      f"难那档 {v['clean_delta_hard']:+.3f}——**任务越难涨得越多**，正好和预想相反。")
print("  原因不难想：对抗样本等于一种很凶的数据增广，"
      "而这个网络对这个任务来说容量富余、本来就欠正则。"
      "**所以“鲁棒与精度此消彼长”不是对抗训练的属性，是某些条件下才出现的现象。**")
assert v["clean_delta_easy"] > -0.005 and v["clean_delta_hard"] > 0.0, \
    "本算例里对抗训练没有牺牲干净精度——照实报，不许改数迎合预想"
assert v["rob_gain_easy"] > 0.3, "对抗训练在主档上应当明显更结实"

# ================= 二、代价在哪一档出现：扫训练预算
print(f"\n【二、把训练预算 ε 开大，代价才出现】"
      f"（评测固定在 ε = {EPS_EVAL_MAIN:.2f} 的投影梯度法上）")
print("图像噪声   训练 ε    干净精度   鲁棒精度")
for noise in NOISES:
    tag = f"{int(round(noise * 100)):02d}"
    Xtr, ytr, Xte, yte = data[noise]
    print(f"{noise:8.2f}      —  {v[f'clean_plain_{tag}']:11.3f}"
          f"{v[f'rob_plain_{tag}_20']:11.3f}   （普通训练）")
    for et in EPS_TRAIN_LIST:
        m = adv_model(Xtr, ytr, et)
        ca = accuracy(m, Xte, yte)
        ra = robust_acc(m, Xte, yte, EPS_EVAL_MAIN)
        et_tag = f"{int(round(et * 100)):02d}"
        v[f"sweep_clean_{tag}_{et_tag}"] = ca
        v[f"sweep_rob_{tag}_{et_tag}"] = ra
        print(f"{noise:8.2f}{et:9.2f}{ca:11.3f}{ra:11.3f}")

v["over_clean_drop_hard"] = v[f"sweep_clean_{hard}_20"] - v[f"sweep_clean_{hard}_70"]
v["over_rob_drop_hard"] = v[f"sweep_rob_{hard}_20"] - v[f"sweep_rob_{hard}_70"]
v["best_eps_train_hard"] = float(EPS_TRAIN_LIST[int(np.argmax(
    [v[f"sweep_rob_{hard}_{int(round(e * 100)):02d}"] for e in EPS_TRAIN_LIST]))])
v["best_eps_train_easy"] = float(EPS_TRAIN_LIST[int(np.argmax(
    [v[f"sweep_rob_{easy}_{int(round(e * 100)):02d}"] for e in EPS_TRAIN_LIST]))])
v["eps_train_lo"] = float(EPS_TRAIN_LIST[0])
v["eps_train_hi"] = float(EPS_TRAIN_LIST[-1])

print(f"\n训练预算从 {v['eps_train_lo']:.2f} 开到 {v['eps_train_hi']:.2f}，难那档的"
      f"干净精度掉 {v['over_clean_drop_hard']:.3f}，"
      f"**鲁棒精度也一起掉 {v['over_rob_drop_hard']:.3f}**——"
      f"开过头不是拿精度换结实，是**两头都输**。")
assert v["over_clean_drop_hard"] > 0.1, "训练预算开过头，干净精度应当明显下滑"
assert v["over_rob_drop_hard"] > 0.0, "训练预算开过头，鲁棒精度也应当下滑（不是换，是赔）"
print(f"两档上鲁棒精度最好的训练预算分别是 ε = {v['best_eps_train_easy']:.2f} 与 "
      f"{v['best_eps_train_hard']:.2f}——**训练预算是个要调的参数，不是越大越安全**。")

# ================= 三、鲁棒是对某一个预算而言的
print(f"\n【三、按 ε = {EPS_TRAIN_MAIN:.2f} 练出来的结实，被更大的预算打会怎样】")
Xtr, ytr, Xte, yte = data[NOISES[0]]
m = adv_model(Xtr, ytr, EPS_TRAIN_MAIN)
print("   评测 ε    鲁棒精度")
for e in (0.20, 0.30, 0.40, 0.50):
    r = robust_acc(m, Xte, yte, e)
    v[f"over_eps_{int(round(e * 100)):02d}"] = r
    print(f"{e:9.2f}{r:12.3f}")
v["over_drop_20_to_40"] = v["over_eps_20"] - v["over_eps_40"]
print(f"  到 ε = 0.40 就掉了 {v['over_drop_20_to_40']:.3f}。"
      f"**鲁棒不是一个状态，是对某一个具体预算而言的**；"
      f"报鲁棒精度不写 ε，等于什么都没报。")

# ================= 四、真实代价在算力上
v["train_cost_multiple"] = 1.0 + 2 * PGD_STEPS_TRAIN
print(f"\n【四、代价在哪儿】不在精度上，在**算力**上：每个小批多算 "
      f"{PGD_STEPS_TRAIN} 步攻击、样本翻倍，本算例的训练量约为普通训练的 "
      f"{v['train_cost_multiple']:.0f} 倍。真实模型上这一项是实打实的钱。")

print("\n**这个算例回答不了什么**：它只有一种攻击、一种范数（ℓ∞）、一个两层网络、"
      "一个四类玩具任务；没有做自适应攻击者；本章“对抗训练不花钱”只在**容量富余**时成立——"
      "真实模型在大数据集上做对抗训练，干净精度下降是常见的，本书不拿这个玩具去推翻那些实测。")

out(**v)
