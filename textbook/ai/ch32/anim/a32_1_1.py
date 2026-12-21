"""动画 32.1.1（配图 32.1.1）：一条幂律在双对数纸上多直、在线性纸上多不确定，
以及外推跨度一拉长，误差怎么扇开。

四段：
1. 同一组点：左边双对数纸上直得没话说（决定系数 0.9838），右边纵轴换成线性，
   每个点与那条线之间的缺口露出来（平均相对误差 8.5%，最大 17.3%）。
   **同一条拟合，两把尺子**；
2. 置信带随外推跨度张开——**张得慢得吓人**：跨度从 10 倍拉到 1000 倍，
   上界÷下界只从 1.75 爬到 2.09，宽了两成。外推 1000 倍的数，看上去和外推 10 倍的一样有把握；
3. 曲线在中途拐弯：只用拐弯之前的点拟合，预测与真值差 2.7 倍，真值掉到区间之外。
   区间只覆盖“点有限、残差有散布”，盖不住“规律本身会变”；
4. 真实年表：超级计算机排行榜第 500 名。站在 2008 年年中，31 期数据拟出一条
   R²=0.998 的指数，外推到十八年后，高估 433 倍。

渲染服务只允许 manim、wq_anim、numpy、math、random。本片**不重算算例**：
下面这些数全部取自 `code/ex32_1.py` 与 `code/ex32_2.py` 的输出（每条都注明来处），
几何图形由本文件自己算。**屏幕上的散点是示意**：第一段用与算例 32.1.1 相同的
种子与噪声幅度造出同样形状的一组点，第三段的散点是手摆的示意点；
所有被读出来的数（决定系数、误差、倍数、区间）一律用下面的常量，不由这些散点算出。
"""
import numpy as np
from manim import *
from wq_anim import *

# ---------------- 算例 32.1.1 的输出（code/ex32_1.py）
N_POINTS = 14               # 点数
R2_LOG = 0.9838             # 对数空间的决定系数
MEAN_REL = 0.085            # 线性空间的平均相对误差（8.5%）
MAX_REL = 0.173             # 线性空间的最大相对误差（17.3%）
EXPONENT = -0.355           # 拟出来的指数
GEN_A, GEN_B = 3.0, -0.35   # 造数据用的幂律 y = a·x^b（_ch32.synth_powerlaw 的默认值）
SEED_POINTS = 991 + 0       # 算例里 synth_powerlaw 的随机数种子（SEED=0，函数内再加 991）
NOISE_LOG = 0.10            # 对数空间噪声的标准差

# 外推跨度（倍）、点估计、区间下界、区间上界（均取自 ex32_1 的“外推到更远的地方”表）
SPANS = [2, 5, 10, 100, 1000]
SPAN_POINT = [0.04191, 0.03027, 0.02366, 0.01045, 0.004611]
SPAN_LO = [0.03422, 0.02436, 0.01817, 0.008110, 0.003391]
SPAN_HI = [0.05328, 0.03953, 0.03186, 0.01427, 0.007095]
BAND_10X = 1.75             # 外推 10 倍时上界 ÷ 下界
BAND_1000X = 2.09           # 外推 1000 倍时上界 ÷ 下界
BAND_GROWTH_PCT = 19        # 跨度拉大 100 倍，区间只宽了这么多（%）

# 区间盖不住的那一种错（ex32_1 的“拐弯”一段）
BEND_AT_LOG = 5.0           # 拐点 x = 1e5
BEND_TARGET_LOG = 7.0       # 外推到 x = 1e7
BEND_PRED = 0.01155         # 只用拐弯之前的点外推：点估计
BEND_REAL = 0.03153         # 实际
BEND_LO = 0.008987          # 外推区间下界
BEND_HI = 0.01597           # 外推区间上界
BEND_FACTOR = 2.7           # 点估计与真值差几倍
B_BEFORE, B_AFTER = -0.35, -0.12   # 拐弯前后的指数

