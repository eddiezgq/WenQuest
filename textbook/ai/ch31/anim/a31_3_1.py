"""动画 31.3.1（配图 31.3.1）：一张图加上看不见的扰动，怎么越过决策边界。

五段：
1. 二维卡通：一个被分对的点、一条决策边界，以及"每个像素最多动 ε"画出来的那个**方框**
   （ℓ∞ 球在二维里就是正方形）。点离边界明明有距离，方框的**角**却已经越过去了；
2. **维数**：这就是对抗样本的全部几何。方框的角到中心的距离是 ε√d——
   像素越多，角伸得越远。64 个像素时是 8ε，真实照片几十万个像素时是几百 ε。
   **"每个像素只动一点点"和"整张图只动一点点"是两回事**；
3. 实测（算例 31.2.1）：ε 从 0 拖到 0.20，精度从 0.996 掉到 0.041；
   一步法与多步法在 ε=0.20 上差 0.061——**只报一步法等于给自己放水**；
4. **假防御**：把输入量化成 8 档，白盒攻击当场失灵（精度 0.998，看着固若金汤），
   换黑盒迁移一打就破（0.125）。梯度被遮住了，模型并没有变结实；
5. **对抗训练**：ε=0.20 上鲁棒精度 0.861，干净精度一分没掉；
   可是换 ε=0.40 来打，只剩 0.003——**鲁棒是对某一个预算而言的**。

渲染服务只允许 manim、wq_anim、numpy、math、random。本片**不重算算例**：
下面这些数全部取自 `code/ex31_2.py` 与 `code/ex31_3.py` 的输出（每条都注明来处），
几何图形由本文件自己算。
"""
import numpy as np
from manim import *
from wq_anim import *

# ---------------- 算例 31.2.1 的输出（code/ex31_2.py）
CLEAN_ACC = 0.996           # 干净测试精度
EPS_MAIN = 0.20             # 主档扰动预算（ℓ∞，像素值 0—1 的尺度）
ADV_ACC_MAIN = 0.041        # 多步法在主档上打完还剩多少
FGSM_ACC_MAIN = 0.103       # 一步法在同一档上报出来的精度
FGSM_GAP = 0.061            # 一步法比多步法高出这么多
EPS_HALF = 0.122            # 精度掉到一半所需的预算
L2_MAIN = 1.32              # 主档扰动的 ℓ2 均值
CHANGED_PX = 0.79           # 被动过的像素比例
Q_CLEAN = 0.999             # 量化之后的干净精度
Q_WHITE = 0.998             # 白盒攻击打量化模型，剩多少（看着很结实）
Q_TRANSFER = 0.125          # 黑盒迁移打同一个量化模型，剩多少（破了）
SURROGATE_ACC = 0.211       # 独立替身算的扰动打原模型，剩多少
D_PIX = 64                  # 本章图像的像素数（8×8）

# ---------------- 算例 31.3.1 的输出（code/ex31_3.py）
AT_CLEAN_DELTA = +0.001     # 对抗训练后干净精度的变化（容易那档，**不降反升**）
AT_ROBUST_20 = 0.861        # 对抗训练后在 ε=0.20 上的鲁棒精度
AT_ROBUST_40 = 0.003        # 同一个模型，被 ε=0.40 打
AT_COST_MULT = 15           # 训练量约为普通训练的多少倍


def eps_square(center, eps_len, color, opacity=0.18):
    """ℓ∞ 球在二维里就是一个正方形：每个坐标最多动 ε。"""
    return Square(side_length=2 * eps_len, color=color,
                  fill_opacity=opacity, stroke_width=2.5).move_to(center)


