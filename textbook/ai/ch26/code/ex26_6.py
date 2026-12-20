"""算例 26.6.1：警报疲劳——特异度 99% 在连续监护里是个什么概念（26.6 节）。

一件事：**“特异度 99%”听起来几乎不会误报，可每分钟判一次的话，一天响十四次假警报。**

筛查是一个人判一次，监护是一个人一天判一千四百四十次。同一个特异度，
在后一种节奏下乘出来的假警报数完全是另一个量级。本算例把三个数算出来：
一天多少次假警报、要压到个位数特异度得多高、一条真警报周围陪着多少条假警报。

**显式假设**：一床，每分钟判一次（一天 1440 次）；一天 3 次真事件，每次持续 5 分钟；
灵敏度 95%。都不是任何真实监护设备的指标。
"""
import numpy as np

from _ch26 import (MINUTES_PER_DAY, false_alarms_per_day, monitor_day,
                   spec_for_budget)
from bookout import out

SENS = 0.95
SPEC = 0.99                 # **显式假设**
N_EVENTS, EVENT_MIN = 3, 5  # 一天 3 次真事件，每次 5 分钟——**显式假设**
EVENT_MINUTES = N_EVENTS * EVENT_MIN
NORMAL_MIN = MINUTES_PER_DAY - EVENT_MINUTES
BUDGET = 9                  # “个位数”的界：一天不超过 9 次

v = {"sens": SENS, "spec": SPEC, "minutes_per_day": MINUTES_PER_DAY,
     "n_events": N_EVENTS, "event_min": EVENT_MIN, "event_minutes": EVENT_MINUTES,
     "normal_minutes": NORMAL_MIN, "budget": BUDGET}

print(f"一床，每分钟判一次：一天 {MINUTES_PER_DAY:,} 次判定，其中 {EVENT_MINUTES} 分钟"
      f"确实在出事（{N_EVENTS} 次 × {EVENT_MIN} 分钟），其余 {NORMAL_MIN:,} 分钟是平稳的")
print(f"灵敏度 {SENS:.0%}、特异度 {SPEC:.0%}——**都是显式假设**\n")

# ---------- 一、一天多少次假警报
v["fa_day"] = false_alarms_per_day(SPEC, EVENT_MINUTES)
v["fa_hour"] = v["fa_day"] / 24.0
v["fa_week"] = v["fa_day"] * 7
v["ta_day"] = SENS * EVENT_MINUTES          # 真警报的分钟数（期望）
v["fa_per_ta"] = v["fa_day"] / v["ta_day"]
v["fa_per_event"] = v["fa_day"] / N_EVENTS
print(f"**一天的假警报：{NORMAL_MIN:,} × (1 − {SPEC}) = {v['fa_day']:.2f} 次**"
      f"（平均每 {60 / v['fa_hour']:.0f} 分钟一次，一周 {v['fa_week']:.0f} 次）")
assert v["fa_day"] > 10.0, \
    "99% 的特异度在每分钟采样下，一天的假警报必须超过十次——这是本算例的第一条结论"
assert v["fa_per_event"] > 4.0, "每一次真事件周围的假警报要多出好几倍"
print(f"而真事件一天只有 {N_EVENTS} 次（报警分钟 {v['ta_day']:.2f} 个）——"
      f"**每一次真事件周围陪着 {v['fa_per_event']:.1f} 次假警报**。"
      f"（换成按分钟数比是 {v['fa_per_ta']:.1f} 比 1，这个比值看起来温和，"
      f"只是因为一次真事件要连响 {EVENT_MIN} 分钟——"
      f"**看警报的人数的是“响了几回”，不是“响了几分钟”**。）")

# ---------- 二、要压到个位数，特异度得多高
grid = 1.0 - np.logspace(-1.5, -4.5, 601)          # 从 0.968 一路加密到 0.99997
fa = np.array([false_alarms_per_day(float(s), EVENT_MINUTES) for s in grid])
ok = np.flatnonzero(fa <= BUDGET)
v["spec_needed_grid"] = float(grid[ok[0]])
v["spec_needed"] = spec_for_budget(BUDGET, EVENT_MINUTES)     # 闭式
v["fp_rate_now"] = 1 - SPEC
v["fp_rate_needed"] = 1 - v["spec_needed"]
v["fp_rate_shrink"] = v["fp_rate_now"] / v["fp_rate_needed"]
assert abs(v["spec_needed_grid"] - v["spec_needed"]) < 2e-3, "扫描与闭式要对得上"
print(f"\n要把每天的假警报压到 {BUDGET} 次以内，特异度至少要 "
      f"**{v['spec_needed']:.5f}**（扫描扫到 {v['spec_needed_grid']:.5f}）——"
      f"假阳性率要从 {v['fp_rate_now']:.2%} 缩到 {v['fp_rate_needed']:.4%}，"
      f"小 {v['fp_rate_shrink']:.1f} 倍")
