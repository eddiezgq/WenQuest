"""算例 30.4.1：预警阈值与狼来了（30.4 节）。

一件事：**只看命中率，阈值越松越好；一旦算上居民的响应率，最优阈值就要往严的方向移。**

一串“要不要发预警”的时刻（`make_hazard`）：灾害是否真的发生，以及一个有噪声的预报信号；
阈值越低发得越多。用 `warning_skill` 给出命中率 POD、空报比 FAR、临界成功指数 CSI 与发出的次数；
再用 `cry_wolf` 把同样的阈值扫描接上居民响应：**连续虚警让响应率下降，命中的预警把它拉回一点**，
报最终响应率与**真正被响应的命中次数**（effective_hits，这才是预警系统的产出）。

**`cry_wolf` 的三个参数（decay、recover、floor）是本书的显式假设，没有核到任何原始值，不是实测。**
所以最后做敏感性分析：decay 取 0.05 / 0.12 / 0.25，再各动一下 recover 与 floor，
看最优阈值移动的范围。

写在跑之前的打算（跑完后哪些被推翻，在输出里逐条写明）：
  (1) 命中率 POD 随阈值降低单调上升，只看它阈值越松越好；
  (2) 算上响应率之后，真正被响应的命中次数在中间某个阈值最大，阈值比 POD 的最优点严得多；
  (3) 最优阈值对 decay 敏感：decay 越大，最优阈值越严；
  (4) 响应率最优阈值与 CSI 最优阈值大致重合；
  (5) “最优阈值比 POD 严”这一条，对三个假设参数的任何取值都成立。
"""
import numpy as np

from _ch30 import cry_wolf, make_hazard, pct_change, warning_skill
from bookout import out

SEEDS = tuple(range(10))
THR = np.round(np.arange(-1.0, 3.501, 0.1), 2)
DECAYS = (0.05, 0.12, 0.25)
v = {"n_seeds": len(SEEDS), "thr_lo": float(THR[0]), "thr_hi": float(THR[-1]), "thr_step": 0.1,
     "decays": list(DECAYS)}
h0 = make_hazard(0)
v["n_events"], v["base_rate_pct"] = h0["n"], h0["base_rate"] * 100
v["signal_gap"] = 1.6                      # make_hazard 里真实灾害时信号的均值抬升（signal = 1.6 × truth + 噪声）
n_true = float(np.mean([make_hazard(s)["truth"].sum() for s in SEEDS]))
v["n_true_events"] = n_true
print(f"{v['n_events']} 个时刻，灾害发生率 {v['base_rate_pct']:.0f}%（平均每串 {n_true:.0f} 次真实灾害）；预报信号 = 真实灾害时 +{v['signal_gap']} 再加标准差 1 的噪声；"
      f"阈值从 {THR[0]:.1f} 扫到 {THR[-1]:.1f}，步长 {v['thr_step']}；{len(SEEDS)} 串平均。\n")


def sweep(decay=0.12, recover=0.25, floor=0.15):
    out_ = {k: np.zeros(THR.size) for k in ("pod", "far", "csi", "n_warn", "fa", "resp", "eff", "hits")}
    for s in SEEDS:
        h = make_hazard(s)
        for i, t in enumerate(THR):
            w = warning_skill(h["truth"], h["signal"], t)
            c = cry_wolf(h["truth"], h["signal"], t, decay=decay, recover=recover, floor=floor)
            out_["pod"][i] += w["pod"]; out_["far"][i] += w["far"]; out_["csi"][i] += w["csi"]
            out_["n_warn"][i] += w["n_warn"]; out_["fa"][i] += w["false_alarm"]
            out_["resp"][i] += c["final_response"]; out_["eff"][i] += c["effective_hits"]; out_["hits"][i] += c["hits"]
    return {k: x / len(SEEDS) for k, x in out_.items()}