# ---------------- 算例 32.1.2 的输出（code/ex32_2.py，超级计算机排行榜第 500 名）
FIT_N = 31                  # 站在 2008 年年中，用了多少期
FIT_RATE_PCT = 91           # 拟出来每年涨多少（%）
FIT_R2 = 0.998              # 对数空间决定系数（0.9983）
CUT_YEAR = 2008.5           # 出发点
# 目标期（年份取期号）、外推值、实际值、外推高了几倍
T5 = (2013.42, 2.038e5, 9.665e4, 2.1)
T10 = (2018.83, 6.872e6, 8.748e5, 7.9)
T18 = (2026.83, 1.241e9, 2.868e6, 433)
R1_OVER_18 = 44             # 第 1 名同样的外推，十八年后高估多少倍
# 第 500 名的实测性能（十亿次每秒），每年六月那一期，外加最后一期
# （取自 conventions/future_facts.py 的 TOP500_RMAX500_GFLOPS，与算例 32.1.2 同一序列）
R500 = [(1993.42, 0.42), (1994.42, 0.84), (1995.42, 1.96), (1996.42, 3.31),
        (1997.42, 7.67), (1998.42, 13.39), (1999.42, 24.7), (2000.42, 43.82),
        (2001.42, 67.78), (2002.42, 134.3), (2003.42, 241.4), (2004.42, 606.9),
        (2005.42, 1166.0), (2006.42, 2026.0), (2007.42, 4031.0), (2008.42, 8996.78),
        (2009.42, 17110.0), (2010.42, 24670.0), (2011.42, 40187.0), (2012.42, 60824.0),
        (2013.42, 96646.0), (2014.42, 134249.0), (2015.42, 164791.0), (2016.42, 286240.0),
        (2017.42, 433300.0), (2018.42, 715551.0), (2019.42, 1021000.0), (2020.42, 1228000.0),
        (2021.42, 1511000.0), (2022.42, 1649110.0), (2023.42, 1872000.0), (2024.42, 2129920.0),
        (2025.42, 2435000.0), (2026.42, 2661460.0), (2026.83, 2867640.0)]
CUT10_MIN, CUT10_MAX = 0.029, 0.583   # 五个出发年里，十年后“实际 ÷ 外推”落在这个范围，全部小于 1


def lg(v):
    return float(np.log10(v))


def tick_labels(ax, xs, labels, y_at, size=20):
    """横轴刻度文字（放在轴下面）。"""
    out = VGroup()
    for x, s in zip(xs, labels):
        out.add(zh(s, size, MUTED).move_to(ax.c2p(x, y_at) + DOWN * 0.28))
    return out


def tick_labels_y(ax, ys, labels, x_at, size=20):
    """纵轴刻度文字（放在轴左边）。"""
    out = VGroup()
    for y, s in zip(ys, labels):
        t = zh(s, size, MUTED)
        t.move_to(ax.c2p(x_at, y) + LEFT * (0.12 + t.width / 2))
        out.add(t)
    return out


def plain_axes(xr, yr, xl, yl):
    return Axes(x_range=xr, y_range=yr, x_length=xl, y_length=yl,
                axis_config={"color": MUTED, "stroke_width": 2, "include_tip": False,
                             "include_ticks": False})


