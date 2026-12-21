"""动画 30.1.1（配图 30.1.1）：一条干线的绿波——主路畅通的同时，支路的队伍怎么长起来。

五段：
1. 一条干线、四个路口：车队在主路上走绿波（主路连续绿灯），画面上同时让支路的队伍长起来。
   这一段是示意，不是仿真回放——车数、队长只表示方向；
2. 把算例 30.3 的两个数摆出来：把绿信比从“按流量比分配”（0.77）偏向主路 0.8 之后，
   主路延误降多少、支路涨多少（路口主路流量 1000 辆/小时，饱和度 0.72，没有过饱和）；
3. 换个说法问：那“总平均延误”呢？它几乎没动（还略涨），把一降一涨抹平成一个小数——
   这就是本章口径第 2 条：凡报总体，必报分组。再看过饱和那一档：总平均 −1.7%，
   看上去是个“小改进”，支路却涨了一倍多；
4. 接算例 30.2：预测准不准对延误几乎没影响，真正起作用的是看不看当前排队；
5. 收口：公共系统按最差那一组验收。

渲染服务只允许 manim、wq_anim、numpy、math、random。本片不重算算例：
下面这些数全部取自 `code/ex30_3.py` 与 `code/ex30_2.py` 的输出（每条都注明来处），
路口、车、队的位置与颜色由本文件自己画。
"""
import numpy as np
from manim import *
from wq_anim import *

# ---------------- 算例 30.1.3 的输出（code/ex30_3.py；主路 1000 辆/小时、支路为主路的 0.3 倍，饱和度 0.72）
SHARE_WEB = 0.769           # 韦伯斯特按流量比分给主路的绿信比
SHARE_BIAS = 0.80           # 偏向主路之后的绿信比
MAIN_WEB, MAIN_BIAS = 7.40, 6.33          # 主路平均延误（秒/辆）：按流量比 → 偏向 0.8
SIDE_WEB, SIDE_BIAS = 26.24, 33.75        # 支路平均延误
ALL_WEB, ALL_BIAS = 11.66, 12.54          # 总平均延误
# 过饱和那一档（主路 1500，饱和度 1.08；数只比高低，不能当稳态延误）：偏向 0.8 相对按流量比的变化（%）
OVER_MAIN, OVER_SIDE, OVER_ALL = -36.84, 121.78, -1.70
# 主路 1000 一档，四种控制的 (主路, 支路, 总平均) 延误（秒/辆）
SCHEMES = (("定时·按流量比", 7.40, 26.24, 11.66),
           ("定时·偏主路 0.8", 6.33, 33.75, 12.54),
           ("感应", 75.40, 5.06, 59.05),
           ("自适应（按排队）", 6.30, 7.49, 6.57))

# ---------------- 算例 30.1.2 的输出（code/ex30_2.py；早高峰一小时，30 次仿真）
MAE_HA, MAE_NBHA = 35.91, 33.46           # 预测 MAE（辆/小时）：历史平均 → 学习＋历史平均
A_HA, A_PERFECT = 21.27, 20.98            # 只按预测分配绿灯、不看排队：平均延误（秒/辆）
QUEUE_ONLY = 7.10                         # 不预测、只看当前排队
B_PERFECT = 6.69                          # 当前排队＋完美预测
A_NBHA = 21.21                            # 学习＋历史平均（A 类）
SWEEP_MAE = (0.0, 33.05, 123.85, 247.49, 468.73)     # 给完美预测加噪声后的 MAE
SWEEP_DELAY = (6.69, 6.70, 6.71, 6.74, 6.82)         # 对应的平均延误（秒/辆）


def pct(new, old):
    return (new / old - 1.0) * 100.0


def car(x, y, color, w=0.26, h=0.15):
    return RoundedRectangle(width=w, height=h, corner_radius=0.04, color=color,
                            fill_opacity=0.95, stroke_width=0).move_to([x, y, 0])


def hbar(value, x0, y, scale, color, height=0.46):
    """以 x0 为零点的横条，正向右、负向左。"""
    w = max(abs(value) * scale, 0.02)
    return Rectangle(width=w, height=height, color=color, fill_opacity=0.85,
                     stroke_width=0).move_to([x0 + value * scale / 2, y, 0])


