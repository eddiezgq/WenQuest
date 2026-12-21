"""算例 29.3.1：批改一致性——天花板、尺子与重评漂移（29.3 节）。

三件事，一起报：
  1. **人与人之间的 κ 与加权 κ**——这是天花板，一切比较从它开始；
  2. **人机的 κ、加权 κ、准确率、与真实水平的相关**——并说明**准确率在五档评分上是错的尺子**
     （差一档与差四档同样算错）；
  3. **重评漂移**：同一份答卷评两次，不一致的比例与两次之间的 κ，漂移 `drift` 取 0 / 0.3 / 0.6。

数据：`make_essays`，3000 篇作文，五档（1—5 分），每篇有一个真实水平（上帝视角）与两位人类评委。
机器评分用 `machine_rate`。

【先写下打算证明什么（跑之前）】
  1. 机器与人的一致性接近人与人的一致性（加权 κ 差不到 0.05）；
  2. 准确率会给出一个看起来“还行”的数，但同一个准确率可以对应完全不同的加权 κ；
  3. 漂移 0 时重评完全一致；漂移取 0.3 以上，重评的不一致率就和**人与人之间的不一致率**同一个量级，
     “机器比人稳定”这个印象被打掉。
（实测后第 1 条读法要改、第 3 条一半保住，见程序末尾那段。）
"""
import numpy as np

import _ch29
from _ch29 import machine_rate, make_essays, pearson, spearman
from bookout import out


def cohen_kappa(a, b, k):
    """评分是 1..k，`_ch29` 的 κ 要 0..k-1 的下标，这里统一减 1。"""
    return _ch29.cohen_kappa(np.asarray(a) - 1, np.asarray(b) - 1, k)


def accuracy(a, b):
    """五档评分的“准确率”= 两个评分完全相同的比例。（`_ch29.accuracy` 是给概率用的二分类准确率，不能用在这里。）"""
    return float((np.asarray(a) == np.asarray(b)).mean())


def quadratic_weighted_kappa(a, b, k):
    return _ch29.quadratic_weighted_kappa(np.asarray(a) - 1, np.asarray(b) - 1, k)


N, K = 3000, 5
SEEDS = (0, 1, 2, 3, 4)
SD = 0.55
DRIFTS = (0.0, 0.3, 0.6)
v = {"n": N, "k": K, "n_seeds": len(SEEDS), "machine_sd": SD}
E = make_essays(seed=0, n=N, k=K)
h1, h2, lat = E["h1"], E["h2"], E["latent"]
BOOT = 300
brng = np.random.default_rng(2905)
boot_idx = [brng.integers(0, N, N) for _ in range(BOOT)]


def ci(f, a, b):
    xs = [f(a[i], b[i]) for i in boot_idx]
    return float(np.percentile(xs, 2.5)), float(np.percentile(xs, 97.5))


print(f"合成 {N} 篇作文，{K} 档评分；两位人类评委 h1、h2；机器评分噪声 {SD}，取 {len(SEEDS)} 个种子平均。")

# ---------------------------------------------------------------- 一、天花板：人与人
v["hh_kappa"] = cohen_kappa(h1, h2, K)
v["hh_qwk"] = quadratic_weighted_kappa(h1, h2, K)
v["hh_acc"] = accuracy(h1, h2)
v["hh_qwk_lo"], v["hh_qwk_hi"] = ci(lambda a, b: quadratic_weighted_kappa(a, b, K), h1, h2)
v["hh_adjacent"] = float((np.abs(h1.astype(int) - h2) <= 1).mean())
v["hh_far"] = float((np.abs(h1.astype(int) - h2) >= 2).mean())
for nm, h in (("h1", h1), ("h2", h2)):
    v[f"{nm}_corr_latent"] = pearson(h, lat)
    v[f"{nm}_spear_latent"] = spearman(h, lat)
print("\n==== 一、天花板：两位人类评委之间 ====")
print(f"   κ {v['hh_kappa']:.3f}，加权 κ {v['hh_qwk']:.3f}（95% 区间 {v['hh_qwk_lo']:.3f}—{v['hh_qwk_hi']:.3f}），"
      f"完全一致 {v['hh_acc']:.1%}，相差不超过一档 {v['hh_adjacent']:.1%}，相差两档以上 {v['hh_far']:.1%}")
