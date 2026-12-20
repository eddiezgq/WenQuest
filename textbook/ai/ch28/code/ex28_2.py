"""算例 28.2.1：离线最优不等于长期最好（28.2 节）。

一件事：**把点击排到最优，学完率就掉下来了。**

在线课程平台的目标不是点击，是**学完**；可“学完”要几周后才知道，而点击当场就有。
本算例把两种排序放在同一套用户、同一批课程、同一个推荐位数量下各跑一遍：

  * 排序甲：按**点击概率**从高到低（离线指标上的最优解，也是日志里最好训的那个目标）；
  * 排序乙：按**学完概率**从高到低（平台真正想要的那个）。

两种排序用的都是**真实的概率**（不是估计值），所以这里量的不是模型准不准，
而是**目标函数选错了会损失多少**——这一笔账与模型好坏无关。
"""
import numpy as np

from _ch28 import expose, make_platform, position_bias, topk
from bookout import out

K = 10
SEEDS = (0, 1, 2, 3)
v = {"k": K, "n_seeds": len(SEEDS)}

rows = {"click": [], "done": [], "mix": []}
for sd in SEEDS:
    P = make_platform(sd)
    rng = np.random.default_rng(sd + 2802)
    pc = P["p_click"]
    pd = P["p_done"]
    # 混合排序：点击概率 × 学完概率 = “这一条推荐带来一次学完”的概率（第三个参照）
    rank = {"click": pc, "done": pd, "mix": pc * pd}
    for tag, S in rank.items():
        r = expose(P, topk(S, K), np.random.default_rng(sd + 2802))
        rows[tag].append((r["ctr"], r["done_rate"], r["done_per_click"],
                          r["n_clicks"], r["n_dones"]))
    if sd == SEEDS[0]:
        v["n_users"], v["n_items"] = P["n_users"], P["n_items"]
        # 两个目标到底有多不一样：真实概率矩阵之间的相关系数
        v["corr_click_done"] = float(np.corrcoef(pc.ravel(), pd.ravel())[0, 1])
        v["corr_appeal_quality"] = float(np.corrcoef(P["appeal"], P["quality"])[0, 1])

agg = {t: np.mean(np.array(rows[t]), axis=0) for t in rows}
for t in rows:
    v[f"ctr_{t}"] = float(agg[t][0])
    v[f"done_rate_{t}"] = float(agg[t][1])
    v[f"done_per_click_{t}"] = float(agg[t][2])
    v[f"n_clicks_{t}"] = float(agg[t][3])
    v[f"n_dones_{t}"] = float(agg[t][4])

print(f"合成课程平台：{v['n_users']} 个用户、{v['n_items']} 门课，推荐位 {K} 条，"
      f"{len(SEEDS)} 个实例取平均")
print(f"标题吸引力与真实质量的相关系数 {v['corr_appeal_quality']:+.3f}（本平台里二者独立抽样）；"
      f"点击概率与学完概率的相关系数 {v['corr_click_done']:+.3f}"
      f"（**不是 0**：两者共用“主题匹配度”这一项）")

print("\n排序目标                       点击率     学完率    点进去之后学完的比例   总点击   总学完")
name = {"click": "按点击概率排（离线最优）", "done": "按学完概率排（真正要的）",
        "mix": "按点击×学完排（折中）"}
for t in ("click", "done", "mix"):
    print(f"{name[t]:<26}{v[f'ctr_{t}']:8.4f}{v[f'done_rate_{t}']:10.4f}"
          f"{v[f'done_per_click_{t}']:16.3f}{v[f'n_clicks_{t}']:11.0f}{v[f'n_dones_{t}']:9.0f}")

# ---------- 断言：点击最优的排序在学完上明显更差——但**按哪个口径量，差多少，差很远**
v["done_loss_pct"] = (1 - v["done_rate_click"] / v["done_rate_done"]) * 100      # 每个推荐位
v["dpc_loss_pct"] = (1 - v["done_per_click_click"] / v["done_per_click_done"]) * 100  # 每次点击
v["ctr_loss_pct"] = (1 - v["ctr_done"] / v["ctr_click"]) * 100
assert v["done_rate_click"] < v["done_rate_done"], \
    "按点击排的学完率必须低于按学完排——这是本节要钉住的结论"