S = {d: sweep(decay=d) for d in DECAYS}
base = S[0.12]
v["decay_main"] = 0.12
v["recover_main"], v["floor_main"], v["start_main"] = 0.25, 0.15, 0.90
print("--- 阈值扫描（cry_wolf：decay = 0.12、recover = 0.25、floor = 0.15、start = 0.90，**均为假设**）---")
print("阈值   发出次数  其中空报   POD    FAR    CSI   最终响应率   被响应的命中次数  占真实灾害")
show = [-1.0, -0.2, 0.2, 0.6, 1.0, 1.4, 1.8, 2.2, 2.6, 3.0]
for t in show:
    i = int(np.argmin(np.abs(THR - t)))
    k = f"{int(round(t * 10)):+d}".replace("+", "p").replace("-", "m")
    v[f"warn_{k}"], v[f"fa_{k}"], v[f"pod_{k}"], v[f"far_{k}"], v[f"csi_{k}"] = (float(base["n_warn"][i]), float(base["fa"][i]),
        float(base["pod"][i]), float(base["far"][i]), float(base["csi"][i]))
    v[f"resp_{k}"], v[f"eff_{k}"] = float(base["resp"][i]), float(base["eff"][i])
    v[f"effshare_{k}"] = float(base["eff"][i] / n_true)
    print(f"{t:>5.1f}{base['n_warn'][i]:9.0f}{base['fa'][i]:9.0f}{base['pod'][i]:8.2f}{base['far'][i]:7.2f}{base['csi'][i]:7.2f}"
          f"{base['resp'][i]:11.2f}{base['eff'][i]:16.1f}{base['eff'][i] / n_true:12.1%}")

# ---------- 最优点
i_pod = int(np.argmax(base["pod"]))                      # POD 单调降，最大在扫描下界
i_csi = int(np.argmax(base["csi"]))
i_eff = int(np.argmax(base["eff"]))
v["thr_pod"], v["thr_csi"], v["thr_eff"] = float(THR[i_pod]), float(THR[i_csi]), float(THR[i_eff])
v["pod_at_pod"], v["pod_at_eff"], v["pod_at_csi"] = float(base["pod"][i_pod]), float(base["pod"][i_eff]), float(base["pod"][i_csi])
v["warn_at_pod"], v["warn_at_eff"] = float(base["n_warn"][i_pod]), float(base["n_warn"][i_eff])
v["fa_at_pod"], v["fa_at_eff"] = float(base["fa"][i_pod]), float(base["fa"][i_eff])
v["eff_at_pod"], v["eff_at_eff"] = float(base["eff"][i_pod]), float(base["eff"][i_eff])
v["resp_at_pod"], v["resp_at_eff"] = float(base["resp"][i_pod]), float(base["resp"][i_eff])
v["eff_gain_pct"] = pct_change(v["eff_at_eff"], v["eff_at_pod"])
v["pod_loss_pts"] = (v["pod_at_pod"] - v["pod_at_eff"]) * 100
v["warn_ratio"] = v["warn_at_pod"] / v["warn_at_eff"]
v["pod_monotone"] = bool(np.all(np.diff(base["pod"]) <= 1e-9))
v["pod_at_pod_is_min_thr"] = bool(i_pod == 0)
print("\n--- 三个“最优”：按谁来挑 ---")
print(f"按 POD 挑：阈值 {v['thr_pod']:.1f}（扫描下界；POD 随阈值单调{'下降' if v['pod_monotone'] else '变化（非单调）'}），POD {v['pod_at_pod']:.2f}，"
      f"发出 {v['warn_at_pod']:.0f} 次预警（其中空报 {v['fa_at_pod']:.0f}），最终响应率 {v['resp_at_pod']:.2f}，被响应的命中 {v['eff_at_pod']:.1f}")
print(f"按 CSI 挑：阈值 {v['thr_csi']:.1f}，POD {v['pod_at_csi']:.2f}，CSI {base['csi'][i_csi]:.2f}")
print(f"按“被响应的命中次数”挑：阈值 {v['thr_eff']:.1f}，POD {v['pod_at_eff']:.2f}（比 POD 最优点低 {v['pod_loss_pts']:.0f} 个百分点），"
      f"发出 {v['warn_at_eff']:.0f} 次（少到 1/{v['warn_ratio']:.1f}），其中空报 {v['fa_at_eff']:.0f}，最终响应率 {v['resp_at_eff']:.2f}，"
      f"被响应的命中 {v['eff_at_eff']:.1f}（比 POD 最优点多 {v['eff_gain_pct']:.0f}%）")
v["shift_thr"] = v["thr_eff"] - v["thr_pod"]
print(f"**两个最优点差 {v['shift_thr']:.1f} 个信号单位**（真实灾害时信号只比平时高 {v['signal_gap']}）：这是整个信号分布差距的 {v['shift_thr'] / v['signal_gap']:.1f} 倍——"
      f"POD 的“最优”是**对所有时刻都发预警**。")
# 曲线平坦度
near = THR[base["eff"] >= 0.95 * base["eff"].max()]
v["eff_flat_lo"], v["eff_flat_hi"] = float(near.min()), float(near.max())
print(f"被响应的命中次数在阈值 {v['eff_flat_lo']:.1f}—{v['eff_flat_hi']:.1f} 之间都在最大值的 95% 以上：最优是一段平台，不是一个尖点。")
assert v["pod_monotone"] and v["pod_at_pod_is_min_thr"], "POD 应随阈值升高单调下降，最优在扫描下界"
assert v["thr_eff"] - v["thr_pod"] > 1.5, "响应率最优阈值应比 POD 最优点严得多"
assert v["eff_at_eff"] > 1.2 * v["eff_at_pod"], "响应率最优点的被响应命中应比 POD 最优点多两成以上"
assert 0.05 < base["resp"][i_pod] < 0.4, "阈值扫到最松时响应率应被压得很低"

