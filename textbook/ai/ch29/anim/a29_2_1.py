"""动画 29.2.1（配图 29.2.1，图号 29.2.1）：掌握状态看不见，看得见的只有对错；判据是决策，不是测量。

五段：
1. 一个学生一道一道做题，画一棵**贝叶斯更新树**：每答一题，“他已经会了”的后验概率往上抬或往下压，
   抬多少压多少由蒙对率与失手率决定（做对一次，“会 : 不会”的赔率乘 (1−失手率)/蒙对率；做错一次，乘 失手率/(1−蒙对率)）；
2. 把“连对 3 题就算会了”这条规矩画上去，标出它在这个知识点上的假掌握率（算例 29.2.1 的数）；
3. 换一个蒙对率更高的知识点，**同一条规矩，假掌握率翻了好几倍**；
4. 接算例 29.1.1：题目顺序打乱之后，各模型的 AUC 掉多少——掉得多说明它真的在建模学习过程；
5. 收口：**掌握状态看不见，看得见的只有对错；判据是决策，不是测量。**

渲染服务只允许 manim、wq_anim、numpy、math、random。本片**不重算算例**：
下面这些数全部取自 `code/ex29_2.py` 与 `code/ex29_1.py` 的输出（每条都注明来处）；
画贝叶斯更新那一步用的是教科书里的那两行公式，参数是 `code/_ch29.py` 里 `SKILL_PARAMS` 的原值。
"""
import numpy as np
from manim import *
from wq_anim import *

# ---------------- 知识点参数（code/_ch29.py 的 SKILL_PARAMS，原值）
# 读图取数（3 号）：一上来就会 / 做一题学会 / 蒙对 / 失手
S_READ = {"name": "读图取数", "init": 0.25, "learn": 0.14, "guess": 0.15, "slip": 0.09}
# 判断正误（4 号）：判断题，三选一，蒙对率高
S_TF = {"name": "判断正误", "init": 0.15, "learn": 0.09, "guess": 0.33, "slip": 0.07}

# ---------------- 算例 29.2.1 的输出（code/ex29_2.py）：连对 3 题判掌握，八个知识点里这两个的假掌握率
FM3_READ = 0.0173           # s3_run3_fm：读图取数，N = 3
FM3_TF = 0.1634             # s4_run3_fm：判断正误，N = 3
FM3_POOLED = 0.059          # run3_false_mastery：八个知识点合并，N = 3
N_RUN = 3

# ---------------- 算例 29.1.1 的输出（code/ex29_1.py，rich 世界、按学生划分的测试学生）
# （名字，原顺序 AUC，打乱顺序后 AUC）
SHUF = (("贝叶斯知识追踪（估参数）", 0.758, 0.693),
        ("贝叶斯知识追踪（真参数）", 0.757, 0.694),
        ("深度知识追踪（带门）", 0.746, 0.683),
        ("深度知识追踪（不带门）", 0.708, 0.652),
        ("基线：只看知识点平均", 0.611, 0.611))

# ---------------- 一个学生的作答（1 = 对，0 = 错）：为了画树而定的示意序列，不是任何算例的输出
ANSWERS = (1, 1, 0, 1, 1, 1)


def update(pk, correct, p):
    """一次贝叶斯更新 + 一次“可能刚学会”：返回做完这一题之后的 P(已经会了)。"""
    if correct:
        num = pk * (1.0 - p["slip"])
        den = num + (1.0 - pk) * p["guess"]
    else:
        num = pk * p["slip"]
        den = num + (1.0 - pk) * (1.0 - p["guess"])
    post = num / den
    return post + (1.0 - post) * p["learn"]


def path(p, answers):
    """实际走过的后验序列（含先验），以及每一步“另一个结果”会走到哪里。"""
    pk = p["init"]
    seq = [pk]
    alt = []
    for c in answers:
        alt.append(update(pk, 1 - c, p))
        pk = update(pk, c, p)
        seq.append(pk)
    return seq, alt