class Lesson(Base):
    def construct(self):
        self.title("30.1", "绿波：主路通了，支路的队在长",
                   "Green wave: the main road flows while the side-road queue grows")

        # ================================ 一、干线与绿波
        self.caption("一条干线、四个路口。车队在主路上走绿波——主路连续绿灯，一路畅通",
                     "An arterial with four junctions. A platoon rides the green wave down the main road",
                     wait=1.0)
        xs = (-4.5, -1.5, 1.5, 4.5)
        main = Line([-7.0, 0, 0], [7.0, 0, 0], color=GREY_B, stroke_width=10)
        sides = VGroup(*[Line([x, -2.3, 0], [x, 2.3, 0], color=GREY_C, stroke_width=6) for x in xs])
        band = Rectangle(width=13.6, height=0.42, color=GREEN, fill_opacity=0.18, stroke_width=0).move_to([0, 0, 0])
        l_main = zh("主路", 24, MUTED).move_to([-6.2, 0.55, 0])
        l_side = zh("支路", 24, MUTED).move_to([xs[0] + 0.62, 2.1, 0])
        self.play(Create(main), Create(sides), FadeIn(band), FadeIn(l_main), FadeIn(l_side), run_time=1.4)
        lights = VGroup(*[Dot([x - 0.38, 0.38, 0], radius=0.07, color=GREEN) for x in xs],
                        *[Dot([x + 0.38, -0.38, 0], radius=0.07, color=RED) for x in xs])
        self.play(FadeIn(lights), run_time=0.5)

        # 支路队列：每个路口上下各一排，队伍依次长起来（示意，不是仿真回放）
        queues, anim_in = [], []
        rng = np.random.default_rng(3011)
        for x in xs:
            for sgn in (1, -1):
                n = int(rng.integers(6, 8))
                for k in range(n):
                    c = car(x, sgn * (0.62 + 0.27 * k), ORANGE, w=0.17, h=0.2)
                    queues.append(c)
        platoon = VGroup(*[car(-7.4 - 0.55 * i, 0.0, STEEL) for i in range(5)])
        self.add(platoon)
        order = list(range(len(queues)))
        self.play(platoon.animate(rate_func=linear).shift(RIGHT * 15.0),
                  LaggedStart(*[FadeIn(queues[i], scale=0.4) for i in order], lag_ratio=0.03),
                  run_time=6.0)
        l_wave = zh("绿波：主路连续绿灯", 20, GREEN).move_to([3.0, 1.2, 0])
        l_q = zh("橙色：支路排队的车", 20, ORANGE).move_to([-3.0, 1.2, 0])
        self.play(FadeIn(l_wave), FadeIn(l_q), run_time=0.7)
        self.caption("主路这头每辆车都顺了，支路那头的队同时在长——一个看得见，一个看不见",
                     "Every main-road car flows; at the same time the side-road queues keep growing",
                     wait=2.4)
        self.clear_stage()

        # ================================ 二、算例 30.1.3：偏向主路，主路赚多少、支路赔多少
        self.caption(f"算例 30.1.3：把绿信比从按流量比分配的 {SHARE_WEB:.2f}，偏向主路到 {SHARE_BIAS:.2f}"
                     f"（主路 1000 辆/小时，没有过饱和）",
                     f"Example 30.1.3: shift the green split from the flow-ratio {SHARE_WEB:.2f} to "
                     f"{SHARE_BIAS:.2f} in favour of the main road (1000 veh/h, unsaturated)",
                     wait=1.6)
        base_y, S = -1.9, 0.075
        groups = (("主路", MAIN_WEB, MAIN_BIAS, -3.6), ("支路", SIDE_WEB, SIDE_BIAS, 2.2))
        axis = Line([-6.3, base_y, 0], [6.3, base_y, 0], color=MUTED, stroke_width=2)
        bars, labs = VGroup(), VGroup()
        for name, a, b, cx in groups:
            ba = Rectangle(width=1.05, height=a * S, color=STEEL, fill_opacity=0.35, stroke_width=2) \
                .move_to([cx - 0.7, base_y + a * S / 2, 0])
            bb = Rectangle(width=1.05, height=b * S, color=ORANGE, fill_opacity=0.85, stroke_width=0) \
                .move_to([cx + 0.7, base_y + b * S / 2, 0])
            bars.add(ba, bb)
            labs.add(zh(f"{a:.1f}", 22, STEEL).next_to(ba, UP, buff=0.08),
                     zh(f"{b:.1f}", 22, ORANGE).next_to(bb, UP, buff=0.08),
                     zh(name + "延误（秒/辆）", 24, INK).move_to([cx, base_y - 0.38, 0]))
        key = VGroup(Rectangle(width=0.3, height=0.2, color=STEEL, fill_opacity=0.35, stroke_width=2),
                     zh(f"按流量比（{SHARE_WEB:.2f}）", 22, MUTED),
                     Rectangle(width=0.3, height=0.2, color=ORANGE, fill_opacity=0.85, stroke_width=0),
                     zh(f"偏向主路（{SHARE_BIAS:.2f}）", 22, MUTED)).arrange(RIGHT, buff=0.18).move_to([0, 2.3, 0])
        self.play(Create(axis), FadeIn(key), run_time=0.6)
        self.play(LaggedStart(*[GrowFromEdge(b, DOWN) for b in bars], lag_ratio=0.15), run_time=1.6)
        self.play(FadeIn(labs), run_time=0.7)
        d_main, d_side = pct(MAIN_BIAS, MAIN_WEB), pct(SIDE_BIAS, SIDE_WEB)
        self.caption(f"主路延误 {MAIN_WEB:.1f} → {MAIN_BIAS:.1f} 秒/辆（{d_main:+.0f}%）；"
                     f"支路 {SIDE_WEB:.1f} → {SIDE_BIAS:.1f}（{d_side:+.0f}%）。"
                     f"主路赚的是百分之十几，支路赔的是将近三成",
                     f"Main road {MAIN_WEB:.1f} → {MAIN_BIAS:.1f} s/veh ({d_main:+.0f}%); side road "
                     f"{SIDE_WEB:.1f} → {SIDE_BIAS:.1f} ({d_side:+.0f}%)",
                     wait=2.6)
        self.clear_stage()

        # ================================ 三、总平均：把一降一涨抹平
        d_all = pct(ALL_BIAS, ALL_WEB)
        self.caption("换个说法问：那“总平均延误”呢？",
                     "Put it another way: what does the overall mean delay say?", wait=1.2)
        x0, sc = 0.6, 0.09
        zero = Line([x0, -2.3, 0], [x0, 2.3, 0], color=MUTED, stroke_width=2)
        rows = (("主路", d_main, STEEL, 1.35), ("支路", d_side, ORANGE, 0.45), ("总平均", d_all, YELLOW, -0.45))
        names1, bars1 = VGroup(), VGroup()
        for name, val, col, y in rows:
            names1.add(zh(name + "延误", 26, INK).move_to([-2.9, y, 0]))
            bars1.add(hbar(val, x0, y, sc, col))
        vals1 = VGroup(*[zh(f"{val:+.1f}%", 24, col).move_to([x0 + val * sc + (0.62 if val >= 0 else -0.62), y, 0])
                         for name, val, col, y in rows])
        head1 = zh(f"主路 1000 辆/小时（偏向 {SHARE_BIAS:.2f}，相对按流量比分配的变化）", 24, MUTED).move_to([0, 2.2, 0])
        self.play(FadeIn(head1), Create(zero), FadeIn(names1), run_time=0.9)
        self.play(*[GrowFromEdge(m, LEFT if r[1] >= 0 else RIGHT) for m, r in zip(bars1, rows)], run_time=1.4)
        self.play(FadeIn(vals1), run_time=0.6)
        self.caption(f"总平均只变了 {d_all:+.1f}%——一降一涨两个方向被抹平成一个小数，"
                     f"而且主路车多，总平均被主路的车数压着",
                     f"The overall mean moves only {d_all:+.1f}%: a fall and a rise are flattened into one "
                     f"small number, weighted by the many main-road cars",
                     wait=2.6)
        self.play(*[FadeOut(m) for m in [head1, names1, bars1, vals1]], run_time=0.6)
        # 过饱和那一档
        sc = 0.04
        rows2 = (("主路", OVER_MAIN, STEEL, 1.35), ("支路", OVER_SIDE, ORANGE, 0.45), ("总平均", OVER_ALL, YELLOW, -0.45))
        names2, bars2 = VGroup(), VGroup()
        for name, val, col, y in rows2:
            names2.add(zh(name + "延误", 26, INK).move_to([-2.9, y, 0]))
            bars2.add(hbar(val, x0, y, sc, col))
        vals2 = VGroup(*[zh(f"{val:+.1f}%", 24, col).move_to([x0 + val * sc + (0.62 if val >= 0 else -0.62), y, 0])
                         for name, val, col, y in rows2])
        head2 = zh("过饱和那一档（主路 1500，饱和度 1.08）：同一个改动", 24, MUTED).move_to([0, 2.2, 0])
        self.play(FadeIn(head2), FadeIn(names2), run_time=0.7)
        self.play(*[GrowFromEdge(m, LEFT if r[1] >= 0 else RIGHT) for m, r in zip(bars2, rows2)], run_time=1.4)
        self.play(FadeIn(vals2), run_time=0.6)
        self.caption(f"这一档总平均 {OVER_ALL:+.1f}%，只报总平均，是个“小改进”；"
                     f"支路却 {OVER_SIDE:+.0f}%。总平均把支路的代价藏起来了（本章口径第 2 条）",
                     f"Here the overall mean is {OVER_ALL:+.1f}% — a small improvement if that is all you "
                     f"report — while the side road is {OVER_SIDE:+.0f}%. The mean hides the cost",
                     wait=2.8)
        self.clear_stage()

        # ================================ 四、接算例 30.1.2：预测准不准，不是关键
        mae_drop = -pct(MAE_NBHA, MAE_HA)
        a_drop = -pct(A_NBHA, A_HA)
        self.caption(f"接算例 30.1.2：预测改进能换来多少？预测 MAE 降了 {mae_drop:.1f}%"
                     f"（{MAE_HA:.1f} → {MAE_NBHA:.1f}），只按预测分配绿灯的延误只降 {a_drop:.2f}%",
                     f"Example 30.1.2: the forecast MAE falls {mae_drop:.1f}%, yet delay under forecast-only "
                     f"control falls just {a_drop:.2f}%",
                     wait=1.8)
        base_y, S = -1.9, 0.125
        specs = (("历史平均预测\n只按预测分配", A_HA, STEEL, -5.2),
                 ("完美预测\n只按预测分配", A_PERFECT, STEEL, -2.6),
                 ("不预测\n只看当前排队", QUEUE_ONLY, GREEN, 0.6),
                 ("当前排队\n＋完美预测", B_PERFECT, GREEN, 3.2))
        axis = Line([-6.3, base_y, 0], [4.6, base_y, 0], color=MUTED, stroke_width=2)
        bars4, labs4 = VGroup(), VGroup()
        for name, val, col, cx in specs:
            b = Rectangle(width=1.25, height=val * S, color=col, fill_opacity=0.85, stroke_width=0) \
                .move_to([cx, base_y + val * S / 2, 0])
            bars4.add(b)
            labs4.add(zh(f"{val:.2f}", 24, col).next_to(b, UP, buff=0.08),
                      zh(name, 18, INK).move_to([cx, base_y - 0.45, 0]))
        l_unit = zh("平均每车延误（秒/辆）", 22, MUTED).move_to([-0.3, 2.35, 0])
        self.play(Create(axis), FadeIn(l_unit), run_time=0.6)
        self.play(LaggedStart(*[GrowFromEdge(b, DOWN) for b in bars4], lag_ratio=0.2), run_time=1.8)
        self.play(FadeIn(labs4), run_time=0.7)
        q_drop = -pct(QUEUE_ONLY, A_HA)
        brace = Brace(VGroup(bars4[0], bars4[1]), UP, color=STEEL, buff=0.5)
        l_brace = zh(f"完美预测只比历史平均少 {-pct(A_PERFECT, A_HA):.1f}%", 22, STEEL).next_to(brace, UP, buff=0.1)
        self.play(GrowFromCenter(brace), FadeIn(l_brace), run_time=0.8)
        self.caption(f"差距在“看不看当前排队”：不预测、只看排队，延误比历史平均那一档低 {q_drop:.0f}%；"
                     f"预测准到完美，也只比它再少 {-pct(B_PERFECT, QUEUE_ONLY):.1f}%",
                     f"The gap is in whether the controller looks at the queue: queue-only is {q_drop:.0f}% "
                     f"lower; even a perfect forecast adds only {-pct(B_PERFECT, QUEUE_ONLY):.1f}%",
                     wait=3.0)
        self.clear_stage()

        # 给完美预测加噪声
        self.caption("再反过来：给完美预测加噪声，把 MAE 从 0 一路加大，延误几乎不动",
                     "The other way round: add noise to the perfect forecast — delay hardly moves",
                     wait=1.2)
        ax = Axes(x_range=[0, 500, 100], y_range=[0, 8, 2], x_length=8.4, y_length=3.4,
                  axis_config={"include_tip": False, "color": MUTED}).shift(DOWN * 0.05 + RIGHT * 0.2)
        l_ax = zh("横轴：预测的 MAE（辆/小时）　纵轴：平均每车延误（秒/辆）", 22, MUTED).next_to(ax, UP, buff=0.18)
        self.play(Create(ax), FadeIn(l_ax), run_time=0.9)
        line = ax.plot_line_graph(list(SWEEP_MAE), list(SWEEP_DELAY), line_color=STEEL,
                                  add_vertex_dots=False, stroke_width=5)["line_graph"]
        dots = VGroup(*[Dot(ax.c2p(m, d), radius=0.08, color=STEEL) for m, d in zip(SWEEP_MAE, SWEEP_DELAY)])
        self.play(Create(line), run_time=1.6)
        self.play(FadeIn(dots), run_time=0.5)
        q_line = DashedLine(ax.c2p(0, QUEUE_ONLY), ax.c2p(500, QUEUE_ONLY), color=GREEN, stroke_width=3)
        l_qo = zh(f"只看当前排队：{QUEUE_ONLY:.2f}", 22, GREEN).next_to(q_line, UP, buff=0.1).shift(LEFT * 2.2)
        self.play(Create(q_line), FadeIn(l_qo), run_time=0.8)
        up = pct(SWEEP_DELAY[-1], SWEEP_DELAY[0])
        l_up = zh(f"MAE 加到 {SWEEP_MAE[-1]:.0f}，延误只涨 {up:.1f}%", 24, STEEL) \
            .next_to(ax.c2p(SWEEP_MAE[-1], SWEEP_DELAY[-1]), DOWN, buff=0.45).shift(LEFT * 1.6)
        self.play(FadeIn(l_up), run_time=0.7)
        self.caption("真正起作用的，是“看不看当前排队”；预测在这里只是一个要小心调的小修正，不是主角",
                     "What matters is whether the controller sees the current queue; the forecast is a small "
                     "correction that needs careful tuning, not the main act",
                     wait=3.0)
        self.clear_stage()

        # ================================ 五、收口：按最差那一组验收
        self.caption("回到路口：四种控制，主路 1000 辆/小时。先按总平均排，再按最差那一组排",
                     "Back at the junction: four controllers at 1000 veh/h. Rank by overall mean, then by the worst group",
                     wait=1.6)
        x0, sc = -1.6, 0.047
        worst = [max(m, s) for _, m, s, _ in SCHEMES]
        heads = VGroup(zh("最差那一组的延误（秒/辆）", 22, MUTED).move_to([1.2, 2.3, 0]))
        rows5 = VGroup()
        ys = (1.45, 0.6, -0.25, -1.1)
        best_i = int(np.argmin(worst))
        for (name, m_, s_, a_), w, y in zip(SCHEMES, worst, ys):
            who = "主路" if m_ >= s_ else "支路"
            col = YELLOW if w == worst[best_i] else ORANGE
            bar = Rectangle(width=w * sc, height=0.5, color=col, fill_opacity=0.85, stroke_width=0) \
                .move_to([x0 + w * sc / 2, y, 0])
            rows5.add(zh(name, 22, INK).move_to([-4.6, y, 0]),
                      bar,
                      zh(f"{w:.1f}（{who}）　总平均 {a_:.1f}", 22, col).next_to(bar, RIGHT, buff=0.15))
        self.play(FadeIn(heads), Create(Line([x0, 1.85, 0], [x0, -1.55, 0], color=MUTED, stroke_width=2)), run_time=0.6)
        self.play(LaggedStart(*[FadeIn(m) for m in rows5], lag_ratio=0.08), run_time=2.0)
        r_tot = SCHEMES[0][3] / SCHEMES[3][3]
        r_worst = worst[0] / worst[3]
        self.caption(f"“定时·按流量比”的总平均只比自适应高 {r_tot:.1f} 倍，最差那一组（支路）却高 {r_worst:.1f} 倍；"
                     f"感应对支路最好，把代价压在主路",
                     f"Fixed-time looks only {r_tot:.1f}x worse than adaptive on the overall mean, but its worst "
                     f"group is {r_worst:.1f}x worse; actuated spares the side road by loading the main road",
                     wait=3.4)

        self.card(["公共系统按最差那一组验收",
                   "平均数好看，可能只是主路的车多；支路的队在长，没有人替它报数",
                   "凡报总体，必报分组；谁被牺牲取决于参数，所以要分开报",
                   "（合成路口，数只在这套设定里成立；真实路口有转向、行人与换相损失）"], wait=3.6)