print(f"   与真实水平的相关：h1 {v['h1_corr_latent']:.3f}，h2 {v['h2_corr_latent']:.3f}")

# ---------------------------------------------------------------- 二、人机
M = [machine_rate(E, seed=s, sd=SD) for s in SEEDS]


def avg(f):
    return float(np.mean([f(m) for m in M]))


for nm, h in (("h1", h1), ("h2", h2)):
    v[f"m_{nm}_kappa"] = avg(lambda m: cohen_kappa(m, h, K))
    v[f"m_{nm}_qwk"] = avg(lambda m: quadratic_weighted_kappa(m, h, K))
    v[f"m_{nm}_acc"] = avg(lambda m: accuracy(m, h))
v["m_corr_latent"] = avg(lambda m: pearson(m, lat))
v["m_spear_latent"] = avg(lambda m: spearman(m, lat))
v["m_qwk_lo"], v["m_qwk_hi"] = ci(lambda a, b: quadratic_weighted_kappa(a, b, K), M[0], h1)
v["m_adjacent"] = avg(lambda m: float((np.abs(m.astype(int) - h1) <= 1).mean()))
v["m_far"] = avg(lambda m: float((np.abs(m.astype(int) - h1) >= 2).mean()))
v["qwk_gap_m_vs_hh"] = 0.5 * (v["m_h1_qwk"] + v["m_h2_qwk"]) - v["hh_qwk"]
print("\n==== 二、机器与人 ====")
print(f"   {'':<12}{'κ':>7}{'加权κ':>8}{'准确率':>8}")
print(f"   {'h1 对 h2':<10}{v['hh_kappa']:7.3f}{v['hh_qwk']:8.3f}{v['hh_acc']:8.1%}")
print(f"   {'机器对 h1':<9}{v['m_h1_kappa']:7.3f}{v['m_h1_qwk']:8.3f}{v['m_h1_acc']:8.1%}")
print(f"   {'机器对 h2':<9}{v['m_h2_kappa']:7.3f}{v['m_h2_qwk']:8.3f}{v['m_h2_acc']:8.1%}")
print(f"   机器与真实水平的相关 {v['m_corr_latent']:.3f}（Spearman {v['m_spear_latent']:.3f}），"
      f"对比人类 {v['h1_corr_latent']:.3f} / {v['h2_corr_latent']:.3f}")
print(f"   机器对 h1 的加权 κ 区间 {v['m_qwk_lo']:.3f}—{v['m_qwk_hi']:.3f}；"
      f"机器与两位人类的平均加权 κ 比人与人{'高' if v['qwk_gap_m_vs_hh'] >= 0 else '低'} {abs(v['qwk_gap_m_vs_hh']):.3f}")

# ---------------------------------------------------------------- 三、准确率是错的尺子
# 构造三台“机器”，让它们对 h1 的准确率**一样**（取真机器的），错的那部分各有各的错法
rng = np.random.default_rng(2906)
acc_t = v["m_h1_acc"]
wrong = rng.random(N) > acc_t           # 要出错的那些篇


def make_wrong(far: bool):
    out_ = h1.astype(int).copy()
    for i in np.flatnonzero(wrong):
        if far:       # 离谱：错到离人类评分至少 3 档，取最远的一端
            out_[i] = 1 if h1[i] >= 3 else K
        else:         # 差一档
            step = 1 if rng.random() < 0.5 else -1
            out_[i] = int(np.clip(h1[i] + step, 1, K))
            if out_[i] == h1[i]:
                out_[i] = h1[i] - step
    return out_


