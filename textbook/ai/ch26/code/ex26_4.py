"""算例 26.4.1：分割指标的陷阱——按像素算和按病灶算是两回事（26.4 节）。

两件事：

1. **同一批预测，按像素算 Dice 0.95，按病灶算只发现了六成半。** 原因不神秘：
   大病灶的像素多，它在像素池子里说了算；漏掉的那些小病灶一共也没几个像素，
   在 Dice 里几乎不占分量。可是在临床上，漏一处病灶就是漏一处，不按像素数算。
2. **Dice 对小病灶苛刻得离谱。** 同样偏 1 个像素，100 像素的病灶掉 1 个点，
   5 像素的病灶掉 20 个点。于是“Dice 低”在小病灶上既可能意味着真的分错了，
   也可能只是边界差一格——这两件事报告里看不出来。

**显式假设**：一维扫描线长 512；小病灶 4—8 像素、大病灶 60—120 像素，小病灶占六成；
命中的病灶整体平移 1 个像素；小病灶有 55% 的概率被整个漏掉；
每条线有 8% 的概率多报一处假病灶。都是假设出来的行为，不是任何真实模型的表现。
"""
import numpy as np

from _ch26 import (dice, dice_shift, lesion_case, lesion_scene, lesion_scores,
                   pixel_scores)
from bookout import out

OFFSET = 1
cases = lesion_scene(n_cases=600, length=512, seed=5, small_frac=0.6,
                     offset_px=OFFSET, miss_small_p=0.55)
v = {"n_cases": len(cases), "offset_px": OFFSET,
     "small_frac": float(np.mean([c["small"] for c in cases]))}

px = pixel_scores(cases)
le = lesion_scores(cases, hit_iou=0.1)
v["pixel_dice"] = px["dice"]
v["pixel_sens"] = px["sens"]
v["lesion_sens"] = le["sens"]
v["lesion_miss"] = float(le["miss"])
v["lesion_n"] = float(le["n_lesion"])
v["false_per_case"] = le["false_per_case"]

print(f"{v['n_cases']} 条扫描线，每条一处病灶，其中小病灶占 {v['small_frac']:.0%}；"
      f"命中的病灶整体偏 {OFFSET} 个像素\n")
print(f"**按像素算**：Dice {v['pixel_dice']:.3f}，像素层面的查全率 {v['pixel_sens']:.3f}")
print(f"**按病灶算**：{le['n_lesion']} 处病灶发现 {le['hit']} 处，查全率 "
      f"{v['lesion_sens']:.3f}，漏掉 {le['miss']:.0f} 处；每条线多报 "
      f"{v['false_per_case']:.3f} 处假病灶")

v["metric_gap"] = v["pixel_dice"] - v["lesion_sens"]
v["metric_ratio"] = (1 - v["lesion_sens"]) / (1 - v["pixel_dice"])
assert v["metric_gap"] > 0.2, "两种口径的数必须明显不同——这是本算例的第一条结论"
print(f"\n**两个数差 {v['metric_gap']:.3f}。** 按像素说“只错了 "
      f"{(1 - v['pixel_dice']) * 100:.1f}%”，按病灶说“漏了 "
      f"{(1 - v['lesion_sens']) * 100:.0f}%”——后者是前者的 {v['metric_ratio']:.0f} 倍。")

# ---------- 漏掉的都是谁
small = [c for c in cases if c["small"]]
big = [c for c in cases if not c["small"]]
v["n_small"], v["n_big"] = float(len(small)), float(len(big))
v["miss_small_pct"] = 100.0 * float(np.mean([c["missed"] for c in small]))
v["miss_big_pct"] = 100.0 * float(np.mean([c["missed"] for c in big]))
v["small_pixel_share_pct"] = 100.0 * sum(c["size"] for c in small) / sum(
    c["size"] for c in cases)
print(f"漏掉的都是谁：小病灶漏 {v['miss_small_pct']:.0f}%，大病灶漏 {v['miss_big_pct']:.0f}%；"
      f"而小病灶虽然占了 {v['small_frac']:.0%} 的**处数**，只占 "
      f"{v['small_pixel_share_pct']:.1f}% 的**像素**")
