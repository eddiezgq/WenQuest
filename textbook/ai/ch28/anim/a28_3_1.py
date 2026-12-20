"""动画 28.3.1（配图 28.3.1）：召回 → 排序 → 重排，三级漏斗每一级丢掉了什么。

五段：
1. 一个目录：本章的玩具平台 200 门课（真实平台这一级是几万门）。用户打开首页，
   理论上整本目录都可以排给他——**这是漏斗的入口，也是最后一次"大家都还在"**；
2. **召回**：几万缩到几百（本平台 200 → 40 条长候选）。丢掉的那一部分**不是排得靠后，
   是没进这场比赛**：后面两级再公平，也看不见它们；
3. **排序**：几百缩到几十（本平台 40 → 10 条推荐位）。这一级看得见的只有点击，
   所以它按点击排；
4. **重排**：条数不再减，**动的是顺序**。按算例 28.6 收紧"同一主题最多几条"：
   榜内主题数从 2.73 升到 5.80，点击率降 21%，而**全平台覆盖率不升反降**（0.614 → 0.514）；
5. 接算例 28.3 的发现：一门真实质量排第 44 名的课，开局一次都没被曝光，
   **从第 1 轮起就钉在第 190 名不动**（8 轮只动了 1 名）。它不是被排挤下去的，
   是**从来没进过这场比赛**——漏斗把"没被看见"变成了"永远看不见"。

渲染服务只允许 manim、wq_anim、numpy、math、random。本片**不重算算例**：
下面这些数全部取自 `code/ex28_3.py` 与 `code/ex28_6.py` 的输出（每条都注明来处），
漏斗的位置与颜色由本文件自己算。
"""
import numpy as np
from manim import *
from wq_anim import *

# ---------------- 玩具平台的规模（code/_ch28.py）
N_ITEMS = 200               # 目录里有多少门课
N_CAND = 40                 # 长候选：召回交给排序的条数（ex28_6 的 L_CAND）
K = 10                      # 推荐位：排序交给重排的条数

# ---------------- 算例 28.6.1 的输出（code/ex28_6.py）
TOPICS_FREE = 2.73          # 不约束时，一张榜上平均有几个主题
TOPICS_TIGHT = 5.80         # 同主题最多 2 条时
CTR_FREE = 0.2817           # 不约束时的点击率
CTR_TIGHT = 0.2220          # 同主题最多 2 条时
COV_FREE = 0.614            # 不约束时的全平台覆盖率
COV_TIGHT = 0.514           # 同主题最多 2 条时——**不升反降**
GINI_FREE = 0.700           # 曝光基尼系数
GINI_TIGHT = 0.812

# ---------------- 算例 28.3.1 的输出（code/ex28_3.py）
ROUNDS = 8
RANK_EXPLOIT = (190, 191, 191, 191, 191, 191, 191, 191)   # 纯吃老本时，那门好课每一轮的排名
RANK_LAST_EXPLORE = 159     # 留 20% 随机探索时，第 8 轮的排名
WATCH_QUALITY_RANK = 44     # 它的真实质量在全平台排第几
WATCH_DONE_RANK = 45        # 它的平均学完概率排第几
DONES_COST_PCT = 7          # 探索的代价：8 轮总学完数少百分之几


def dot_grid(n, cols, spacing, color, radius=0.055, opacity=1.0):
    """n 个小点排成网格——一个点就是一门课。"""
    g = VGroup()
    for i in range(n):
        r, c = divmod(i, cols)
        g.add(Dot([c * spacing, -r * spacing, 0], radius=radius,
                  color=color, fill_opacity=opacity))
    g.move_to(ORIGIN)
    return g


def stage_bar(width, color, label_text, count_text, y):
    """漏斗的一级：一条横条 + 名字 + 还剩多少。"""
    bar = RoundedRectangle(width=width, height=0.62, corner_radius=0.12,
                           color=color, fill_opacity=0.75, stroke_width=0).move_to([0, y, 0])
    name = zh(label_text, 26, INK).next_to(bar, LEFT, buff=0.35)
    cnt = zh(count_text, 26, YELLOW).next_to(bar, RIGHT, buff=0.35)
    return VGroup(bar, name, cnt)