mach_near, mach_far = make_wrong(False), make_wrong(True)
real = M[0]
print("\n==== 三、准确率是错的尺子：三台准确率相同、错法不同的机器（后两台是构造的）====")
print(f"   {'':<22}{'准确率':>8}{'加权κ':>8}{'相差≥2档':>10}")
for tag, m, nm in (("near", mach_near, "只错一档的机器（构造）"),
                   ("real", real, "真机器（噪声 " + str(SD) + "）"),
                   ("far", mach_far, "错得离谱的机器（构造）")):
    v[f"ruler_{tag}_acc"] = accuracy(m, h1)
    v[f"ruler_{tag}_qwk"] = quadratic_weighted_kappa(m, h1, K)
    v[f"ruler_{tag}_kappa"] = cohen_kappa(m, h1, K)
    v[f"ruler_{tag}_far"] = float((np.abs(m.astype(int) - h1) >= 2).mean())
    print(f"   {nm:<18}{v[f'ruler_{tag}_acc']:8.1%}{v[f'ruler_{tag}_qwk']:8.3f}{v[f'ruler_{tag}_far']:10.1%}")
print(f"   同样是 {acc_t:.0%} 上下的准确率，加权 κ 从 {v['ruler_far_qwk']:.3f} 到 {v['ruler_near_qwk']:.3f}。"
      f"**准确率分不出一档偏差和四档偏差。**")

# ---------------------------------------------------------------- 四、重评漂移
def rerate(E_, seed, sd, drift, rerun_seed):
    """同一台机器（噪声 sd、种子 seed 固定）重新评一遍：只重抽 drift 那一项。
    量化公式与 `machine_rate` 完全一致，下面用 assert 对过。"""
    g = np.random.default_rng(seed + 8821)
    n1 = g.normal(0, 1, E_["n"])
    n2_same = g.normal(0, 1, E_["n"])
    n2 = np.random.default_rng(rerun_seed).normal(0, 1, E_["n"])
    k = E_["k"]
    z = E_["latent"] + sd * n1 + drift * n2
    return np.clip(np.round((z + 2.2) / 4.4 * (k - 1)) + 1, 1, k).astype(int), \
        np.clip(np.round((E_["latent"] + sd * n1 + drift * n2_same + 2.2) / 4.4 * (k - 1)) + 1, 1, k).astype(int)


chk, ref = rerate(E, 0, SD, 0.3, 7)[1], machine_rate(E, seed=0, sd=SD, drift=0.3)
assert np.array_equal(chk, ref), "rerate 的量化公式要与 machine_rate 一致"

print("\n==== 四、重评漂移（同一份答卷评两次）====")
print(f"   {'drift':>6}{'两次不一致':>12}{'两次间κ':>10}{'两次间加权κ':>13}{'相差≥2档':>10}"
      f"   |  {'整机重抽(换种子)':>12}{'不一致':>8}{'κ':>7}   |  {'对h1 加权κ':>10}")
for d in DRIFTS:
    dis, kap, qwk, far, dis2, kap2, qk_h = [], [], [], [], [], [], []
    for s in SEEDS:
        a = machine_rate(E, seed=s, sd=SD, drift=d)                 # 第一次评分
        b, _ = rerate(E, s, SD, d, 100 + s)                          # 同一台机器重评
        c = machine_rate(E, seed=s + 50, sd=SD, drift=d)             # 换种子 = 换了一台机器
        dis.append(float((a != b).mean()))
        kap.append(cohen_kappa(a, b, K))
        qwk.append(quadratic_weighted_kappa(a, b, K))
        far.append(float((np.abs(a.astype(int) - b) >= 2).mean()))
        dis2.append(float((a != c).mean()))
        kap2.append(cohen_kappa(a, c, K))
        qk_h.append(quadratic_weighted_kappa(a, h1, K))
    t = f"d{int(round(d * 10))}"
    v[f"{t}_disagree"] = float(np.mean(dis))
    v[f"{t}_kappa"] = float(np.mean(kap))
    v[f"{t}_qwk"] = float(np.mean(qwk))
    v[f"{t}_far"] = float(np.mean(far))
    v[f"{t}_swap_disagree"] = float(np.mean(dis2))
    v[f"{t}_swap_kappa"] = float(np.mean(kap2))
    v[f"{t}_qwk_vs_h1"] = float(np.mean(qk_h))
    print(f"   {d:6.1f}{v[f'{t}_disagree']:12.1%}{v[f'{t}_kappa']:10.3f}{v[f'{t}_qwk']:13.3f}{v[f'{t}_far']:10.1%}"
          f"   |  {'':>12}{v[f'{t}_swap_disagree']:8.1%}{v[f'{t}_swap_kappa']:7.3f}   |  {v[f'{t}_qwk_vs_h1']:10.3f}")