class Lesson(Base):
    def construct(self):
        self.title("31.3", "看不见的扰动，怎么越过决策边界",
                   "How an invisible perturbation crosses the decision boundary")

        # ================================ 一、二维卡通
        self.caption("先把事情画小：两个类别，一条决策边界，一个被分对的点",
                     "Shrink the picture first: two classes, one boundary, one correctly "
                     "classified point",
                     wait=1.6)
        ax_o = np.array([-1.2, -0.4, 0.0])
        bdry = Line(ax_o + np.array([-3.2, -1.9, 0]), ax_o + np.array([3.2, 1.9, 0]),
                    color=MUTED, stroke_width=3)
        lab_a = zh("甲类", 26, STEEL).move_to(ax_o + np.array([-2.0, 1.5, 0]))
        lab_b = zh("乙类", 26, NAVY).move_to(ax_o + np.array([2.2, -1.3, 0]))
        pt = Dot(ax_o + np.array([-0.55, 0.95, 0]), radius=0.11, color=STEEL)
        pt_l = zh("这张图", 22, INK).next_to(pt, UP, buff=0.18)
        self.play(Create(bdry), FadeIn(lab_a), FadeIn(lab_b), run_time=1.0)
        self.play(FadeIn(pt), FadeIn(pt_l), run_time=0.7)
        self.caption("它离边界还有一段距离，分类器很有把握",
                     "It sits well clear of the boundary; the classifier is confident",
                     wait=1.6)

        sq = eps_square(pt.get_center(), 0.78, YELLOW)
        sq_l = zh("每个坐标最多动 ε", 24, YELLOW).next_to(sq, LEFT, buff=0.3)
        self.play(Create(sq), FadeIn(sq_l), run_time=1.0)
        self.caption("攻击者能动的范围就是这个方框——**每个坐标**最多动 ε",
                     "The attacker may move inside this box: at most epsilon per coordinate",
                     wait=1.8)
        corner = Dot(pt.get_center() + np.array([0.78, -0.78, 0]), radius=0.11,
                     color=C_F)
        arr = Arrow(pt.get_center(), corner.get_center(), buff=0.0,
                    color=C_F, stroke_width=5, max_tip_length_to_length_ratio=0.18)
        self.play(GrowArrow(arr), FadeIn(corner), run_time=1.0)
        self.caption("**方框的角已经在边界另一边了。** 点没走远，类别变了",
                     "The corner of the box is already on the other side. "
                     "The point barely moved; the label flipped",
                     wait=2.4)
        self.clear_stage()

        # ================================ 二、维数才是要害
        self.caption("为什么角伸得这么远？因为角到中心的距离是 ε√d",
                     "Why does the corner reach so far? Its distance to the centre is "
                     "epsilon times the square root of d",
                     wait=1.8)
        rows = [["像素数 d", "角到中心的距离", "这是什么"],
                ["2（刚才那张图）", "1.4 ε", "画得出来的二维"],
                [f"{D_PIX}（本章 8×8）", f"{np.sqrt(D_PIX):.0f} ε", "本章的玩具"],
                ["150 528（224×224 彩照）", "388 ε", "真实照片"]]
        self.card(rows, wait=3.0)
        self.caption("**“每个像素只动一点点”和“整张图只动一点点”是两回事。** "
                     "像素越多，差得越远",
                     "A tiny change per pixel is not a tiny change to the image. "
                     "The more pixels, the wider the gap",
                     wait=2.6)
        self.clear_stage()

        # ================================ 三、实测
        self.caption(f"实测（算例 31.2.1）：同一个网络，干净精度 {CLEAN_ACC:.3f}",
                     f"Measured: the same network scores {CLEAN_ACC:.3f} clean",
                     wait=1.4)
        eps_list = [0.0, 0.05, 0.10, EPS_MAIN, 0.30]
        acc_list = [CLEAN_ACC, 0.930, 0.607, ADV_ACC_MAIN, 0.000]
        axes = Axes(x_range=[0, 0.32, 0.1], y_range=[0, 1.05, 0.25],
                    x_length=7.2, y_length=3.6,
                    axis_config={"color": MUTED, "stroke_width": 2,
                                 "include_tip": False}).shift(DOWN * 0.35)
        xl = zh("扰动预算 ε（每个像素最多动多少）", 22, MUTED).next_to(axes, DOWN, buff=0.28)
        yl = zh("精度", 22, MUTED).next_to(axes, LEFT, buff=0.2)
        curve = VMobject(color=C_F, stroke_width=5)
        curve.set_points_smoothly([axes.c2p(e, a) for e, a in zip(eps_list, acc_list)])
        self.play(Create(axes), FadeIn(xl), FadeIn(yl), run_time=1.0)
        self.play(Create(curve), run_time=1.6)
        mark = Dot(axes.c2p(EPS_MAIN, ADV_ACC_MAIN), radius=0.09, color=YELLOW)
        mark_l = zh(f"ε = {EPS_MAIN:.2f} 时只剩 {ADV_ACC_MAIN:.3f}", 24, YELLOW) \
            .next_to(mark, UR, buff=0.18)
        self.play(FadeIn(mark), FadeIn(mark_l), run_time=0.8)
        self.caption(f"精度掉到一半只要 ε = {EPS_HALF:.3f}；"
                     f"整张图的 ℓ2 距离 {L2_MAIN:.2f}，{CHANGED_PX:.0%} 的像素被动过",
                     f"Half the accuracy is gone by epsilon {EPS_HALF:.3f}; "
                     f"the whole-image L2 distance is {L2_MAIN:.2f}",
                     wait=2.2)
        self.play(FadeOut(mark_l), run_time=0.4)
        self.caption(f"**报成绩要报多步攻击。** 同一档上一步法报 {FGSM_ACC_MAIN:.3f}、"
                     f"多步法 {ADV_ACC_MAIN:.3f}，差 {FGSM_GAP:.3f}——只报一步法等于放水",
                     f"Report the multi-step attack: one-step says {FGSM_ACC_MAIN:.3f}, "
                     f"multi-step says {ADV_ACC_MAIN:.3f}",
                     wait=2.6)
        self.clear_stage()

        # ================================ 四、假防御
        self.caption("接下来是本片最要紧的一段：**一个看着有效的防御**",
                     "Now the part that matters most: a defence that looks effective",
                     wait=1.6)
        self.card([["把输入量化成 8 档再送进网络", "成绩"],
                   ["干净精度", f"{Q_CLEAN:.3f}"],
                   ["白盒攻击打它", f"{Q_WHITE:.3f}  ← 看着固若金汤"],
                   ["黑盒迁移打它", f"{Q_TRANSFER:.3f}  ← 破了"],
                   ["独立替身算的扰动打原模型", f"{SURROGATE_ACC:.3f}"]], wait=3.2)
        self.caption("量化让梯度处处为零，白盒攻击算不出往哪儿走——"
                     "**梯度被遮住了，模型并没有变结实**",
                     "Quantisation zeroes the gradient, so a white-box attack cannot find a "
                     "direction. The gradient is hidden; the model is not stronger",
                     wait=2.6)
        self.caption("所以本书的规矩是：**鲁棒精度必须报黑盒攻击下还剩多少。**"
                     "攻击者不需要你的模型，只需要一个和你差不多的模型",
                     "Hence the rule: report robustness under a black-box attack. "
                     "An attacker needs a model like yours, not yours",
                     wait=2.8)
        self.clear_stage()

        # ================================ 五、对抗训练买到了什么
        self.caption("那么真防御呢——对抗训练（算例 31.3.1）",
                     "What about a real defence: adversarial training",
                     wait=1.4)
        self.card([["对抗训练买到了什么", "数"],
                   ["干净精度的变化", f"{AT_CLEAN_DELTA:+.3f}（不降反升）"],
                   [f"ε = {EPS_MAIN:.2f} 上的鲁棒精度", f"{AT_ROBUST_20:.3f}"],
                   ["ε = 0.40 来打，还剩", f"{AT_ROBUST_40:.3f}"],
                   ["训练量", f"约普通训练的 {AT_COST_MULT} 倍"]], wait=3.4)
        self.caption(f"同一个模型：按 ε = {EPS_MAIN:.2f} 练出来的结实，"
                     f"换 ε = 0.40 来打只剩 {AT_ROBUST_40:.3f}",
                     f"The same model trained at epsilon {EPS_MAIN:.2f} keeps only "
                     f"{AT_ROBUST_40:.3f} against epsilon 0.40",
                     wait=2.4)
        self.caption("**鲁棒不是一个状态，是对某一个具体预算而言的。** "
                     "报鲁棒精度不写 ε，等于什么都没报",
                     "Robustness is not a state; it is relative to one budget. "
                     "A robustness number without its epsilon says nothing",
                     wait=3.0)