assert v["dpc_loss_pct"] > 20.0, "“点进去之后学完的比例”上差距要明显"
print(f"\n**把点击排到最优：每次点击换来的学完低 {v['dpc_loss_pct']:.0f}%**"
      f"（{v['done_per_click_click']:.3f} 对 {v['done_per_click_done']:.3f}）；"
      f"反过来，按学完排的点击率低 {v['ctr_loss_pct']:.0f}%")

# **一条被自己的输出推翻的说法，照实写**：原本打算写“按点击排，学完率明显更差”。
# 按“每个推荐位的学完率”这个口径量，只差一点点——因为按学完排虽然课更好，但点都点不动。
v["two_yardsticks_ratio"] = v["dpc_loss_pct"] / max(v["done_loss_pct"], 1e-9)
assert v["done_loss_pct"] < 15.0, \
    "按每个推荐位量，两者的学完率差得并不大——这一条与直觉不同，照实报"
print(f"**但换一把尺子，这个结论就软了**：按“每个推荐位的学完率”量，两者只差 "
      f"{v['done_loss_pct']:.0f}%（{v['done_rate_click']:.4f} 对 {v['done_rate_done']:.4f}），"
      f"是按“每次点击”量的 1/{v['two_yardsticks_ratio']:.1f}。原因是按学完排的榜单"
      f"**点都点不动**：点击率低 {v['ctr_loss_pct']:.0f}%，好课没人点，学完数也上不去。")

v["mix_is_best_dones"] = bool(v["n_dones_mix"] >= max(v["n_dones_click"], v["n_dones_done"]))
v["mix_gain_vs_click_pct"] = (v["n_dones_mix"] / v["n_dones_click"] - 1) * 100
v["mix_gain_vs_done_pct"] = (v["n_dones_mix"] / v["n_dones_done"] - 1) * 100
assert v["mix_is_best_dones"], "既然两头都不对，折中应当最好——否则本节的处方不成立"
print(f"**所以本节的处方不是“改排学完”，是“排点击×学完”**：折中的总学完数比按点击排多 "
      f"{v['mix_gain_vs_click_pct']:.0f}%、比按学完排还多 {v['mix_gain_vs_done_pct']:.0f}%，"
      f"而点击率只比点击最优低 {(1 - v['ctr_mix'] / v['ctr_click']) * 100:.0f}%。")

# ---------- 看一眼两种排序到底推了什么样的课
P = make_platform(SEEDS[0])
L_click = topk(P["p_click"], K)
L_done = topk(P["p_done"], K)
for tag, L in (("click", L_click), ("done", L_done)):
    v[f"appeal_{tag}"] = float(P["appeal"][L].mean())
    v[f"quality_{tag}"] = float(P["quality"][L].mean())
    v[f"overlap_{tag}"] = float(np.mean([len(set(a) & set(b)) / K
                                         for a, b in zip(L_click, L_done)]))
print(f"\n被推上来的课：按点击排的平均吸引力 {v['appeal_click']:.3f}、平均质量 {v['quality_click']:.3f}；"
      f"按学完排的平均吸引力 {v['appeal_done']:.3f}、平均质量 {v['quality_done']:.3f}")
print(f"两张榜单平均只有 {v['overlap_click'] * K:.1f} / {K} 条重合")
assert v["quality_done"] > v["quality_click"], "按学完排，榜上的课质量应当更高"
assert v["appeal_click"] > v["appeal_done"], "按点击排，榜上的课标题更好看"

# ---------- 这笔账要等多久才看得见
v["pos_bias_first"] = float(position_bias(K)[0])
v["pos_bias_last"] = float(position_bias(K)[-1])
v["delay_weeks"] = 3
print(f"\n位置偏置：第 1 位的曝光权重 {v['pos_bias_first']:.2f}，第 {K} 位只有 "
      f"{v['pos_bias_last']:.2f}——同一门课换个位置，点击数差 "
      f"{v['pos_bias_first'] / v['pos_bias_last']:.1f} 倍")
print(f"**要命的是时间差**：点击当天就入库，学完要等约 {v['delay_weeks']} 周。"
      f"按点击做 A/B 实验，一周出结果、指标还涨；按学完做，要等一个季度。"
      f"于是“点击最优”不是谁糊涂，是**它是唯一当场能优化的那个目标**。")

print("\n这个算例回答不了什么：这里两种排序用的都是真实概率，现实中两者都要先估，"
      "而学完概率的样本量比点击少一个量级，估不准本身又是一层损失；"
      "本算例也没有把“学完”换算成续费、口碑或别的长期收益——真平台的目标函数比两层还多。")

out(**v)