v["hh_disagree"] = 1.0 - v["hh_acc"]
print(f"   对照：两位人类评分者不一致 {v['hh_disagree']:.1%}，κ {v['hh_kappa']:.3f}")
print("   （“整机重抽”是把种子换了，等于换了一台噪声不同的机器，不是同一台重评；单列出来是怕把两件事混为一谈。）")

# ---------------------------------------------------------------- 五、机器噪声多大，才追得上人
SDS = (0.30, 0.45, 0.55, 0.70, 0.85, 1.00, 1.20)
v["sds"] = list(SDS)
print("\n==== 五、机器自己的噪声多大，人机加权 κ 才掉到人人的水平以下 ====")
v["h_noise_sd_1"], v["h_noise_sd_2"] = 0.62, 0.70      # 取自 `make_essays` 里两位评委的噪声设定
for sd_ in SDS:
    q = float(np.mean([0.5 * (quadratic_weighted_kappa(machine_rate(E, seed=s, sd=sd_), h1, K)
                              + quadratic_weighted_kappa(machine_rate(E, seed=s, sd=sd_), h2, K))
                       for s in SEEDS]))
    v[f"sd{int(round(sd_ * 100))}_qwk_vs_human"] = q
    print(f"   机器噪声 {sd_:.2f}：对两位人类的平均加权 κ {q:.3f}（人与人 {v['hh_qwk']:.3f}）"
          f"{'  ← 低于人人' if q < v['hh_qwk'] else ''}")
below = [sd_ for sd_ in SDS if v[f"sd{int(round(sd_ * 100))}_qwk_vs_human"] < v["hh_qwk"]]
v["sd_first_below"] = float(below[0]) if below else float("nan")
print(f"   两位人类评委自己的噪声设为 {v['h_noise_sd_1']} 与 {v['h_noise_sd_2']}；"
      f"机器噪声到 {v['sd_first_below']:.2f} 时，人机一致性已掉到人人之下。")

# ================================================================ 结论、推翻、断言
print("\n==== 原本打算写什么、实测是什么、所以改成怎么写 ====")
close = abs(v["qwk_gap_m_vs_hh"]) < 0.05
v["close_to_human"] = bool(close)
print(f"[打算 1：保住，但读法要改] 机器与人的一致性接近人与人：机器与两位人类平均加权 κ 比人与人"
      f"{'高' if v['qwk_gap_m_vs_hh'] >= 0 else '低'} {abs(v['qwk_gap_m_vs_hh']):.3f}，"
      f"与真实水平的相关机器 {v['m_corr_latent']:.3f}、人类 {v['h1_corr_latent']:.3f}/{v['h2_corr_latent']:.3f}。"
      f"**但“人机 κ 高于人人 κ”不能读成机器胜过人**：这里机器的噪声（{v['machine_sd']}）设得比评委"
      f"（{v['h_noise_sd_1']}、{v['h_noise_sd_2']}）小，才有此结果；噪声到 {v['sd_first_below']:.2f} 就反过来。"
      f"两个噪声各异的评分者之间的 κ，被**噪声大的那一个**拖住——人人 κ 低，是因为两边都有噪声。"
      f"这个噪声是我们设的，不是量出来的。")
print(f"[打算 2：保住] 准确率会骗人：同一个准确率（{v['ruler_near_acc']:.1%}）下加权 κ 从 {v['ruler_far_qwk']:.3f} "
      f"到 {v['ruler_near_qwk']:.3f}。（后两台机器是为了说明尺子而**构造**的，不是任何真实系统。）"
      f"另：五档里**完全一致**本来就低——人人只有 {v['hh_acc']:.1%}，未加权 κ 只有 {v['hh_kappa']:.3f}，"
      f"而相差不超过一档占 {v['hh_adjacent']:.1%}；所以五档评分里报“完全一致”会低估双方，加权 κ 才是该报的。")