class Lesson(Base):
    def construct(self):
        self.title("28.3", "漏斗不是中性的：每一级丢掉的，再也回不来",
                   "The funnel is not neutral: what a stage drops never comes back")

        # ================================ 一、入口：整本目录都还在
        self.caption(f"用户打开首页。这个玩具平台有 {N_ITEMS} 门课，"
                     f"理论上每一门都可以排给他",
                     f"A user opens the home page. This toy platform has {N_ITEMS} courses, "
                     f"and any of them could be shown",
                     wait=1.6)
        grid = dot_grid(N_ITEMS, 20, 0.42, STEEL).shift(UP * 0.45)
        self.play(LaggedStart(*[FadeIn(d) for d in grid], lag_ratio=0.004), run_time=1.8)
        box = SurroundingRectangle(grid, color=MUTED, buff=0.25, stroke_width=2)
        l_all = zh(f"目录：{N_ITEMS} 门课（真实平台这一级是几万门）", 24, MUTED) \
            .next_to(box, UP, buff=0.22)
        self.play(Create(box), FadeIn(l_all), run_time=0.9)
        self.caption("这是漏斗的入口，也是最后一次“大家都还在”",
                     "This is the mouth of the funnel — the last moment when every item is still in",
                     wait=1.8)
        self.clear_stage()

        # ================================ 二、召回：几万 → 几百
        self.caption(f"**第一级：召回。** 几万门缩到几百门——本平台 {N_ITEMS} 门缩到 "
                     f"{N_CAND} 条长候选",
                     f"Stage one, retrieval: tens of thousands down to hundreds — here "
                     f"{N_ITEMS} down to a {N_CAND}-item candidate list",
                     wait=1.6)
        kept = dot_grid(N_ITEMS, 20, 0.42, STEEL).shift(UP * 0.45)
        rng = np.random.default_rng(2831)
        keep_idx = set(int(i) for i in rng.choice(N_ITEMS, N_CAND, replace=False))
        drop = VGroup(*[kept[i] for i in range(N_ITEMS) if i not in keep_idx])
        keep = VGroup(*[kept[i] for i in sorted(keep_idx)])
        self.play(FadeIn(kept), run_time=0.8)
        self.play(drop.animate.set_color(NAVY).set_opacity(0.28),
                  *[d.animate.set_color(YELLOW).scale(1.6) for d in keep], run_time=1.4)
        l_drop = zh(f"灰掉的 {N_ITEMS - N_CAND} 门：没有被任何召回通道命中", 24, MUTED) \
            .next_to(kept, DOWN, buff=0.35)
        self.play(FadeIn(l_drop), run_time=0.6)
        self.caption("它们不是“排得靠后”，是**没进这场比赛**："
                     "后面两级再公平，也不会把它们排上来",
                     "They are not ranked low — they are not in the contest at all, "
                     "and no later stage can rank what it never sees",
                     wait=2.4)
        self.clear_stage()

        # ================================ 三、排序：几百 → 几十
        self.caption(f"**第二级：排序。** {N_CAND} 条长候选里只有 {K} 条进得了推荐位",
                     f"Stage two, ranking: only {K} of the {N_CAND} candidates get a slot",
                     wait=1.4)
        cand = dot_grid(N_CAND, 10, 0.52, YELLOW, radius=0.09).shift(UP * 1.15)
        self.play(FadeIn(cand), run_time=0.8)
        slots = VGroup(*[RoundedRectangle(width=0.86, height=0.5, corner_radius=0.08,
                                          color=STEEL, fill_opacity=0.85, stroke_width=0)
                         for _ in range(K)]).arrange(RIGHT, buff=0.14).shift(DOWN * 0.95)
        l_slot = zh(f"推荐位：{K} 条", 24, STEEL).next_to(slots, DOWN, buff=0.25)
        arrows = VGroup(*[Arrow(cand[i].get_center(), slots[j].get_top(), buff=0.12,
                                color=STEEL, stroke_width=3, max_tip_length_to_length_ratio=0.12)
                          for j, i in enumerate(range(0, K))])
        self.play(Create(slots), FadeIn(l_slot), run_time=0.8)
        self.play(LaggedStart(*[GrowArrow(a) for a in arrows], lag_ratio=0.12), run_time=1.6)
        rest = VGroup(*[cand[i] for i in range(K, N_CAND)])
        self.play(rest.animate.set_color(NAVY).set_opacity(0.3), run_time=0.8)
        self.caption(f"被挤掉的 {N_CAND - K} 条也回不来了。"
                     f"而这一级看得见的只有点击——它按点击排，不按学完排",
                     f"The {N_CAND - K} that lose a slot are gone too. And this stage can only see "
                     f"clicks, so it ranks by clicks, not by completions",
                     wait=2.4)
        self.clear_stage()

        # ================================ 四、重排：条数不变，动的是顺序
        self.caption("**第三级：重排。** 它不再减条数，动的是顺序——"
                     "业务规矩唯一能直接写进排序的地方",
                     "Stage three, re-ranking: it drops nothing, it moves things — the one place "
                     "where a business rule enters the ranking directly",
                     wait=1.8)
        bars = VGroup()
        labels = VGroup()
        items = (("榜内主题数 ÷ 8", TOPICS_FREE / 8.0, TOPICS_TIGHT / 8.0, STEEL),
                 ("点击率", CTR_FREE, CTR_TIGHT, YELLOW),
                 ("全平台覆盖率", COV_FREE, COV_TIGHT, C_F))
        for j, (name, a, b, col) in enumerate(items):
            x = -4.2 + j * 4.0
            ba = Rectangle(width=0.9, height=a * 3.0, color=col, fill_opacity=0.85,
                           stroke_width=0).move_to([x - 0.55, -1.4 + a * 1.5, 0])
            bb = Rectangle(width=0.9, height=b * 3.0, color=col, fill_opacity=0.35,
                           stroke_width=2).move_to([x + 0.55, -1.4 + b * 1.5, 0])
            bars.add(ba, bb)
            labels.add(zh(name, 23, INK).move_to([x, -1.85, 0]))
            labels.add(zh(f"{a:.3f}", 20, col).next_to(ba, UP, buff=0.1))
            labels.add(zh(f"{b:.3f}", 20, col).next_to(bb, UP, buff=0.1))
        head = zh("实心＝不约束　空心＝同一主题最多 2 条", 24, MUTED).to_edge(UP, buff=1.5)
        self.play(FadeIn(head), run_time=0.5)
        self.play(LaggedStart(*[GrowFromEdge(b, DOWN) for b in bars], lag_ratio=0.12),
                  run_time=1.8)
        self.play(FadeIn(labels), run_time=0.8)
        self.caption(f"榜内主题数从 {TOPICS_FREE:.2f} 升到 {TOPICS_TIGHT:.2f}，"
                     f"点击率降 {(1 - CTR_TIGHT / CTR_FREE) * 100:.0f}%——这笔代价是预料之中的",
                     f"Topics per list rise from {TOPICS_FREE:.2f} to {TOPICS_TIGHT:.2f} and the "
                     f"click rate falls {(1 - CTR_TIGHT / CTR_FREE) * 100:.0f}%: the expected price",
                     wait=2.0)
        mark = SurroundingRectangle(VGroup(bars[4], bars[5]), color=C_F, buff=0.2,
                                    stroke_width=3, corner_radius=0.1)
        self.play(Create(mark), run_time=0.7)
        self.caption(f"可是**全平台覆盖率不升反降**：{COV_FREE:.3f} → {COV_TIGHT:.3f}"
                     f"（降 {(1 - COV_TIGHT / COV_FREE) * 100:.0f}%），"
                     f"曝光基尼系数还从 {GINI_FREE:.3f} 升到 {GINI_TIGHT:.3f}",
                     f"But catalogue coverage falls instead of rising, and the exposure Gini goes up: "
                     f"everyone is pushed towards the same few items in each topic",
                     wait=2.6)
        self.clear_stage()

        # ================================ 五、三级走完之后：那门好课
        self.caption(f"三级走完，看一门具体的课：真实质量全平台第 {WATCH_QUALITY_RANK} 名、"
                     f"平均学完概率第 {WATCH_DONE_RANK} 名，开局一次曝光都没有",
                     f"Now one particular course: {WATCH_QUALITY_RANK}th in true quality, "
                     f"{WATCH_DONE_RANK}th in completion probability, and never once exposed at the start",
                     wait=2.2)
        ax2 = Axes(x_range=[0.5, ROUNDS + 0.5, 1], y_range=[0, N_ITEMS, 50],
                   x_length=9.4, y_length=3.6,
                   axis_config={"include_tip": False, "color": MUTED}).shift(UP * 0.15)
        l_ax = zh("横轴：第几轮“推荐 → 曝光 → 收数据 → 再训练”　"
                  "纵轴：它在模型心里排第几名（越小越靠前）", 23, MUTED) \
            .next_to(ax2, UP, buff=0.14)
        self.play(Create(ax2), FadeIn(l_ax), run_time=0.9)
        xs = list(range(1, ROUNDS + 1))
        line = ax2.plot_line_graph(xs, list(RANK_EXPLOIT), line_color=C_F,
                                   add_vertex_dots=False, stroke_width=5)["line_graph"]
        dots = VGroup(*[Dot(ax2.c2p(x, r), radius=0.08, color=C_F)
                        for x, r in zip(xs, RANK_EXPLOIT)])
        self.play(Create(line), run_time=1.6)
        self.play(FadeIn(dots), run_time=0.6)
        q_line = DashedLine(ax2.c2p(0.5, WATCH_QUALITY_RANK), ax2.c2p(ROUNDS + 0.5, WATCH_QUALITY_RANK),
                            color=STEEL, stroke_width=3)
        l_q = zh(f"它的真实质量：第 {WATCH_QUALITY_RANK} 名", 23, STEEL) \
            .next_to(q_line, UP, buff=0.1).shift(RIGHT * 2.0)
        self.play(Create(q_line), FadeIn(l_q), run_time=0.9)
        moved = abs(RANK_EXPLOIT[-1] - RANK_EXPLOIT[0])
        l_stuck = zh(f"{ROUNDS} 轮只动了 {moved} 名", 26, C_F) \
            .next_to(ax2.c2p(ROUNDS, RANK_EXPLOIT[-1]), UP, buff=0.3)
        self.play(FadeIn(l_stuck), run_time=0.6)
        self.caption(f"它不是慢慢下沉，是**从第 1 轮起就钉在第 {RANK_EXPLOIT[0]} 名不动**——"
                     f"没有点击记录的课，模型给它的向量一直是零附近的初值",
                     f"It does not sink slowly: from round one it is pinned near place "
                     f"{RANK_EXPLOIT[0]} and stays. With no clicks, its vector never leaves its "
                     f"initial value",
                     wait=2.6)
        self.caption("**不是它被排挤下去，是它从来没进过这场比赛**——"
                     "而这场比赛的训练数据，正是上一轮漏斗自己发下去的",
                     "It was never pushed out; it was never in. And the training data for the "
                     "contest is what the previous funnel itself handed out",
                     wait=2.4)
        fix = Dot(ax2.c2p(ROUNDS, RANK_LAST_EXPLORE), radius=0.1, color=YELLOW)
        arrow = Arrow(ax2.c2p(ROUNDS, RANK_EXPLOIT[-1]), ax2.c2p(ROUNDS, RANK_LAST_EXPLORE),
                      color=YELLOW, stroke_width=4, buff=0.05)
        l_fix = zh(f"留 20% 随机探索：第 {RANK_LAST_EXPLORE} 名", 23, YELLOW) \
            .next_to(fix, LEFT, buff=0.25)
        self.play(GrowArrow(arrow), FadeIn(fix), FadeIn(l_fix), run_time=1.1)
        self.caption(f"把 20% 的位置留给随机探索，它被拉前 "
                     f"{RANK_EXPLOIT[-1] - RANK_LAST_EXPLORE} 名——"
                     f"代价是 {ROUNDS} 轮总学完数少 {DONES_COST_PCT}%。探索不是免费的",
                     f"Hand 20% of the slots to random exploration and it moves up "
                     f"{RANK_EXPLOIT[-1] - RANK_LAST_EXPLORE} places — at the cost of "
                     f"{DONES_COST_PCT}% fewer completions. Exploration is not free",
                     wait=2.6)

        self.card(["漏斗不是中性的",
                   "召回丢掉的，排序和重排都看不见；排序丢掉的，重排也补不回来",
                   f"所以一门质量第 {WATCH_QUALITY_RANK} 名的课能 {ROUNDS} 轮钉在第 "
                   f"{RANK_EXPLOIT[0]} 名不动——漏斗把“没被看见”变成了“永远看不见”",
                   f"要它动，只能花钱买曝光：拉前 {RANK_EXPLOIT[-1] - RANK_LAST_EXPLORE} 名，"
                   f"学完数少 {DONES_COST_PCT}%"], wait=3.4)
