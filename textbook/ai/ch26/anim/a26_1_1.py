"""动画 26.1.1（配图 26.1.1）：一万人走一遍——患病率怎么把阳性预测值吃掉。

与算例 26.1.1（`code/ex26_1.py`）同一套显式假设、同一套算术：
灵敏度 0.90、特异度 0.95 **全程一个数都不改**，只换人群的患病率。

五段：
1. 把话说清楚：报告上印的是灵敏度与特异度，而被叫回来的人想知道的是另一个数；
   本动画用**自然频率树**把一万人分成四格，一格一格数出来；
2. 高危组（患病率 30%）：阳性预测值 0.885，每一个真阳性背后只有 0.13 个人白跑一趟；
3. 门诊人群（患病率 5%）：阳性预测值 0.486——一半对一半；
4. 普查人群（患病率 0.5%）：阳性预测值 0.083，每一个真阳性背后 11.1 个人白跑一趟，
   **与高危组差 85 倍**；三档并排看，检测本身一个参数都没动；
5. 最后一幕：要让普查人群也拿到 0.885 的阳性预测值，特异度得从 0.95 提到 0.99941
   （假阳性率缩小 85 倍）——所以“医院数据上灵敏度 0.90、特异度 0.95”这句话
   **不足以支持把它拿去做普查**。

渲染服务只允许 manim、wq_anim、numpy、math、random，所以四格表在这里按
`_ch26.expected_table` 的同一条式子重算一遍（TP = n·prev·sens，FP = n·(1−prev)(1−spec) …）。
"""
from manim import *
from wq_anim import *

SENS = 0.90                  # 灵敏度——与算例 26.1.1 同一个显式假设
SPEC = 0.95                  # 特异度——同上
N = 10000                    # 一万人走一遍
PREVS = (0.30, 0.05, 0.005)  # 高危组 / 门诊 / 普查——**显式假设，不是任何病种的发病率**
NAMES = (("初筛挑出来的高危组", "a high-risk group already picked out"),
         ("门诊人群", "people who came to a clinic with symptoms"),
         ("普查人群", "a general screening population"))


def table(prev):
    """每 N 人的四格期望人数：真阳性、假阳性、假阴性、真阴性（不抽样，直接算）。"""
    tp = N * prev * SENS
    fn = N * prev * (1.0 - SENS)
    tn = N * (1.0 - prev) * SPEC
    fp = N * (1.0 - prev) * (1.0 - SPEC)
    return tp, fp, fn, tn


def num(x):
    """人数：整数就写整数，带零头的写一位小数（0.5% 那一档的四格不是整数）。"""
    return f"{x:.0f}" if abs(x - round(x)) < 1e-9 else f"{x:.1f}"