v["d6_vs_human_ratio"] = v["d6_disagree"] / v["hh_disagree"]
v["d3_vs_human_ratio"] = v["d3_disagree"] / v["hh_disagree"]
print(f"[打算 3：保住一半，另一半被改] 原本打算写：漂移 0.3 以上，重评的不一致率与人与人同一个量级。"
      f"实测：漂移 0 时重评完全一致（{v['d0_disagree']:.1%}）；漂移 0.3 时 {v['d3_disagree']:.1%}，"
      f"漂移 0.6 时 {v['d6_disagree']:.1%}，是人与人不一致率（{v['hh_disagree']:.1%}）的 "
      f"{v['d3_vs_human_ratio']:.2f} 倍与 {v['d6_vs_human_ratio']:.2f} 倍——**漂移到 0.6 时，同一台机器自己和自己"
      f"的不一致，已接近两个人之间的不一致**；这一半保住。"
      f"被改的一半：漂移 0.3 时不一致的绝大多数只差一档（相差两档以上仅 {v['d3_far']:.1%}，两次之间加权 κ 仍有 "
      f"{v['d3_qwk']:.3f}），所以只用加权 κ 看会觉得稳；要同时报“不一致比例”与“差几档”。"
      f"（注意两个不一致率口径不同：人人包含评委的宽严差异，机器重评只含抽签那一部分，只能当量级参照。）"
      f"所以改成：**“机器比人稳定”只在漂移为 0 时严格成立**，漂移不为零时它是一个必须报的数。")
v["d6_qwk_drop"] = v["d0_qwk_vs_h1"] - v["d6_qwk_vs_h1"]
print(f"[新发现] 漂移也拉低人机一致性：对 h1 的加权 κ 从漂移 0 的 {v['d0_qwk_vs_h1']:.3f} 降到漂移 0.6 的 "
      f"{v['d6_qwk_vs_h1']:.3f}（掉 {v['d6_qwk_drop']:.3f}）。只测一次，会把这个下降当成机器本身的水平。")
print(f"[工程提醒] `_ch29.accuracy` 是给概率阈值用的二分类准确率，五档评分上算出来只有一成上下的假数，"
      f"本算例改用“完全相同的比例”；`cohen_kappa` 要 0 起的下标，评分是 1—{K} 要先减 1。")

assert v["hh_qwk"] > v["hh_kappa"], "加权 κ 一般高于未加权（差一档也有分）"
assert abs(v["qwk_gap_m_vs_hh"]) < 0.08, "机器与人的加权 κ 与人人同一量级"
assert v["sd_first_below"] >= v["machine_sd"], "机器噪声加大，人机 κ 会掉到人人之下"
assert abs(v["ruler_near_acc"] - v["ruler_far_acc"]) < 0.01, "构造的两台机器准确率相同"
assert v["ruler_near_qwk"] - v["ruler_far_qwk"] > 0.5, "同准确率，加权 κ 差得远"
assert v["d0_disagree"] == 0.0 and v["d0_kappa"] == 1.0, "漂移 0 时同一台机器重评完全一致"
assert v["d0_disagree"] < v["d3_disagree"] < v["d6_disagree"], "漂移越大不一致越多"
assert v["d6_qwk_drop"] > 0, "漂移拉低人机一致性"
assert v["d3_disagree"] > 0.1 and v["d3_far"] < 0.01, "漂移 0.3：不一致不少，但几乎都只差一档"
assert 0.5 < v["d6_vs_human_ratio"] < 1.5, "漂移 0.6 的重评不一致与人人同一量级"

print("\n这个算例回答不了什么：机器评分的噪声与漂移是**我们设的**，不是量出来的——真实大模型的重评漂移取决于模型、"
      "温度、提示词、答卷长度，要在你自己的答卷上量；也没有量机器对**不同写法、不同人群**是否一样严"
      "（偏置 `bias` 是个常数，真实偏差可以因人群而异）；评分的“真值”是潜变量，真实作文没有这个上帝视角，"
      "人类评委本身就是不完美的参照；五档之外的评分体系（分项评分、评语质量）不在这里。")

out(**v)