assert v["small_pixel_share_pct"] < 20.0, \
    "小病灶占的像素份额很小——这正是它们在像素口径下被抹掉的原因"
print("**这就是全部机关**：像素口径按像素数给权重，临床按处数给权重，两种权重差了一个数量级。")

# ---------- 两种口径各自算的“小病灶分册”
px_small = pixel_scores(small)
px_big = pixel_scores(big)
le_small = lesion_scores(small, hit_iou=0.1)
le_big = lesion_scores(big, hit_iou=0.1)
v["pixel_dice_small"], v["pixel_dice_big"] = px_small["dice"], px_big["dice"]
v["lesion_sens_small"], v["lesion_sens_big"] = le_small["sens"], le_big["sens"]
print(f"\n分册报：小病灶 像素 Dice {v['pixel_dice_small']:.3f} / 病灶查全率 "
      f"{v['lesion_sens_small']:.3f}；大病灶 像素 Dice {v['pixel_dice_big']:.3f} / "
      f"病灶查全率 {v['lesion_sens_big']:.3f}")
print("**按大小分册报一次，两种口径在小病灶上都难看了**——"
      "总的 Dice 0.95 是大病灶一家撑起来的。")

# ---------- 二、Dice 对病灶大小有多敏感（闭式 + 数值双算）
print(f"\n同样偏 {OFFSET} 个像素，不同大小的病灶各掉多少分（闭式 1 − offset/size）：")
print("病灶大小(像素)    偏1像素后的Dice   掉了几个点    偏2像素后的Dice   掉了几个点")
SIZES = (4, 5, 8, 12, 20, 40, 60, 100, 200)
for s in SIZES:
    d1 = dice_shift(s, 1)
    d2 = dice_shift(s, 2)
    # 数值核对：真画出两条线来算一遍
    g_, p_ = lesion_case(400, 100, s, 101, s)
    assert abs(dice(g_, p_) - d1) < 1e-12, "闭式与数值必须一致"
    v[f"dice_off1_s{s}"] = d1
    v[f"dice_off2_s{s}"] = d2
    print(f"{s:>10}{d1:19.4f}{(1 - d1) * 100:13.1f}{d2:18.4f}{(1 - d2) * 100:13.1f}")

v["drop_small_pts"] = (1 - v["dice_off1_s5"]) * 100
v["drop_big_pts"] = (1 - v["dice_off1_s100"]) * 100
v["sensitivity_ratio"] = v["drop_small_pts"] / v["drop_big_pts"]
assert v["sensitivity_ratio"] > 10.0, \
    "同样偏 1 像素，小病灶的 Dice 掉得要比大病灶敏感一个数量级以上"
print(f"\n**同样偏 {OFFSET} 个像素：5 像素的病灶掉 {v['drop_small_pts']:.0f} 个点，"
      f"100 像素的病灶只掉 {v['drop_big_pts']:.0f} 个点——敏感度差 "
      f"{v['sensitivity_ratio']:.0f} 倍。**")

# 反过来问：要让 Dice 不低于 0.9，病灶至少要多大（闭式：size ≥ offset/0.1）
for thr_d in (0.90, 0.95):
    key = f"min_size_for_dice{int(thr_d * 100)}"
    v[key] = OFFSET / (1 - thr_d)
    print(f"要在偏 {OFFSET} 像素的情况下还保住 Dice ≥ {thr_d:.2f}，病灶至少要 "
          f"{v[key]:.0f} 像素——比本场景里所有小病灶都大")
assert v["min_size_for_dice90"] > max(c["size"] for c in small), \
    "本场景的小病灶再怎么分也达不到 Dice 0.9，哪怕只差一格"
print("**所以在小病灶上拿 Dice 当验收线，等于在考一件它测不出来的事。**"
      "小目标该报的是“发现了没有”（按病灶的查全率）和“每张多报几处”，不是 Dice。")

print("\n这个算例回答不了什么：真实分割是三维的，边界本身在不同读片人之间就有分歧"
      "（所以“真值”自己带误差），而且“偏一格”和“分错形状”在真实失败里是混在一起的；"
      "本算例的一维玩具把失败方式简化成“整体平移”和“整个漏掉”两种，"
      "好让两种口径能在同一批预测上对照。本算例也没有比较任何模型与任何人的高下。")

out(**v)