def waffle(red, total=1000, cols=40, size=0.135, gap=0.03):
    """total 个小方块排成网格，其中 red 个涂红（一个方块 = 一个“被判了会”的学生）。"""
    rows = total // cols
    g = VGroup()
    for i in range(total):
        r, c = divmod(i, cols)
        col = C_F if i < red else STEEL
        g.add(Square(side_length=size, stroke_width=0, fill_color=col, fill_opacity=0.95 if i < red else 0.55)
              .move_to([c * (size + gap), -r * (size + gap), 0]))
    return g.move_to(ORIGIN)


class Lesson(Base):
    def construct(self):
        self.title("29.2", "掌握状态看不见：只看得见对错",
                   "Mastery is hidden: all you can see is right and wrong")

        # ================================ 一、贝叶斯更新树
        seq, alt = path(S_READ, ANSWERS)
        up_ratio = (1 - S_READ["slip"]) / S_READ["guess"]
        dn_ratio = S_READ["slip"] / (1 - S_READ["guess"])
        self.caption(f"一个学生在“{S_READ['name']}”上一道一道做题。他会不会，看不见；系统只能一题一题地更新“他已经会了”的概率",
                     "A student works through items on one skill. Whether they know it is hidden; the system can only update its belief item by item",
                     wait=1.8)
        ax = Axes(x_range=[0, 6.6, 1], y_range=[0, 1.0, 0.25], x_length=7.4, y_length=3.0,
                  axis_config={"include_tip": False, "color": MUTED, "include_ticks": False}).shift(LEFT * 1.6 + DOWN * 0.1)
        l_y = zh("他已经会了的概率", 22, MUTED).rotate(PI / 2).next_to(ax, LEFT, buff=0.25)
        marks = VGroup(*[zh(s, 20, MUTED).next_to(ax.c2p(0, v), LEFT, buff=0.1) for s, v in (("0", 0), ("0.5", 0.5), ("1", 1.0))])
        xs_l = VGroup(*[zh(f"第 {t} 题", 20, MUTED).next_to(ax.c2p(t, 0), DOWN, buff=0.12) for t in range(1, len(ANSWERS) + 1)])
        xs_l.add(zh("做题前", 20, MUTED).next_to(ax.c2p(0, 0), DOWN, buff=0.12))
        self.play(Create(ax), FadeIn(l_y), FadeIn(marks), FadeIn(xs_l), run_time=1.2)
        d0 = Dot(ax.c2p(0, seq[0]), radius=0.1, color=YELLOW)
        t0 = zh(f"先验 {seq[0]:.2f}", 22, YELLOW).next_to(d0, UR, buff=0.1)
        self.play(FadeIn(d0), FadeIn(t0), run_time=0.7)

        # 右侧：两个“赔率倍数”
        box = VGroup(zh("每答一题", 24, WHITE, BOLD),
                     zh(f"做对：会/不会 的赔率 ×{up_ratio:.1f}", 22, GREEN),
                     zh(f"做错：赔率 ×{dn_ratio:.2f}", 22, RED),
                     zh(f"（蒙对率 {S_READ['guess']:.2f}，失手率 {S_READ['slip']:.2f}）", 20, MUTED)
                     ).arrange(DOWN, aligned_edge=LEFT, buff=0.16).to_edge(RIGHT, buff=0.35).shift(UP * 0.7)
        self.play(FadeIn(box), run_time=0.7)

        # 顶部作答记号
        toks = VGroup()
        prev_dot, prev_val = d0, seq[0]
        trail = VGroup()
        for t, c in enumerate(ANSWERS, start=1):
            col = GREEN if c else RED
            alt_col = RED if c else GREEN
            tok = VGroup(Circle(radius=0.22, color=col, fill_color=col, fill_opacity=0.9, stroke_width=0),
                         zh("对" if c else "错", 22, BLACK)).move_to([-5.0 + (t - 1) * 0.62, 1.95, 0])
            toks.add(tok)
            here = Dot(ax.c2p(t, seq[t]), radius=0.1, color=col)
            ghost = Dot(ax.c2p(t, alt[t - 1]), radius=0.08, color=alt_col, fill_opacity=0.0, stroke_width=2).set_opacity(0.55)
            seg = Line(ax.c2p(t - 1, seq[t - 1]), ax.c2p(t, seq[t]), color=col, stroke_width=5)
            gseg = DashedLine(ax.c2p(t - 1, seq[t - 1]), ax.c2p(t, alt[t - 1]), color=alt_col, stroke_width=2.5,
                              dash_length=0.1).set_opacity(0.5)
            lab = zh(f"{seq[t]:.2f}", 22, col).next_to(here, UP if c else DOWN, buff=0.12)
            g_lab = zh(f"若{'错' if c else '对'}：{alt[t - 1]:.2f}", 18, alt_col).next_to(ghost, DOWN if c else UP, buff=0.08).set_opacity(0.7)
            rt = 0.9 if t <= 3 else 0.55
            self.play(FadeIn(tok, scale=0.6), run_time=0.3)
            self.play(Create(gseg), FadeIn(ghost), FadeIn(g_lab), run_time=rt * 0.6)
            self.play(Create(seg), FadeIn(here), FadeIn(lab), run_time=rt)
            trail.add(gseg, ghost, g_lab, seg, here, lab)
            if t == 1:
                self.caption(f"做对了：往上抬——从 {seq[0]:.2f} 抬到 {seq[1]:.2f}；虚线是“如果他做错了”会走到的地方",
                             f"Right: the belief goes up, {seq[0]:.2f} to {seq[1]:.2f}. The dashed branch is where a wrong answer would have led",
                             wait=1.6)
            elif t == 3:
                self.caption(f"做错了：往下压——从 {seq[2]:.2f} 压到 {seq[3]:.2f}。抬多少、压多少，全由蒙对率与失手率说了算",
                             f"Wrong: the belief drops, {seq[2]:.2f} to {seq[3]:.2f}. How far it moves is set by the guess and slip rates",
                             wait=1.8)
        self.caption("这棵树每一层都分叉：真实走过的是实线，没发生的是虚线。系统看见的只有对错，“会不会”永远是一个概率",
                     "The tree forks at every item: the solid line is what happened, the dashed one what did not. Mastery stays a probability",
                     wait=2.2)
        self.clear_stage()

        # ================================ 二、“连对 3 题就算会了”
        self.caption(f"最常见的判据：连对 {N_RUN} 题，就算会了。简单，老师也看得懂",
                     f"The most common rule: {N_RUN} correct in a row means mastered. Simple, and teachers can read it",
                     wait=1.6)
        toks3 = VGroup(*[VGroup(Circle(radius=0.3, color=GREEN, fill_color=GREEN, fill_opacity=0.9, stroke_width=0),
                                zh("对", 28, BLACK)) for _ in range(N_RUN)]).arrange(RIGHT, buff=0.3).shift(UP * 1.7 + LEFT * 4.2)
        arrow = Arrow(toks3.get_right() + RIGHT * 0.15, toks3.get_right() + RIGHT * 1.35, buff=0, color=YELLOW, stroke_width=5)
        verdict = zh("判：他会了", 34, YELLOW, BOLD).next_to(arrow, RIGHT, buff=0.25)
        self.play(LaggedStart(*[FadeIn(x, scale=0.6) for x in toks3], lag_ratio=0.25), run_time=1.2)
        self.play(GrowArrow(arrow), FadeIn(verdict), run_time=0.9)
        self.caption(f"可这里面混着蒙对的人。在“{S_READ['name']}”上（蒙对率 {S_READ['guess']:.2f}），"
                     f"被这条规矩判了“会”的 1000 个学生里，其实不会的有——",
                     f"But guessers slip through. On this skill (guess rate {S_READ['guess']:.2f}), of 1000 students the rule marks as mastered, how many do not know it?",
                     wait=1.6)
        wf = waffle(round(FM3_READ * 1000), size=0.11, gap=0.025).shift(DOWN * 0.55 + LEFT * 2.0)
        self.play(FadeIn(wf), run_time=1.0)
        red_n = round(FM3_READ * 1000)
        l_fm = zh(f"{red_n} 个（红）\n假掌握率 {FM3_READ:.1%}", 32, C_F, BOLD).next_to(wf, RIGHT, buff=0.5)
        self.play(FadeIn(l_fm), run_time=0.7)
        self.caption(f"{FM3_READ:.1%}——这条规矩在这个知识点上很“准”。（红 = 其实不会，蓝 = 真会了；算例 29.2.1）",
                     f"{FM3_READ:.1%}: on this skill the rule looks accurate (red = does not know it, blue = does; example 29.2.1)",
                     wait=2.2)
        self.clear_stage()

        # ================================ 三、换一个蒙对率高的知识点
        self.caption(f"换一个知识点：“{S_TF['name']}”，判断题，蒙对率 {S_TF['guess']:.2f}。规矩一个字没改，还是连对 {N_RUN} 题",
                     f"Another skill: true/false items, guess rate {S_TF['guess']:.2f}. The rule has not changed by a word: {N_RUN} correct in a row",
                     wait=1.8)
        w1 = waffle(round(FM3_READ * 1000), cols=40, size=0.105, gap=0.025).shift(LEFT * 3.4 + DOWN * 0.1)
        w2 = waffle(round(FM3_TF * 1000), cols=40, size=0.105, gap=0.025).shift(RIGHT * 3.4 + DOWN * 0.1)
        n1 = zh(f"{S_READ['name']}（蒙对率 {S_READ['guess']:.2f}）", 24, INK).next_to(w1, UP, buff=0.28)
        n2 = zh(f"{S_TF['name']}（蒙对率 {S_TF['guess']:.2f}）", 24, INK).next_to(w2, UP, buff=0.28)
        v1 = zh(f"假掌握 {FM3_READ:.1%}", 30, C_F, BOLD).next_to(w1, DOWN, buff=0.2)
        v2 = zh(f"假掌握 {FM3_TF:.1%}", 30, C_F, BOLD).next_to(w2, DOWN, buff=0.2)
        self.play(FadeIn(w1), FadeIn(n1), FadeIn(v1), run_time=0.9)
        self.play(FadeIn(w2), FadeIn(n2), FadeIn(v2), run_time=1.2)
        ratio = FM3_TF / FM3_READ
        self.caption(f"同一条规矩，假掌握率翻了 {ratio:.1f} 倍。同一个“连对 {N_RUN} 题”，在这两个知识点上根本不是一回事",
                     f"The same rule, {ratio:.1f} times the false-mastery rate: three correct in a row is not the same statement on these two skills",
                     wait=2.2)
        post_read = seq_after(S_READ, N_RUN)
        post_tf = seq_after(S_TF, N_RUN)
        self.caption(f"贝叶斯一算就清楚：连对 {N_RUN} 题之后，系统对“他会了”的把握，读图是 {post_read:.2f}，判断题只有 {post_tf:.2f}",
                     f"Bayes makes it plain: after {N_RUN} correct, belief in mastery is {post_read:.2f} on chart-reading but only {post_tf:.2f} on true/false",
                     wait=2.4)
        self.clear_stage()

        # ================================ 四、打乱顺序：谁真的在建模学习过程
        self.caption("再看预测器：把每个学生的题目顺序打乱，只改先后，不改对错的个数。AUC 掉多少？（算例 29.1.1，按学生划分）",
                     "Now the predictors: shuffle each student's item order, changing only the sequence, not the counts. How much AUC is lost? (example 29.1.1)",
                     wait=1.8)
        y0, scale = -1.55, 9.0          # AUC 0.5 画在 y0，每 0.1 AUC 画 0.9 的高
        base = Line([-6.2, y0, 0], [6.4, y0, 0], color=MUTED, stroke_width=2)
        l_base = zh("AUC = 0.5（瞎猜）", 18, MUTED).next_to(base, DOWN, buff=0.05).align_to(base, RIGHT)
        self.play(Create(base), FadeIn(l_base), run_time=0.6)
        groups = VGroup()
        for i, (nm, a0, a1) in enumerate(SHUF):
            x = -5.2 + i * 2.55
            b0 = Rectangle(width=0.8, height=(a0 - 0.5) * scale, fill_color=STEEL, fill_opacity=0.9, stroke_width=0)
            b0.move_to([x - 0.45, y0 + (a0 - 0.5) * scale / 2, 0])
            b1 = Rectangle(width=0.8, height=(a1 - 0.5) * scale, fill_color=ORANGE, fill_opacity=0.55, stroke_color=ORANGE, stroke_width=2)
            b1.move_to([x + 0.45, y0 + (a1 - 0.5) * scale / 2, 0])
            name = zh(nm.replace("（", "\n（").replace("：", "：\n") if "：" in nm else nm.replace("（", "\n（"), 17, INK).move_to([x, y0 - 0.55, 0])
            groups.add(VGroup(b0, b1, name))
        self.play(LaggedStart(*[FadeIn(g[0], shift=UP * 0.2) for g in groups], lag_ratio=0.12),
                  *[FadeIn(g[2]) for g in groups], run_time=1.4)
        lab0 = VGroup(*[zh(f"{a0:.3f}", 18, STEEL).next_to(g[0], UP, buff=0.08) for g, (_, a0, _a) in zip(groups, SHUF)])
        self.play(FadeIn(lab0), run_time=0.5)
        self.caption("蓝 = 原顺序。现在打乱——橙色是打乱之后的 AUC",
                     "Blue is the original order. Now shuffle: orange is the AUC afterwards", wait=0.8)
        self.play(LaggedStart(*[FadeIn(g[1], shift=DOWN * 0.15) for g in groups], lag_ratio=0.12), run_time=1.4)
        drops = VGroup()
        for g, (_, a0, a1) in zip(groups, SHUF):
            d = a0 - a1
            drops.add(zh(f"−{d:.3f}" if d >= 0.0005 else "0.000", 24, YELLOW if d >= 0.0005 else GREEN, BOLD)
                      .next_to(g[1], UP, buff=0.1).shift(RIGHT * 0.05))
        self.play(FadeIn(drops), run_time=0.8)
        d_gate = SHUF[2][1] - SHUF[2][2]
        d_bkt = SHUF[0][1] - SHUF[0][2]
        self.caption(f"建模了“学习是一个过程”的模型都掉：贝叶斯 −{d_bkt:.3f}，带门深度模型 −{d_gate:.3f}，掉得一样多；"
                     f"只看知识点平均的基线纹丝不动",
                     f"Models that treat learning as a process all fall: Bayesian {d_bkt:.3f}, gated deep {d_gate:.3f}, the same; the skill-mean baseline does not move",
                     wait=2.8)
        self.caption("掉得多，说明它真在用“做题的先后”；它没有谁比谁更“靠捷径”——这个课程里没量到深度模型一打乱就塌",
                     "A big drop shows it uses the order of work. Deep models did not collapse harder than Bayesian ones here",
                     wait=2.4)

        # ================================ 五、收口
        self.card(["掌握状态看不见，看得见的只有对错",
                   "“连对 3 题”“后验 ≥ 0.95”都是在这一团概率上画的一条线",
                   f"同一条线，在蒙对率不同的知识点上，假掌握率差 {ratio:.0f} 倍",
                   "判据是决策，不是测量：线画在哪，由误判的代价决定"], wait=3.6)


def seq_after(p, n):
    """连对 n 题之后的 P(已经会了)。"""
    pk = p["init"]
    for _ in range(n):
        pk = update(pk, 1, p)
    return pk