assert v["spec_needed"] > SPEC, "99% 不够用"

print("\n特异度        每天假警报   每周假警报   平均多久响一次（假的）")
for s in sorted((0.95, 0.99, 0.995, v["spec_needed"], 0.999, 0.9999)):
    f = false_alarms_per_day(s, EVENT_MINUTES)
    tag = f"{s:.5f}".rstrip("0")
    v[f"fa_at_{int(round((1 - s) * 1e6))}ppm"] = f
    mark = "  ← 个位数的门槛" if abs(s - v["spec_needed"]) < 1e-9 else ""
    gap = MINUTES_PER_DAY / f if f > 0 else float("inf")
    unit = f"{gap:.0f} 分钟" if gap < 1440 else f"{gap / 1440:.1f} 天"
    print(f"{tag:<13}{f:11.2f}{f * 7:13.1f}   {unit:<12}{mark}")

# ---------- 三、一条真警报周围有多少条假警报（扫特异度）
print(f"\n特异度        每天假警报   每次真事件陪着几条假的   每条真警报分钟陪几条")
for s in sorted((0.95, 0.99, 0.995, v["spec_needed"], 0.999)):
    f = false_alarms_per_day(s, EVENT_MINUTES)
    print(f"{s:<13.5f}{f:11.2f}{f / N_EVENTS:24.1f}{f / v['ta_day']:24.1f}")

# ---------- 四、模拟一整天，核对期望值，并看看“看警报的人”体验到什么
print(f"\n模拟 30 天（特异度 {SPEC}），核对期望值：")
fa_sim, ta_sim, caught = [], [], []
for d in range(30):
    r = monitor_day(SENS, SPEC, N_EVENTS, EVENT_MIN, seed=100 + d)
    fa_sim.append(r["false_alarm"])
    ta_sim.append(r["true_alarm"])
    caught.append(r["events_caught"])
v["fa_sim_mean"] = float(np.mean(fa_sim))
v["fa_sim_max"] = float(np.max(fa_sim))
v["ta_sim_mean"] = float(np.mean(ta_sim))
v["caught_rate"] = float(np.mean(caught)) / N_EVENTS
v["fa_sim_err"] = abs(v["fa_sim_mean"] - v["fa_day"])
print(f"  每天假警报：模拟平均 {v['fa_sim_mean']:.2f} 次（算出来 {v['fa_day']:.2f}，"
      f"差 {v['fa_sim_err']:.2f}），最多的一天 {v['fa_sim_max']:.0f} 次")
print(f"  每天真警报分钟：模拟平均 {v['ta_sim_mean']:.2f}；"
      f"{N_EVENTS} 次事件抓住 {v['caught_rate']:.0%}")
assert v["fa_sim_err"] < 2.0, "模拟要能核住期望值"

# ---------- 五、把它乘到一个病区上
BEDS = 20                   # 一个病区 20 床——**显式假设**
v["beds"] = BEDS
v["fa_ward_day"] = v["fa_day"] * BEDS
v["fa_ward_per_hour"] = v["fa_ward_day"] / 24.0
v["ward_minutes_between"] = 60.0 / v["fa_ward_per_hour"]
print(f"\n再乘上床位数：一个 {BEDS} 床的病区，一天 {v['fa_ward_day']:.0f} 次假警报，"
      f"平均每 {v['ward_minutes_between']:.1f} 分钟响一次假的。")
v["spec_needed_ward"] = spec_for_budget(BUDGET / BEDS, EVENT_MINUTES)
print(f"要让整个病区一天的假警报也落到个位数，每床的特异度得到 "
      f"{v['spec_needed_ward']:.6f}——**床位数直接乘进了对特异度的要求里**。")
assert v["spec_needed_ward"] > v["spec_needed"], "床越多，对单床特异度的要求越苛刻"

print(f"\n**三句话收口**：(1) 特异度 {SPEC:.0%} 在每分钟一判的节奏下，"
      f"一天 {v['fa_day']:.0f} 次假警报，是真事件次数的 {v['fa_per_event']:.1f} 倍；"
      f"(2) 要压到个位数，特异度得 {v['spec_needed']:.5f}；"
      f"(3) 报监护类模型的成绩，不能只报特异度，必须报**每天每床多少次假警报**——"
      f"这才是看警报的人承受的那个数。")

print("\n这个算例回答不了什么：真实的警报不是独立同分布的（一次体位变动会连响一串，"
      "所以“每天多少次”还要看怎么合并连续警报与设多长的静默期），"
      "而警报疲劳的后果——该响的时候没人理——本算例完全没有建模；"
      "本算例也没有比较任何设备与任何人的高下。")

out(**v)
