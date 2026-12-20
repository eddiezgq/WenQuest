"""动画 27.3.1（配算例 27.3.1）：一条回测曲线是怎么被“修”上去的。

五段：
1. 一条老实的曲线：四个开关全关，规则是**随机挑出来的**（不是策略），
   纵轴只写“相对起点的倍数”——把老实口径的终值定成 1 倍，往后所有的数都是**比值**；
2. 打开①前视偏差（决定今天持不持仓时，把今天收盘才知道的收益也算进信号）：×4.89；
3. 打开②幸存者偏差（只留活到最后的一半标的）×1.30、③不计交易成本 ×1.13；
4. 打开④在 300 条规则里挑样本内最好的那条：×1.17——**四个单项之和只有 8.5**；
5. 高潮：四个一起打开是 **×1739**，比单项之和大 205 倍——
   **陷阱不是相加的，是相乘的**，所以“这几项各占多少”这种归因在这里根本不成立。

本动画**一个收益率数字都没有**：没有年化收益、没有夏普比率、没有净值绝对值，
纵轴是“相对起点的倍数”（折算成老实口径的多少倍），无货币单位；也不给任何可照抄的交易规则。

渲染服务只允许 manim、wq_anim、numpy、math、random，所以合成序列、随机规则族、
持仓与倍数曲线在这里重算一遍（与 code/_ch27.py 的 price_paths / random_rules /
rule_signal / wealth_multiple 同一套公式、同一个随机数种子，所以数与算例 27.3.1 一致）。
"""
import numpy as np
from manim import *
from wq_anim import *

N_ASSETS, N_STEPS, SEED = 60, 1500, 4
PREDICTABLE, DRIFT, VOL, COST, N_TRY = 0.06, 0.0002, 0.012, 0.0008, 300


def price_paths(n_assets, n_steps, seed, predictable, drift, vol=VOL):
    """合成的对数收益序列（随机游走 + 一个很弱的一阶自回归成分），形状 (n_steps, n_assets)。"""
    g = np.random.default_rng(seed + 2703)
    eps = g.normal(0.0, vol, (n_steps, n_assets))
    r = np.empty_like(eps)
    r[0] = drift + eps[0]
    for k in range(1, n_steps):
        r[k] = drift + predictable * r[k - 1] + eps[k]
    return r


def random_rules(n_rules, seed, max_lookback=20):
    """**随机挑出来的一族规则**，不是策略建议：只有回看期、方向、阈值分位三个随机参数。"""
    g = np.random.default_rng(seed + 2704)
    return [{"L": int(g.integers(1, max_lookback + 1)),
             "s": int(g.choice([-1, 1])),
             "q": float(g.uniform(-0.4, 0.4))} for _ in range(n_rules)]


def rule_signal(a, rule, lookahead=False):
    """一条规则在若干条序列上的持仓（0/1）。lookahead=True 把**当天的收益也算进信号**。"""
    n = a.shape[0]
    shift = 0 if lookahead else 1
    csum = np.vstack([np.zeros((1, a.shape[1])), np.cumsum(a, axis=0)])
    k = np.arange(n)
    hi = k + 1 - shift
    ok = hi - rule["L"] >= 0
    m = np.zeros_like(a)
    m[ok] = (csum[hi[ok]] - csum[hi[ok] - rule["L"]]) / rule["L"]
    sd = a.std(axis=0, keepdims=True) + 1e-12
    return np.where(ok[:, None] & (rule["s"] * m / sd > rule["q"]), 1.0, 0.0)


def curve(sel, rule, look, cost):
    """逐期的“相对起点的倍数”（各条序列的几何平均）。**中间量，只拿去做比值。**"""
    sub = R[:, sel]
    pos = rule_signal(sub, rule, look)
    turn = np.abs(np.diff(np.vstack([np.zeros((1, pos.shape[1])), pos]), axis=0))
    return np.exp(np.cumsum(pos * sub - cost * turn, axis=0).mean(axis=1))