class Lesson(Base):
    def construct(self):
        self.title("26.1", "一万人走一遍：患病率怎么把阳性预测值吃掉",
                   "Ten thousand people, one walk-through: how prevalence eats the PPV")

        # ---------------- 一、口径：报告上印的那两个数，回答的不是病人的问题
        self.caption(f"同一套检测：灵敏度 {SENS:.2f}、特异度 {SPEC:.2f}——下面全程一个数都不改",
                     f"One test throughout: sensitivity {SENS:.2f}, specificity {SPEC:.2f}, never altered",
                     wait=1.4)
        q1 = zh("报告上印的：有病的人里查出来九成，没病的人里放过去九成五", 28, INK)
        q2 = zh("被叫回来的人想知道的：我这个阳性，有多大可能是真的", 30, YELLOW)
        q3 = zh("这是两个不同的数——后一个不是检测的性质，它取决于这群人里本来有多少人有病",
                26, MUTED)
        g = VGroup(q1, q2, q3).arrange(DOWN, buff=0.45)
        fit(g, 12.0).shift(UP * 0.3)
        self.play(FadeIn(q1, shift=UP * 0.2), run_time=0.9)
        self.play(FadeIn(q2, shift=UP * 0.2), run_time=0.9)
        self.play(FadeIn(q3), run_time=0.8)
        self.caption(f"把 {N:,} 个人分成四格，一格一格数出来，这件事就清楚了",
                     f"Split {N:,} people into four cells and count: that settles it",
                     wait=1.8)
        self.clear_stage()

        # ---------------- 二、三、四、三档患病率，各走一遍同一棵树
        ppvs, wastes = [], []
        for idx, prev in enumerate(PREVS):
            tp, fp, fn, tn = table(prev)
            ppv = tp / (tp + fp)
            npv = tn / (tn + fn)
            waste = fp / tp
            ppvs.append(ppv)
            wastes.append(waste)
            zh_name, en_name = NAMES[idx]

            self.caption(f"{zh_name}：患病率 {prev:.1%}（显式假设）",
                         f"{en_name}: prevalence {prev:.1%} (an explicit assumption)", wait=1.2)

            root = self.cell(f"{N:,} 人", "", STEEL, 2.6).shift(UP * 2.2)
            sick = self.cell("有病", num(N * prev), C_F, 2.3).shift(UP * 0.45 + LEFT * 3.1)
            well = self.cell("没病", num(N * (1 - prev)), STEEL, 2.3).shift(UP * 0.45 + RIGHT * 3.1)
            self.play(FadeIn(root), run_time=0.6)
            self.play(Create(Line(root.get_bottom(), sick.get_top(), color=MUTED, stroke_width=2)),
                      Create(Line(root.get_bottom(), well.get_top(), color=MUTED, stroke_width=2)),
                      FadeIn(sick), FadeIn(well), run_time=1.0)

            tp_b = self.cell("真阳性", num(tp), YELLOW, 2.2).shift(DOWN * 1.5 + LEFT * 4.9)
            fn_b = self.cell("假阴性", num(fn), MUTED, 2.2).shift(DOWN * 1.5 + LEFT * 1.7)
            fp_b = self.cell("假阳性", num(fp), C_F, 2.2).shift(DOWN * 1.5 + RIGHT * 1.7)
            tn_b = self.cell("真阴性", num(tn), NAVY, 2.2).shift(DOWN * 1.5 + RIGHT * 4.9)
            links = VGroup(Line(sick.get_bottom(), tp_b.get_top(), color=MUTED, stroke_width=2),
                           Line(sick.get_bottom(), fn_b.get_top(), color=MUTED, stroke_width=2),
                           Line(well.get_bottom(), fp_b.get_top(), color=MUTED, stroke_width=2),
                           Line(well.get_bottom(), tn_b.get_top(), color=MUTED, stroke_width=2))
            self.play(Create(links), run_time=0.8)
            self.play(LaggedStart(FadeIn(tp_b), FadeIn(fn_b), FadeIn(fp_b), FadeIn(tn_b),
                                  lag_ratio=0.3), run_time=1.6)

            box = SurroundingRectangle(VGroup(tp_b, fp_b), color=YELLOW, buff=0.18,
                                       stroke_width=3, corner_radius=0.1)
            tag = zh(f"叫回来的一共 {num(tp + fp)} 人", 24, YELLOW).next_to(box, DOWN, buff=0.18)
            self.play(Create(box), FadeIn(tag), run_time=0.9)
            self.caption(f"阳性预测值 = {num(tp)} ÷ {num(tp + fp)} = {ppv:.3f}；"
                         f"每一个真阳性背后，白跑一趟的有 {waste:.2f} 人",
                         f"PPV = {num(tp)} / {num(tp + fp)} = {ppv:.3f}; "
                         f"{waste:.2f} people called back in vain per true positive",
                         wait=2.2)
            if idx == 2:
                self.caption(f"阴性预测值反而最高：{npv:.4f}——患病率越低，"
                             f"一张阴性报告越可信，一张阳性报告越不可信",
                             f"The NPV is highest here, {npv:.4f}: the lower the prevalence, "
                             f"the more a negative report is worth and the less a positive one is",
                             wait=2.0)
            self.clear_stage()

        # ---------------- 四（续）、三档并排：检测没动，结论全变
        self.caption("三档并排看一遍：检测本身一个参数都没动",
                     "The three side by side: not one parameter of the test has changed", wait=1.4)
        ax = Axes(x_range=[-0.5, 2.5, 1], y_range=[0, 1.0, 0.2], x_length=8.6, y_length=3.6,
                  axis_config={"include_tip": False, "color": MUTED}).shift(UP * 0.25)
        lab = zh("纵轴：阳性预测值（阳性报告里真有病的比例）", 24, MUTED).next_to(ax, UP, buff=0.12)
        self.play(Create(ax), FadeIn(lab), run_time=0.8)
        bars = VGroup()
        for i, prev in enumerate(PREVS):
            h = ax.c2p(0, ppvs[i])[1] - ax.c2p(0, 0)[1]
            bar = Rectangle(width=1.0, height=max(h, 0.02), color=YELLOW, fill_opacity=0.85,
                            stroke_width=0)
            bar.move_to(ax.c2p(i, 0), aligned_edge=DOWN)
            t = zh(f"{ppvs[i]:.3f}", 24, YELLOW).next_to(bar, UP, buff=0.12)
            n_t = zh(f"患病率 {prev:.1%}", 22, INK).next_to(ax.c2p(i, 0), DOWN, buff=0.25)
            bars.add(VGroup(bar, t, n_t))
        self.play(LaggedStart(*[GrowFromEdge(b[0], DOWN) for b in bars], lag_ratio=0.35),
                  run_time=1.6)
        self.play(*[FadeIn(b[1]) for b in bars], *[FadeIn(b[2]) for b in bars], run_time=0.8)
        self.caption(f"阳性预测值从 {ppvs[0]:.3f} 掉到 {ppvs[2]:.3f}（差 "
                     f"{ppvs[0] / ppvs[2]:.1f} 倍）；每个真阳性背后白跑一趟的人数 "
                     f"{wastes[0]:.2f} 对 {wastes[2]:.1f}——**差 {wastes[2] / wastes[0]:.0f} 倍**",
                     f"The PPV falls {ppvs[0] / ppvs[2]:.1f}-fold, and the wasted call-backs per "
                     f"true positive differ {wastes[2] / wastes[0]:.0f}-fold",
                     wait=2.4)
        self.clear_stage()

        # ---------------- 五、把话反过来说：普查要达到同样的阳性预测值，特异度得做到多少
        target = ppvs[0]
        p = PREVS[2]
        spec_need = 1.0 - p * SENS * (1 - target) / ((1 - p) * target)
        shrink = (1 - SPEC) / (1 - spec_need)
        self.card([["那么普查要做到什么程度", "What would screening have to achieve?"],
                   [f"要让患病率 {p:.1%} 的人群也拿到 {target:.3f} 的阳性预测值",
                    f"To reach a PPV of {target:.3f} at a prevalence of {p:.1%}"],
                   [f"特异度得从 {SPEC:.2f} 提到 {spec_need:.5f}："
                    f"假阳性率要缩小 {shrink:.0f} 倍",
                    f"specificity must go from {SPEC:.2f} to {spec_need:.5f} — "
                    f"a {shrink:.0f}-fold cut in the false-positive rate"],
                   ["所以“在医院数据上灵敏度 0.90、特异度 0.95”这句话，不足以支持拿它去做普查",
                    "So '0.90 sensitivity and 0.95 specificity on hospital data' "
                    "does not license screening"],
                   ["凡报阳性预测值，必须同时报阈值与患病率",
                    "Never quote a PPV without the threshold and the prevalence"]], wait=3.0)

    def cell(self, name, count, color, width):
        """树上的一格：上面一行字，下面一个人数。"""
        box = RoundedRectangle(width=width, height=0.95, corner_radius=0.12, color=color,
                               fill_color=NAVY, fill_opacity=0.55, stroke_width=3)
        text = zh(name, 24, INK)
        if count:
            text = VGroup(text, zh(f"{count} 人", 26, color)).arrange(DOWN, buff=0.06)
        fit(text, width - 0.25)
        return VGroup(box, text.move_to(box))