# ---------- 敏感性
print("\n--- 敏感性：这三个参数都是假设，最优阈值挪多远？ ---")
print("参数组合                              最优阈值  被响应的命中(最大)  该处发出次数   该处最终响应率")
rows = [("decay 0.05（recover 0.25, floor 0.15）", dict(decay=0.05)),
        ("decay 0.12（recover 0.25, floor 0.15）", dict(decay=0.12)),
        ("decay 0.25（recover 0.25, floor 0.15）", dict(decay=0.25)),
        ("recover 0.10（decay 0.12, floor 0.15）", dict(recover=0.10)),
        ("recover 0.50（decay 0.12, floor 0.15）", dict(recover=0.50)),
        ("floor 0.05（decay 0.12, recover 0.25）", dict(floor=0.05)),
        ("floor 0.40（decay 0.12, recover 0.25）", dict(floor=0.40))]
opt = {}
for name, kw in rows:
    R = S[kw["decay"]] if list(kw) == ["decay"] else sweep(**kw)
    i = int(np.argmax(R["eff"]))
    opt[name] = (float(THR[i]), float(R["eff"][i]), float(R["n_warn"][i]), float(R["resp"][i]), kw)
    print(f"{name:<40}{THR[i]:8.1f}{R['eff'][i]:16.1f}{R['n_warn'][i]:14.0f}{R['resp'][i]:14.2f}")
dec_opts = [opt[n][0] for n, kw in rows[:3]]
v["thr_eff_decay005"], v["thr_eff_decay012"], v["thr_eff_decay025"] = dec_opts
v["thr_eff_decay_range"] = float(max(dec_opts) - min(dec_opts))
v["thr_eff_recover010"], v["thr_eff_recover050"] = opt[rows[3][0]][0], opt[rows[4][0]][0]
v["thr_eff_floor005"], v["thr_eff_floor040"] = opt[rows[5][0]][0], opt[rows[6][0]][0]
interior = [opt[n][0] for n, kw in rows if opt[n][0] > v["thr_pod"] + 0.5]
v["n_groups"], v["n_groups_interior"] = len(rows), len(interior)
v["thr_eff_interior_min"], v["thr_eff_interior_max"] = float(min(interior)), float(max(interior))
print(f"\ndecay 三档下最优阈值：{v['thr_eff_decay005']:.1f} / {v['thr_eff_decay012']:.1f} / {v['thr_eff_decay025']:.1f}，移动范围 {v['thr_eff_decay_range']:.1f}；"
      f"recover 0.10 / 0.50：{v['thr_eff_recover010']:.1f} / {v['thr_eff_recover050']:.1f}。")
print(f"{v['n_groups']} 组假设里有 {v['n_groups_interior']} 组最优阈值落在中间（{v['thr_eff_interior_min']:.1f}—{v['thr_eff_interior_max']:.1f}），"
      f"**有 {v['n_groups'] - v['n_groups_interior']} 组不是**：floor = 0.40 时最优阈值是 {v['thr_eff_floor040']:.1f}（扫描下界，即全都发）。")
print("**为什么**：floor 是响应率的下限。floor 高到一定程度，连续虚警再多，居民仍有 floor 的概率响应，“多发几次”的收益盖过响应率下降的损失；"
      "这时按“被响应的命中次数”挑，最优就是把阈值调到最松——**这恰恰暴露了这个目标函数的缺陷：它只算命中，不算空报本身的代价**（见下面“回答不了什么”）。")
# 找最优阈值从“中间”跳到“全发”的 floor
print("\nfloor 细扫（decay 0.12, recover 0.25）：")
v["floor_scan"], v["floor_scan_thr"] = [], []
for fl in (0.05, 0.15, 0.25, 0.30, 0.35, 0.40):
    R = sweep(floor=fl)
    i = int(np.argmax(R["eff"]))
    v["floor_scan"].append(fl); v["floor_scan_thr"].append(float(THR[i]))
    print(f"   floor {fl:.2f}：最优阈值 {THR[i]:.1f}，发出 {R['n_warn'][i]:.0f} 次，被响应的命中 {R['eff'][i]:.1f}")