R = price_paths(N_ASSETS, N_STEPS, SEED, PREDICTABLE, DRIFT)
RULES = random_rules(N_TRY, SEED)
BASE_RULE = RULES[0]
ALIVE = np.argsort(-R.sum(axis=0))[:N_ASSETS // 2]       # “活到最后”的那一半（事后才知道）
ALL = np.arange(N_ASSETS)

W_BASE = float(curve(ALL, BASE_RULE, False, COST)[-1])


def ratio_curve(sel, rule, look, cost):
    """折算成“老实口径的多少倍”——纵轴上的每一个数都是**比值**，不是净值。"""
    return curve(sel, rule, look, cost) / W_BASE


def best_idx(sel, look, cost):
    """在 300 条规则里挑**样本内**终值最高的那一条（第四个开关）。"""
    ends = [float(curve(sel, r, look, cost)[-1]) for r in RULES]
    return int(np.argmax(ends))


C_BASE = ratio_curve(ALL, BASE_RULE, False, COST)
C_LOOK = ratio_curve(ALL, BASE_RULE, True, COST)
C_SURV = ratio_curve(ALIVE, BASE_RULE, False, COST)
C_COST = ratio_curve(ALL, BASE_RULE, False, 0.0)
K_BEST = best_idx(ALL, False, COST)
C_BEST = ratio_curve(ALL, RULES[K_BEST], False, COST)
K_ALL = best_idx(ALIVE, True, 0.0)
C_ALL = ratio_curve(ALIVE, RULES[K_ALL], True, 0.0)

R_LOOK, R_SURV, R_COST, R_BEST = (float(c[-1]) for c in (C_LOOK, C_SURV, C_COST, C_BEST))
R_ALL = float(C_ALL[-1])
R_SUM = R_LOOK + R_SURV + R_COST + R_BEST
R_GAP = R_ALL / R_SUM
TT = np.arange(1, N_STEPS + 1)


def log_axes(ymax_pow, y_length=4.0):
    """纵轴按倍数的对数刻度：刻度写成 ×1、×10、×100、×1000，全是**比值**，没有货币单位。"""
    ax = Axes(x_range=[0, N_STEPS, 500], y_range=[-0.6, ymax_pow, 1],
              x_length=9.2, y_length=y_length,
              axis_config={"include_tip": False, "color": MUTED}).shift(RIGHT * 0.9 + UP * 0.1)
    ticks = VGroup()
    for p in range(0, int(ymax_pow) + 1):
        ticks.add(zh(f"×{10 ** p:,}", 20, MUTED).next_to(ax.c2p(0, p), LEFT, buff=0.15))
    return ax, ticks


def plot(ax, c, color, width=4, cap=3.6):
    """把倍数曲线画成对数纵坐标（低于 10^-0.6 的一小段夹住，不影响任何数）。"""
    y = np.clip(np.log10(np.maximum(c, 1e-6)), -0.6, cap)
    step = 5
    return ax.plot_line_graph(TT[::step], y[::step], line_color=color,
                              add_vertex_dots=False, stroke_width=width)["line_graph"]


class Lesson(Base):
    def construct(self):
        self.title("27.3", "一条回测曲线是怎么被“修”上去的",
                   "How a backtest curve gets dressed up")

        # ---------------- 一、一条老实的曲线
        self.caption("先看一条老实的曲线：规则是**随机挑出来的**，四个开关一个都没开",
                     "An honest curve first: the rule was picked at random, with all four switches off",
                     wait=1.6)
        ax, ticks = log_axes(3.4)
        l_y = zh("纵轴：相对起点的倍数（折算成老实口径的多少倍，无货币单位）", 22, MUTED) \
            .next_to(ax, UP, buff=0.12)
        l_x = zh("横轴：第几期（共 1500 期合成序列）", 22, MUTED).next_to(ax, DOWN, buff=0.25)
        self.play(Create(ax), FadeIn(ticks), FadeIn(l_y), FadeIn(l_x), run_time=1.0)
        g_base = plot(ax, C_BASE, STEEL)
        self.play(Create(g_base), run_time=1.6)
        tag_base = zh("老实口径 ×1", 24, STEEL).next_to(ax.c2p(N_STEPS, 0.0), RIGHT, buff=0.12)
        self.play(FadeIn(tag_base), run_time=0.5)
        self.caption("把它的终值定成 1 倍：往后每一条曲线，都只报“是它的多少倍”——"
                     "本动画不出现任何收益率",
                     "Its final value is set to 1: every later curve is reported only as a multiple of it",
                     wait=2.2)

        # ---------------- 二、开关①前视偏差
        self.caption("开关①　前视偏差：决定今天持不持仓的时候，"
                     "把**今天收盘才知道的收益**也算进信号里——一行代码的事",
                     "Switch 1, look-ahead: let today's close, known only afterwards, into today's signal",
                     wait=2.0)
        g_look = plot(ax, C_LOOK, YELLOW)
        self.play(Create(g_look), run_time=1.4)
        tag_look = zh(f"①前视偏差 ×{R_LOOK:.2f}", 24, YELLOW) \
            .next_to(ax.c2p(N_STEPS, float(np.log10(R_LOOK))), RIGHT, buff=0.12)
        self.play(FadeIn(tag_look), run_time=0.5)
        self.caption(f"同一份数据、同一条规则，只改了一句口径：×{R_LOOK:.2f}。"
                     f"线上根本拿不到这个量——可离线回测里拿得到",
                     f"Same data, same rule, one line of convention changed: {R_LOOK:.2f} times. "
                     f"Live you cannot have that number; offline you can",
                     wait=2.2)

        # ---------------- 三、开关②③
        self.caption("开关②　幸存者偏差：只留“活到最后”的那一半标的——"
                     "谁活下来，是**事后**才知道的",
                     "Switch 2, survivorship: keep only the half that lasted — known only in hindsight",
                     wait=1.8)
        g_surv = plot(ax, C_SURV, C_F, width=3)
        tag_surv = zh(f"②幸存者 ×{R_SURV:.2f}", 22, C_F) \
            .next_to(ax.c2p(N_STEPS, float(np.log10(R_SURV))), RIGHT, buff=0.12)
        self.play(Create(g_surv), run_time=1.1)
        self.play(FadeIn(tag_surv), run_time=0.4)
        self.caption("开关③　不计交易成本：把换手要付的那一点点抹掉",
                     "Switch 3: drop the little that turnover costs",
                     wait=1.4)
        g_cost = plot(ax, C_COST, "#3fb950", width=3)
        tag_cost = zh(f"③不计成本 ×{R_COST:.2f}", 22, "#3fb950") \
            .next_to(ax.c2p(N_STEPS, float(np.log10(R_COST))), RIGHT, buff=0.12).shift(DOWN * 0.3)
        self.play(Create(g_cost), run_time=1.1)
        self.play(FadeIn(tag_cost), run_time=0.4)
        self.caption(f"这两个看着小：×{R_SURV:.2f} 与 ×{R_COST:.2f}——"
                     f"“才百分之几十、百分之十几，不影响结论”，人就是这么想的",
                     f"These two look small, {R_SURV:.2f} and {R_COST:.2f}: 'a few tens of percent, "
                     f"it will not change the conclusion' — that is how one thinks",
                     wait=2.2)

        # ---------------- 四、开关④：在 300 条里挑最好的
        self.caption(f"开关④　多次尝试挑最好的：同一族规则里试 {N_TRY} 条，"
                     f"报**样本内**最好的那一条",
                     f"Switch 4: try {N_TRY} rules from one family and report the best in-sample one",
                     wait=1.8)
        g_best = plot(ax, C_BEST, "#d2a8ff", width=3)
        tag_best = zh(f"④挑最好 ×{R_BEST:.2f}", 22, "#d2a8ff") \
            .next_to(ax.c2p(N_STEPS, float(np.log10(R_BEST))), RIGHT, buff=0.12).shift(DOWN * 0.6)
        self.play(Create(g_best), run_time=1.1)
        self.play(FadeIn(tag_best), run_time=0.4)
        sumbox = zh(f"四个单项加起来：{R_LOOK:.2f} ＋ {R_SURV:.2f} ＋ {R_COST:.2f} ＋ "
                    f"{R_BEST:.2f} ＝ {R_SUM:.1f}", 26, INK).next_to(ax, DOWN, buff=0.9)
        self.play(FadeIn(sumbox), run_time=0.8)
        self.caption(f"四个单项加起来是 {R_SUM:.1f} 倍。"
                     f"按“各占多少”的算法，四个一起打开大概也就是这个量级——**猜错了**",
                     f"The four singles sum to {R_SUM:.1f}. Attributed that way, all four at once should "
                     f"land near there — wrong",
                     wait=2.4)
        self.clear_stage()

        # ---------------- 五、四个一起：相乘，不是相加
        self.caption("四个开关一起打开，同一份数据、同一族规则，看一眼就够了",
                     "Now all four at once, on the same data and the same family of rules",
                     wait=1.4)
        ax2, ticks2 = log_axes(3.4, y_length=4.2)
        l_y2 = zh("纵轴：相对起点的倍数（折算成老实口径的多少倍，无货币单位）", 22, MUTED) \
            .next_to(ax2, UP, buff=0.12)
        self.play(Create(ax2), FadeIn(ticks2), FadeIn(l_y2), run_time=0.9)
        b2 = plot(ax2, C_BASE, STEEL)
        s2 = plot(ax2, C_LOOK, YELLOW, width=3)
        self.play(Create(b2), Create(s2), run_time=1.2)
        sum_line = DashedLine(ax2.c2p(0, float(np.log10(R_SUM))),
                              ax2.c2p(N_STEPS, float(np.log10(R_SUM))),
                              color=MUTED, stroke_width=3)
        l_sum = zh(f"四个单项之和 ×{R_SUM:.1f}", 22, MUTED) \
            .next_to(ax2.c2p(N_STEPS, float(np.log10(R_SUM))), RIGHT, buff=0.12)
        self.play(Create(sum_line), FadeIn(l_sum), run_time=0.9)
        g_all = plot(ax2, C_ALL, "#ff7b72", width=5)
        self.play(Create(g_all), run_time=2.0)
        tag_all = zh(f"四个一起 ×{R_ALL:,.0f}", 30, "#ff7b72", weight=BOLD) \
            .next_to(ax2.c2p(N_STEPS, float(np.log10(R_ALL))), LEFT, buff=0.3).shift(UP * 0.35)
        self.play(FadeIn(tag_all, scale=1.2), run_time=0.8)
        gap = zh(f"×{R_ALL:,.0f} ÷ {R_SUM:.1f} ＝ 差 {R_GAP:.0f} 倍", 30, YELLOW, weight=BOLD) \
            .next_to(ax2, DOWN, buff=0.45)
        self.play(FadeIn(gap), run_time=0.9)
        self.caption(f"单项之和 {R_SUM:.1f}，四个一起 {R_ALL:,.0f}——**差 {R_GAP:.0f} 倍**。"
                     f"陷阱不是相加的，是**相乘**的",
                     f"The singles sum to {R_SUM:.1f}; together they give {R_ALL:,.0f}, "
                     f"{R_GAP:.0f} times apart. The traps multiply, they do not add",
                     wait=2.6)
        self.caption("为什么：前视偏差把“哪天该持仓”这件事提前告诉了规则，"
                     "于是在 300 条里挑最好的那一步，挑的是**一把已经开了挂的尺子的最大值**",
                     "Why: look-ahead already tells the rule which days to hold, so picking the best "
                     "of 300 now picks the maximum of an already rigged ruler",
                     wait=2.8)

        self.card(["陷阱是相乘的，所以“这几项各占多少”根本不成立",
                   f"①前视 ×{R_LOOK:.2f}　②幸存者 ×{R_SURV:.2f}　"
                   f"③不计成本 ×{R_COST:.2f}　④挑最好 ×{R_BEST:.2f}",
                   f"单项之和只有 {R_SUM:.1f}，四个一起却是 {R_ALL:,.0f}——归因差 {R_GAP:.0f} 倍",
                   "所以验收回测只能一条一条地堵口径，不能按“各扣几个点”折价"], wait=3.4)
