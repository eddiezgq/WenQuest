"""30.4 节的图：预警阈值与狼来了（算例 30.4.1）。

图 30.4.1：阈值从严（右）到松（左）扫描的两条曲线——只看命中率 POD（左轴），
与算上居民响应率之后“真正被响应的命中次数”（右轴）；两个最优点各标一个点。
响应率那三个参数（decay、recover、floor）是本书的假设，不是实测。
数全部取自 ex30_6 现算的结果（直接导入该算例，不另抄一份）。
"""
import contextlib
import io

import numpy as np

import bookout
from bookout import COLORS, T, figure, style

with contextlib.redirect_stdout(io.StringIO()):
    import ex30_6 as ex
v, base, THR = ex.v, ex.base, ex.THR
bookout._values.clear()

plt = style()
C = COLORS
fig, a = plt.subplots(figsize=(9.6, 5.0))
a2 = a.twinx()

l1, = a.plot(THR, base["pod"] * 100, "-", color=C["x"], lw=2.0, label=T("命中率 POD（左轴）", "hit rate POD (left axis)"))
l2, = a2.plot(THR, base["eff"], "-", color=C["z"], lw=2.0, label=T("被响应的命中次数（右轴）", "hits that residents respond to (right axis)"))
a.set_xlim(THR[0], THR[-1])
a.set_xlabel(T("预警阈值（预报信号 ≥ 阈值就发；越往右越严，发得越少）", "warning threshold (issue when signal >= threshold; further right = stricter, fewer warnings)"))
a.set_ylabel(T("命中率 POD（%）", "hit rate POD (%)"), color=C["x"])
a2.set_ylabel(T(f"被响应的命中次数（每串 {v['n_events']} 个时刻）", f"responded hits (per series of {v['n_events']} moments)"), color=C["z"])
a.set_ylim(0, 108)
a2.set_ylim(0, 140)

ip, ie = int(np.argmin(np.abs(THR - v["thr_pod"]))), int(np.argmin(np.abs(THR - v["thr_eff"])))
a.scatter([THR[ip]], [base["pod"][ip] * 100], s=70, color=C["x"], zorder=6, edgecolor="white")
a2.scatter([THR[ie]], [base["eff"][ie]], s=70, color=C["z"], zorder=6, edgecolor="white")
a.annotate(T(f"只看命中率的最优点：阈值 {THR[ip]:.1f}（扫描下界）\nPOD {base['pod'][ip] * 100:.0f}%，发出 {v['warn_at_pod']:.0f} 次，其中空报 {v['fa_at_pod']:.0f}\n"
             f"响应率被压到 {v['resp_at_pod']:.2f}，被响应的命中只有 {v['eff_at_pod']:.0f}",
             f"best by hit rate alone: threshold {THR[ip]:.1f} (lower end of the scan)\nPOD {base['pod'][ip] * 100:.0f}%, {v['warn_at_pod']:.0f} warnings, {v['fa_at_pod']:.0f} false\n"
             f"response rate pushed down to {v['resp_at_pod']:.2f}; responded hits only {v['eff_at_pod']:.0f}"),
           (THR[ip], base["pod"][ip] * 100), xytext=(-0.9, 28), textcoords="data", fontsize=8, color=C["x"],
           bbox=dict(fc="white", ec="none", alpha=0.88, pad=1.5), arrowprops=dict(arrowstyle="-", color=C["x"], lw=0.7))
a2.annotate(T(f"算上响应率的最优点：阈值 {THR[ie]:.1f}\nPOD 降到 {base['pod'][ie] * 100:.0f}%（少 {v['pod_loss_pts']:.0f} 个百分点），"
              f"预警只发 {v['warn_at_eff']:.0f} 次（1/{v['warn_ratio']:.1f}）\n响应率 {v['resp_at_eff']:.2f}，被响应的命中 {v['eff_at_eff']:.0f}（多 {v['eff_gain_pct']:.0f}%）",
              f"best once response is counted: threshold {THR[ie]:.1f}\nPOD down to {base['pod'][ie] * 100:.0f}% ({v['pod_loss_pts']:.0f} points less), "
              f"only {v['warn_at_eff']:.0f} warnings (1/{v['warn_ratio']:.1f})\nresponse rate {v['resp_at_eff']:.2f}; responded hits {v['eff_at_eff']:.0f} ({v['eff_gain_pct']:.0f}% more)"),
            (THR[ie], base["eff"][ie]), xytext=(26, 20), textcoords="offset points", fontsize=8, color=C["z"],
            bbox=dict(fc="white", ec="none", alpha=0.88, pad=1.5), arrowprops=dict(arrowstyle="-", color=C["z"], lw=0.7))
fig.text(0.5, -0.02, T(f"响应率的三个参数是假设，不是实测：每次空报响应率 ×(1−{v['decay_main']})，命中后向 {v['start_main']} 恢复 {v['recover_main']} 的缺口，下限 {v['floor_main']}。\n"
                     f"换 decay、recover 各取几档，最优阈值在 {v['thr_eff_interior_min']:.1f}—{v['thr_eff_interior_max']:.1f} 之间移动；floor 取到 0.40 时最优点跳到“全发”。",
                     f"The three response-rate parameters are assumptions, not measurements: each false alarm multiplies the rate by (1-{v['decay_main']}), a hit restores {v['recover_main']} of the gap to {v['start_main']}, floor {v['floor_main']}.\n"
                     f"Varying decay and recover moves the optimum within {v['thr_eff_interior_min']:.1f}-{v['thr_eff_interior_max']:.1f}; at floor 0.40 it jumps to 'warn on everything'."),
       ha="center", va="top", fontsize=8, color=C["muted"])
a.set_title(T("阈值扫描：只看命中率，越松越好；算上居民响应，最优点往严的一边移", "threshold scan: by hit rate alone looser is better; with resident response the optimum moves stricter"), fontsize=9.8)
a.legend(handles=[l1, l2], fontsize=7.8, loc="upper right", bbox_to_anchor=(1.0, 0.99), framealpha=0.92)
a.grid(alpha=0.25, lw=0.5)

fig.tight_layout()
figure(fig, "fig30_6_1")