class Lesson(Base):
    def construct(self):
        self.title("32.1", "外推：一条幂律能带你走多远",
                   "How far can a power law carry you?")

        # ================================ 一、同一组点，两张纸
        self.caption("同一组点，一条幂律：先放在双对数纸上看",
                     f"One set of {N_POINTS} points, one power law. First on log-log paper",
                     wait=1.0)
        xs_log = np.linspace(2.0, 5.0, N_POINTS)
        noise = np.random.default_rng(SEED_POINTS).normal(0.0, NOISE_LOG, N_POINTS)
        # y = a·x^b·exp(噪声)，在 log10 空间里：
        ys_log = lg(GEN_A) + GEN_B * xs_log + noise / np.log(10.0)
        ys_lin = 10.0 ** ys_log

        axL = plain_axes([2, 5, 1], [-1.5, 0.0, 0.5], 5.2, 3.3).shift(LEFT * 3.5 + DOWN * 0.15)
        axR = plain_axes([2, 5, 1], [0, 0.8, 0.2], 5.2, 3.3).shift(RIGHT * 3.0 + DOWN * 0.15)
        headL = zh("双对数纸", 26, YELLOW).next_to(axL, UP, buff=0.25)
        headR = zh("纵轴换成线性", 26, YELLOW).next_to(axR, UP, buff=0.25)
        tkL = tick_labels(axL, [2, 3, 4, 5], ["10²", "10³", "10⁴", "10⁵"], -1.5)
        tkR = tick_labels(axR, [2, 3, 4, 5], ["10²", "10³", "10⁴", "10⁵"], 0.0)
        self.play(Create(axL), Create(axR), FadeIn(headL), FadeIn(headR),
                  FadeIn(tkL), FadeIn(tkR), run_time=1.2)

        dotsL = VGroup(*[Dot(axL.c2p(x, y), radius=0.065, color=STEEL)
                         for x, y in zip(xs_log, ys_log)])
        dotsR = VGroup(*[Dot(axR.c2p(x, y), radius=0.065, color=STEEL)
                         for x, y in zip(xs_log, ys_lin)])
        lineL = axL.plot(lambda t: lg(GEN_A) + GEN_B * t, x_range=[2, 5],
                         color=YELLOW, stroke_width=4)
        lineR = axR.plot(lambda t: GEN_A * 10.0 ** (GEN_B * t), x_range=[2, 5],
                         color=YELLOW, stroke_width=4)
        self.play(LaggedStart(*[FadeIn(d) for d in dotsL], lag_ratio=0.08),
                  LaggedStart(*[FadeIn(d) for d in dotsR], lag_ratio=0.08), run_time=1.4)
        self.play(Create(lineL), Create(lineR), run_time=1.2)

        r2_t = zh(f"对数空间决定系数 {R2_LOG:.4f}", 24, GREEN).next_to(axL, DOWN, buff=0.6)
        self.play(FadeIn(r2_t), run_time=0.6)
        self.caption(f"双对数纸上直得没话说：决定系数 {R2_LOG:.4f}，拟出的指数 {EXPONENT:+.3f}",
                     f"On log-log paper it is dead straight: R squared {R2_LOG:.4f}",
                     wait=1.8)

        gaps = VGroup(*[Line(axR.c2p(x, y), axR.c2p(x, GEN_A * 10.0 ** (GEN_B * x)),
                             color=C_F, stroke_width=4)
                        for x, y in zip(xs_log, ys_lin)])
        self.play(Create(gaps), run_time=1.0)
        rel_t = zh(f"线性空间：平均相对误差 {MEAN_REL:.1%}，最大 {MAX_REL:.1%}",
                   24, C_F).next_to(axR, DOWN, buff=0.6)
        self.play(FadeIn(rel_t), run_time=0.6)
        self.caption("纵轴换成线性，每个点与线之间的缺口就露出来了",
                     "Make the vertical axis linear and the gap between every point and "
                     "the line shows",
                     wait=1.8)
        self.caption("同一条拟合，两把尺子：决定系数量“朝哪个方向”，不量“准不准”",
                     "One fit, two yardsticks: R squared says which way the line goes, "
                     "not how accurate the number is",
                     wait=2.6)
        self.clear_stage()

        # ================================ 二、区间张开，但张得很慢
        self.caption("把拟合出的线往外推：外推跨度从 2 倍拉到 1000 倍",
                     "Now push the fitted line outward: span from 2 times to 1000 times",
                     wait=1.2)
        ax2 = plain_axes([0, 3.2, 1], [-2.7, -1.1, 0.5], 8.2, 3.7).shift(LEFT * 1.8 + DOWN * 0.2)
        xs2 = [lg(s) for s in SPANS]
        tk2 = tick_labels(ax2, [0, 1, 2, 3], ["×1", "×10", "×100", "×1000"], -2.7)
        tky2 = tick_labels_y(ax2, [lg(0.003), -2.0, lg(0.03)], ["0.003", "0.01", "0.03"], 0.0, 18)
        xl2 = zh("外推到拟合范围的多少倍", 22, MUTED).next_to(ax2, DOWN, buff=0.6)
        yl2 = zh("外推值", 22, MUTED).next_to(ax2, UP, buff=0.12).align_to(ax2, LEFT)
        self.play(Create(ax2), FadeIn(tk2), FadeIn(tky2), FadeIn(xl2), FadeIn(yl2), run_time=1.0)

        mid = [ax2.c2p(x, lg(p)) for x, p in zip(xs2, SPAN_POINT)]
        his = [ax2.c2p(x, lg(h)) for x, h in zip(xs2, SPAN_HI)]
        los = [ax2.c2p(x, lg(l)) for x, l in zip(xs2, SPAN_LO)]
        center = VMobject(color=YELLOW, stroke_width=4).set_points_as_corners(mid)
        self.play(Create(center), run_time=1.0)
        quads = VGroup(*[Polygon(his[i], his[i + 1], los[i + 1], los[i],
                                 color=ORANGE, fill_opacity=0.28, stroke_width=1.5)
                         for i in range(len(SPANS) - 1)])
        self.play(LaggedStart(*[FadeIn(q) for q in quads], lag_ratio=0.45), run_time=2.0)
        self.caption("阴影是自助法给出的区间：越往远处推，它越宽——可是宽得很慢",
                     "The shading is the bootstrap interval: wider further out, but only slowly",
                     wait=1.6)

        for s_idx, tag, col in ((2, f"×10：上界÷下界 = {BAND_10X:.2f}", STEEL),
                                (4, f"×1000：上界÷下界 = {BAND_1000X:.2f}", C_F)):
            bar = Line(his[s_idx], los[s_idx], color=col, stroke_width=6)
            lab = zh(tag, 22, col)
            lab.next_to(ax2, RIGHT, buff=0.35)
            lab.set_y(his[s_idx][1] + (0.25 if s_idx == 2 else -0.35))
            self.play(Create(bar), FadeIn(lab), run_time=0.9)
            self.wait(0.8)
        self.caption(f"跨度拉大 100 倍，上界÷下界只从 {BAND_10X:.2f} 爬到 {BAND_1000X:.2f}，"
                     f"宽了 {BAND_GROWTH_PCT}%",
                     f"A hundred times the span, yet the ratio only moves from "
                     f"{BAND_10X:.2f} to {BAND_1000X:.2f}",
                     wait=2.4)
        self.caption("外推 1000 倍得到的数，看上去和外推 10 倍的一样有把握",
                     "A thousand-fold extrapolation looks as sure as a ten-fold one",
                     wait=2.6)
        self.clear_stage()

        # ================================ 三、曲线拐弯，真值掉到区间外
        self.caption("现在让曲线在中途换一个指数——现实里这是常态",
                     "Now let the curve change its exponent midway. In practice that is normal",
                     wait=1.4)
        ax3 = plain_axes([2, 7, 1], [-2.4, 0.0, 0.5], 9.0, 3.6).shift(LEFT * 1.3 + DOWN * 0.2)
        tk3 = tick_labels(ax3, [2, 3, 4, 5, 6, 7],
                          ["10²", "10³", "10⁴", "10⁵", "10⁶", "10⁷"], -2.4)
        xl3 = zh("x", 22, MUTED).next_to(ax3, DOWN, buff=0.6)
        self.play(Create(ax3), FadeIn(tk3), FadeIn(xl3), run_time=1.0)

        y0 = lg(GEN_A) + B_BEFORE * BEND_AT_LOG          # 拐点处的高度（对数）
        # 拐弯之前的示意点（手摆，只为让读者看见“只有这一段数据”）
        obs_x = np.linspace(2.0, BEND_AT_LOG, 10)
        obs_off = [0.05, -0.04, 0.03, -0.05, 0.04, -0.03, 0.05, -0.02, 0.03, -0.01]
        obs = VGroup(*[Dot(ax3.c2p(x, lg(GEN_A) + B_BEFORE * x + o), radius=0.065, color=STEEL)
                       for x, o in zip(obs_x, obs_off)])
        fit_line = Line(ax3.c2p(2.0, lg(GEN_A) + B_BEFORE * 2.0), ax3.c2p(BEND_AT_LOG, y0),
                        color=YELLOW, stroke_width=4)
        self.play(LaggedStart(*[FadeIn(d) for d in obs], lag_ratio=0.1), run_time=1.2)
        self.play(Create(fit_line), run_time=0.9)
        bend_v = DashedLine(ax3.c2p(BEND_AT_LOG, -2.4), ax3.c2p(BEND_AT_LOG, 0.0),
                            color=MUTED, stroke_width=2)
        bend_t = zh("只有拐弯之前的点", 22, MUTED).next_to(bend_v, UP, buff=0.05).shift(LEFT * 1.5)
        self.play(Create(bend_v), FadeIn(bend_t), run_time=0.8)
        self.caption("你永远只有已经发生的那一段：只用拐弯之前的点来拟合",
                     "You only ever have the stretch that has already happened",
                     wait=1.6)

        p_pt = ax3.c2p(BEND_TARGET_LOG, lg(BEND_PRED))
        ext = DashedLine(ax3.c2p(BEND_AT_LOG, y0), p_pt, color=ORANGE, stroke_width=4)
        self.play(Create(ext), run_time=1.2)
        lo_pt = ax3.c2p(BEND_TARGET_LOG, lg(BEND_LO))
        hi_pt = ax3.c2p(BEND_TARGET_LOG, lg(BEND_HI))
        band = Line(lo_pt, hi_pt, color=ORANGE, stroke_width=9)
        band_t = zh("外推区间", 22, ORANGE).next_to(band, LEFT, buff=0.18).shift(DOWN * 0.45)
        self.play(Create(band), FadeIn(Dot(p_pt, radius=0.09, color=ORANGE)),
                  FadeIn(band_t), run_time=0.9)

        real_pt = ax3.c2p(BEND_TARGET_LOG, lg(BEND_REAL))
        truth = Line(ax3.c2p(BEND_AT_LOG, y0), real_pt, color=C_F, stroke_width=4)
        self.play(Create(truth), run_time=1.2)
        real_dot = Dot(real_pt, radius=0.12, color=C_F)
        real_t = zh("真值", 24, C_F).next_to(real_dot, UP, buff=0.15)
        self.play(FadeIn(real_dot), FadeIn(real_t), run_time=0.7)
        gap = DoubleArrow(p_pt + RIGHT * 0.35, real_pt + RIGHT * 0.35, buff=0.0,
                          color=YELLOW, stroke_width=4, tip_length=0.18)
        gap_t = zh(f"差 {BEND_FACTOR} 倍", 24, YELLOW).next_to(gap, RIGHT, buff=0.12)
        self.play(GrowArrow(gap), FadeIn(gap_t), run_time=0.9)
        self.caption(f"曲线在 10⁵ 之后指数从 {B_BEFORE:+.2f} 变成 {B_AFTER:+.2f}："
                     f"预测与真值差 {BEND_FACTOR} 倍，真值根本不在区间里",
                     f"The exponent goes from {B_BEFORE:+.2f} to {B_AFTER:+.2f}: off by "
                     f"{BEND_FACTOR} times, and the truth is outside the interval",
                     wait=2.8)
        self.caption("区间只盖得住“点有限、残差有散布”，盖不住“规律本身会变”",
                     "The interval covers a finite sample and scattered residuals. "
                     "It cannot cover the law itself changing",
                     wait=3.0)
        self.clear_stage()

        # ================================ 四、真实年表：超级计算机排行榜
        self.caption("不是合成数据的把戏。拿一条已经走完的真实年表来检验：超级计算机排行榜",
                     "Not a synthetic trick: test it on a real series that has already run its course",
                     wait=1.8)
        ax4 = plain_axes([1993, 2028, 5], [-1.0, 10.0, 2.0], 9.2, 3.7).shift(LEFT * 1.0 + DOWN * 0.2)
        tk4 = tick_labels(ax4, [1995, 2000, 2005, 2010, 2015, 2020, 2025],
                          ["1995", "2000", "2005", "2010", "2015", "2020", "2025"], -1.0, 18)
        tky4 = tick_labels_y(ax4, [0, 2, 4, 6, 8, 10],
                             ["10⁰", "10²", "10⁴", "10⁶", "10⁸", "10¹⁰"], 1993, 18)
        yl4 = zh("第 500 名的实测性能（十亿次每秒）", 22, MUTED).next_to(ax4, UP, buff=0.12).align_to(ax4, LEFT)
        self.play(Create(ax4), FadeIn(tk4), FadeIn(tky4), FadeIn(yl4), run_time=1.0)

        pts_hist = [ax4.c2p(t, lg(v)) for t, v in R500]
        hist_pre = [p for (t, _), p in zip(R500, pts_hist) if t <= CUT_YEAR]
        hist_post = [p for (t, _), p in zip(R500, pts_hist) if t > CUT_YEAR - 0.95]
        curve_pre = VMobject(color=STEEL, stroke_width=5).set_points_as_corners(hist_pre)
        self.play(Create(curve_pre), run_time=1.6)
        cut_line = DashedLine(ax4.c2p(CUT_YEAR, -1.0), ax4.c2p(CUT_YEAR, 10.0),
                              color=YELLOW, stroke_width=3)
        cut_t = zh(f"站在 2008 年：{FIT_N} 期", 22, YELLOW).next_to(cut_line, UP, buff=0.05)
        cut_t.shift(LEFT * 0.9)
        self.play(Create(cut_line), FadeIn(cut_t), run_time=0.8)
        self.caption(f"只用那时及以前的 {FIT_N} 期拟一条指数：每年涨 {FIT_RATE_PCT}%，"
                     f"决定系数 {FIT_R2:.3f}——又是一条很直的线",
                     f"Fit an exponential on the {FIT_N} lists up to then: {FIT_RATE_PCT}% a year, "
                     f"R squared {FIT_R2:.3f}",
                     wait=2.2)

        # 外推线：过 T5 与 T18 两个外推值（取自算例），向后画到 2008 年
        slope = (lg(T18[1]) - lg(T5[1])) / (T18[0] - T5[0])
        y_cut = lg(T5[1]) - slope * (T5[0] - 2008.42)
        extra = DashedLine(ax4.c2p(2008.42, y_cut), ax4.c2p(T18[0], lg(T18[1])),
                           color=ORANGE, stroke_width=5)
        extra_t = zh("外推", 24, ORANGE).move_to(ax4.c2p(2017.5, lg(T18[1]) - 0.2) + LEFT * 0.4)
        self.play(Create(extra), FadeIn(extra_t), run_time=1.6)
        post = VMobject(color=STEEL, stroke_width=5).set_points_as_corners(hist_post)
        self.play(Create(post), run_time=2.0)
        self.caption("后来真正走出来的样子：变慢了。“变慢”不在任何误差棒里",
                     "What actually happened: it slowed down. Slowing down is in no error bar",
                     wait=1.8)

        for tgt, col in ((T5, STEEL), (T10, YELLOW), (T18, C_F)):
            yr, pred, real, over = tgt
            seg = Line(ax4.c2p(yr, lg(real)), ax4.c2p(yr, lg(pred)), color=col, stroke_width=5)
            tag = zh(f"×{over}" if over < 10 else f"×{over}", 26 if over < 10 else 34, col)
            tag.next_to(seg, LEFT if over < 400 else RIGHT, buff=0.15)
            self.play(Create(seg), FadeIn(tag), run_time=0.8)
        self.caption(f"十八年之后，外推把实际值高估了 {T18[3]} 倍（第 1 名同样的外推高估 {R1_OVER_18} 倍）",
                     f"Eighteen years on, the extrapolation overshoots by {T18[3]} times",
                     wait=2.8)
        self.clear_stage()

        # ================================ 收尾卡
        self.card([["一条外推，先问四句", "Four questions for any extrapolation"],
                   ["用哪一段数据拟的？换一段就变", "Which stretch was it fitted on?"],
                   ["外推了多少倍、多少年？不报跨度算漏报", "How many times, how many years?"],
                   ["误差在对数空间量的，还是线性空间量的？", "Log space or linear space?"],
                   [f"区间含不含“规律本身会变”？永远不含："
                    f"2008 年的 R²={FIT_R2:.3f}，十八年后高估 {T18[3]} 倍",
                    "Does the interval include the law changing? Never"]], wait=3.6)