jump = [fl for fl, t in zip(v["floor_scan"], v["floor_scan_thr"]) if t <= v["thr_pod"] + 0.5]
v["floor_jump"] = float(min(jump)) if jump else None
loose = [fl for fl, t in zip(v["floor_scan"], v["floor_scan_thr"]) if t < 0.5]
v["floor_loose_start"] = float(min(loose)) if loose else None
print(f"最优阈值从 floor = {v['floor_loose_start']} 起开始明显变松（降到 {v['floor_scan_thr'][v['floor_scan'].index(v['floor_loose_start'])] + 0.0:.1f} 左右），"
      f"在 floor ≥ {v['floor_jump']} 时跳到“全发”——**结论“最优阈值比 POD 严”并不对三个参数都稳**，只在 floor 不太高时成立。")

# ---------- 原本打算 vs 实测
print("\n--- 原本打算写什么、实测是什么 ---")
print(f"(1) POD 随阈值降低单调上升：实测成立（最松时 POD = {v['pod_at_pod']:.2f}）。")
print(f"(2) 被响应的命中在中间某阈值最大、比 POD 最优点严得多：实测成立，最优阈值 {v['thr_eff']:.1f}，POD 最优点 {v['thr_pod']:.1f}。")
mono = dec_opts[0] <= dec_opts[1] <= dec_opts[2]
v["decay_monotone"] = bool(mono)
print(f"(3) decay 越大，最优阈值越严：{'成立' if mono else '不成立'}（{v['thr_eff_decay005']:.1f} → {v['thr_eff_decay012']:.1f} → {v['thr_eff_decay025']:.1f}）。")
v["thr_gap_csi_eff"] = v["thr_eff"] - v["thr_csi"]
v["thr_gap_csi_eff_decay025"] = v["thr_eff_decay025"] - v["thr_csi"]
print(f"(4) 响应率最优阈值与 CSI 最优阈值大致重合：CSI 最优阈值 {v['thr_csi']:.1f}；响应率最优在 decay = 0.12 时 {v['thr_eff']:.1f}"
      f"（比 CSI 的松 {-v['thr_gap_csi_eff']:.1f}），decay = 0.25 时 {v['thr_eff_decay025']:.1f}（与 CSI 差 {v['thr_gap_csi_eff_decay025']:+.1f}）。")
if abs(v["thr_gap_csi_eff"]) >= 0.3:
    print(f"    **与预想不完全一致**：decay 小时响应率最优点比 CSI 最优点**松**。一个解释：CSI 对每一次空报一视同仁地惩罚，而响应率有恢复——"
          f"空报之后下一次命中还能把响应率拉回一点，所以惩罚比 CSI 假设的轻；只有 decay 大到 {DECAYS[-1]} 时两者才靠拢。"
          f"**改成这样写**：CSI 最优点是响应率最优点的一个参考，不是替代；哪个更接近真实，取决于居民的 decay——而这正是没有核到的参数。")
else:
    print("    大致重合，成立。")
assert v["decay_monotone"], "decay 越大，最优阈值越严（或相等）"
assert v["n_groups_interior"] == v["n_groups"] - 1 and v["thr_eff_floor040"] <= v["thr_pod"] + 0.5, "实测：只有 floor = 0.40 这一组跳到“全发”"
assert v["floor_jump"] is not None and v["floor_jump"] > 0.15, "最优阈值跳到“全发”的 floor 应高于默认值"
print(f"(5) “最优阈值比 POD 严”对任何取值都成立：**不成立**。{v['n_groups']} 组里有 {v['n_groups'] - v['n_groups_interior']} 组例外（floor ≥ {v['floor_jump']}）。"
      f"**改成这样写**：结论依赖响应率下限；floor 高时，只数“被响应的命中”会鼓励多发，必须把空报的直接代价也放进目标。")
assert v["thr_eff_decay_range"] >= 0.2, "三档 decay 下最优阈值应有可见的移动"

print("\n这个算例回答不了什么：响应率动力学只有三个显式假设的参数，没有任何一个核到真实居民的数据，连“连续虚警让响应率按比例下降”这个形状本身也是假设；"
      "目标只有“被响应的命中次数”一项，没有给漏报的后果（伤亡、损失）和空报的成本（停工、疏散的代价）赋值——"
      "真实的最优阈值要把这两笔成本放进来，那是各地应急部门的决策，不是这个程序能给出的；"
      "预报信号是“灾害时均值抬高 1.6、噪声标准差 1”的玩具分布，真实预报的可分性、不同灾种的发生率差得很远；"
      "也没有区分预警等级（蓝、黄、橙、红）——这里只有发与不发两档。")

out(**{k.replace(".", "p"): x for k, x in v.items()})
