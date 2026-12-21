"""第 32 章 32.6 节：自审清单的**第二位评分者**的独立归类。

为什么有这个文件：第 29 章讲过，一个人评一遍得出的分，不报评分者之间的一致性，
就不知道这个分有多少是尺子的事。本书的自审清单不能例外，所以归了两遍。
本文件的归类是在**只看 ch / sec / planned / measured 四个字段**的条件下做的，
没有看第一位评分者的 kind、alt、note。

分歧本身就是这一节要报的东西：不因为第一位评分者与此不同而改动任何一方。
"""
import os
import sys

KINDS = ("direction", "magnitude", "yardstick")

RATER2 = [
    {"ch": 20, "sec": "20.4", "planned": "导数阶数越高就越不能用：能量准不等于性质准，二阶导（声子、体弹模量）一定不能用", "kind": "direction", "note2": "原以为二阶导无效，实测三级都能用"},
    {"ch": 23, "sec": "23.2", "planned": "三项标定残差（俯仰、偏航、横滚）凑在一起，横向误差应当比任何单项都大", "kind": "direction", "note2": "原以为三项合起来更大，实测反而小一个量级并近乎抵消；符号反了。拿不准：0.10 倍也可算量级"},
    {"ch": 23, "sec": "23.2", "planned": "融合前的门限收得越紧，挡掉的野值越多，融合结果越好", "kind": "direction", "note2": "原以为收紧更好，实测 3σ、2σ 反而比不设门限差"},
    {"ch": 23, "sec": "23.3", "planned": "预测时域拉长，尾巴（最坏误差）会比平均值长得更快", "kind": "direction", "note2": "原以为尾巴比均值长得快，实测慢得多"},
    {"ch": 23, "sec": "23.5", "planned": "按不确定性挑着标数据，比随机加更省样本、更好", "kind": "yardstick", "note2": "两种采样口径下结论相反（省 71% 对 差 4.6%）"},
    {"ch": 23, "sec": "23.6", "planned": "感知做得越准，急刹越少", "kind": "direction", "note2": "原以为越准急刹越少，实测反而升高 89%"},
    {"ch": 24, "sec": "24.1", "planned": "行为克隆的误差随步数超线性累积（典型说法是与步数的平方成正比）", "kind": "direction", "note2": "原以为超线性，实测斜率小于 1 并饱和，即亚线性"},
    {"ch": 24, "sec": "24.3", "planned": "动作分的箱越多，成功率越高", "kind": "magnitude", "note2": "成功率先涨后平，不是反向而是收益远小于预期。拿不准：也可算原以为有效实测无效"},
    {"ch": 25, "sec": "25.4", "planned": "高负载下排队论估算必然偏低", "kind": "direction", "note2": "原以为必然偏低，实测略偏高，偏低只在假设错时出现。拿不准：+3.2% 很小，也可算量级"},
    {"ch": 25, "sec": "25.5", "planned": "搬运车加多了，总吞吐会先升后降", "kind": "direction", "note2": "原以为先升后降，实测总吞吐几乎不变，没有降。拿不准：可算量级，塌的是别的量"},
    {"ch": 26, "sec": "26.6", "planned": "做温度缩放，校准明显变好", "kind": "yardstick", "note2": "期望校准误差与负对数似然给出相反结论"},
    {"ch": 26, "sec": "26.7", "planned": "把梯度乘一遍输入，会让清醒检查（随机化模型后图应当变）明显更难通过", "kind": "magnitude", "note2": "方向对（梯度×输入略难），但差只有 0.045，远小于预期"},
    {"ch": 27, "sec": "27.2", "planned": "换成按时间划分，泄漏的图特征就会露馅", "kind": "magnitude", "note2": "方向对（按时间划分更低），但只差 1.0 个百分点，远小于预期"},
    {"ch": 27, "sec": "27.2", "planned": "偷看未来的窗口越宽，偷到的越多", "kind": "direction", "note2": "原以为越宽越多，实测到 72 小时后回落"},
    {"ch": 28, "sec": "28.1", "planned": "小预算下流行度基线平均胜出（笨基线不用调参，预算一紧就该它赢）", "kind": "direction", "note2": "原以为小预算下基线胜出，实测 1 组超参矩阵分解就已更高"},
    {"ch": 28, "sec": "28.2", "planned": "点击最优的排法，学完率明显更差", "kind": "yardstick", "note2": "每次点击量与每个推荐位量两把尺子差 3.5 倍"},
    {"ch": 28, "sec": "28.3", "planned": "收紧榜内多样性，全平台露出的课会更多（覆盖率升，点击率降）", "kind": "direction", "note2": "原以为覆盖率升，实测下降、目录变窄"},
    {"ch": 28, "sec": "28.3", "planned": "多样性必然要拿点击去换（温和降权也要付点击率）", "kind": "direction", "note2": "原以为多样性必须拿点击换，实测三样一起涨"},
    {"ch": 28, "sec": "28.4", "planned": "三种压嵌入表的办法各有各的拐点，挑一个最划算的", "kind": "direction", "note2": "原以为各有拐点可挑，实测均匀哈希第一档就塌，原判断（有拐点可选）无效"},
    {"ch": 28, "sec": "28.6", "planned": "一门好课在回路里会被慢慢挤下去", "kind": "direction", "note2": "原以为会被回路慢慢挤下去，实测从第 1 轮起就在底部，机制不成立。拿不准：只动 1 名也可算量级"},
    {"ch": 28, "sec": "28.7", "planned": "不探索的总学完数最低（不探索最差）", "kind": "direction", "note2": "原以为不探索最差，实测固定 40% 探索才最差"},
    {"ch": 29, "sec": "29.2", "planned": "带门深度模型在“被错误设定”的世界里追平甚至反超贝叶斯知识追踪", "kind": "direction", "note2": "原以为追平甚至反超，实测两个世界里都更低"},
    {"ch": 29, "sec": "29.1", "planned": "按题随机划分比按学生划分虚高", "kind": "magnitude", "note2": "方向对（按题划分略高）但差在 0.008 以内，等于没有。与第 23 条一并按没有可比差别处理"},
    {"ch": 29, "sec": "29.2", "planned": "打乱顺序后深度模型掉得比贝叶斯多（靠捷径）", "kind": "direction", "note2": "原以为深度模型掉得更多，实测贝叶斯掉得略多，符号反了。拿不准：0.063 对 0.065 几乎相等，也可算量级"},
    {"ch": 29, "sec": "29.2", "planned": "参数估不准，几百人的课也会有一成学生结论不一致", "kind": "magnitude", "note2": "方向对（估不准有分歧）但 600 人时只剩 2.5%，量级小得多"},
    {"ch": 29, "sec": "29.2", "planned": "知识追踪的参数“不可辨识”（似然面上有一条平的山脊）", "kind": "direction", "note2": "原以为有平山脊，实测没有，有无相反"},
    {"ch": 29, "sec": "29.2", "planned": "后验判据比连对 N 题更省题、假未掌握更低", "kind": "magnitude", "note2": "方向对（后验判据略省）但只省 0.3 到 0.6 题，差在噪声内"},
    {"ch": 29, "sec": "29.4", "planned": "越早预警越不准（第 8 周的预警比第 4 周准得多）", "kind": "magnitude", "note2": "方向对（第 8 周略准）但只涨 0.007，落在噪声里"},
    {"ch": 29, "sec": "29.6", "planned": "乙组的预警率与误扰率明显高于甲组", "kind": "magnitude", "note2": "方向对（乙组略高）但比值 1.15、区间几乎相接，量级远小于预期。拿不准：第 1 周 2.02 又像换口径"},
    {"ch": 29, "sec": "29.3", "planned": "人机 κ 高于人人 κ，说明机器批改得比人好", "kind": "direction", "note2": "原以为人机 kappa 高说明机器好，实测噪声大时结论反过来"},
    {"ch": 29, "sec": "29.3", "planned": "漂移 0.3 以上，机器重评的不一致与人人同一量级", "kind": "magnitude", "note2": "方向对（机器重评的不一致更少或相当）但只有人人的 0.50 倍，量级差异大"},
    {"ch": 29, "sec": "29.3", "planned": "难度估计的相关系数高，派题就不会错太多", "kind": "yardstick", "note2": "平均正确率与离散（以及相关系数与区间外比例）两把尺子给出不同图景。拿不准：也可算方向错（原以为错得少）"},
    {"ch": 29, "sec": "29.3", "planned": "出题实验的第一版就能分出好坏", "kind": "direction", "note2": "原以为第一版就能分出，实测分不出（题库太整齐）"},
    {"ch": 29, "sec": "29.5", "planned": "联合验收里独立假设不真，真实只会更糟", "kind": "direction", "note2": "原以为独立假设更乐观，实测正相关使独立假设反而偏悲观，符号反了"},
    {"ch": 30, "sec": "30.1", "planned": "纯学习模型至少追平历史平均", "kind": "direction", "note2": "原以为纯学习至少追平，实测 12 组一组都没赢"},
    {"ch": 30, "sec": "30.1", "planned": "把历史平均当特征，两个时域都多赚几个点", "kind": "magnitude", "note2": "方向对（多赚）但 60 分钟只多 0.5%，远小于预期"},
    {"ch": 30, "sec": "30.1", "planned": "插补会送分（插补过的数据比不插补更好预测）", "kind": "yardstick", "note2": "同一批干净行上看没有增益，变的是行数与评估集。拿不准：也可算方向错（插补不送分）"},
    {"ch": 30, "sec": "30.1", "planned": "预测越准延误越低，只是幅度小", "kind": "magnitude", "note2": "方向对（预测越准延误越低）但幅度差约 20 倍"},
    {"ch": 30, "sec": "30.1", "planned": "B 类比只看排队好的那一点点，是预测的功劳", "kind": "direction", "note2": "原以为是预测的功劳，实测常数预测几乎一样，预测无效"},
    {"ch": 30, "sec": "30.1", "planned": "预测窗口取一分钟，预测项更有用", "kind": "direction", "note2": "原以为预测项更有用，实测完美预测反而更差 121%"},
    {"ch": 30, "sec": "30.1", "planned": "总平均延误最低的方案，在支路上是所有方案里最差的", "kind": "direction", "note2": "原以为总平均最低的在支路最差，实测两者无分歧，自适应两头最好"},
    {"ch": 30, "sec": "30.1", "planned": "感应控制介于定时与自适应之间", "kind": "direction", "note2": "原以为感应控制居中，实测支路最好、主路付代价，位置反了"},
    {"ch": 30, "sec": "30.1", "planned": "弹性一大，行程时间回到原处", "kind": "yardstick", "note2": "人均时间与总行程时间两把尺子差近 10 倍（22.6% 对 2.5%）"},
    {"ch": 30, "sec": "30.1", "planned": "容量翻倍以内，有的（目标 × 弹性）档根本达不到", "kind": "direction", "note2": "原以为有档根本达不到，实测都能达到，只是要超过翻倍"},
    {"ch": 30, "sec": "30.2", "planned": "已知 4 个点就能唯一锁定一大半的人", "kind": "magnitude", "note2": "方向对（4 点能锁定一部分）但 29.4% 远小于一大半"},
    {"ch": 30, "sec": "30.2", "planned": "降分辨率能把唯一比例大幅救回来", "kind": "magnitude", "note2": "方向对（降分辨率有帮助）但 4 个点只少 12.5 个百分点，远小于预期"},
    {"ch": 30, "sec": "30.2", "planned": "k-匿名在轨迹上几乎不成立", "kind": "magnitude", "note2": "方向对但程度取决于已知点数，87.5% 与 34.1% 差异很大。拿不准：也可算方向错"},
    {"ch": 30, "sec": "30.4", "planned": "响应率的最优阈值与 CSI 的最优阈值重合", "kind": "yardstick", "note2": "响应率与 CSI 两把尺子的最优阈值不同（1.2 对 1.6）"},
    {"ch": 30, "sec": "30.4", "planned": "“最优阈值比 POD 严”对任何参数取值都成立", "kind": "direction", "note2": "原以为对任何参数都成立，实测 floor=0.40 时落到扫描下界，结论反过来"},
    {"ch": 30, "sec": "30.5", "planned": "相关长度越长，少数传感器越够用（曲线整体下移）", "kind": "magnitude", "note2": "方向对（长相关长度有帮助）但随机布点最大只差 1.04 倍"},
    {"ch": 30, "sec": "30.5", "planned": "最优传感器数大约二三十个", "kind": "magnitude", "note2": "原以为二三十个，实测范围 4 到 128，差好几倍"},
    {"ch": 31, "sec": "31.2", "planned": "模型对某一组更不准，是公平判据冲突的主要来源", "kind": "direction", "note2": "原以为主要来源是对某组更不准（噪声），实测基率造成的大 3.6 倍，主因换了。拿不准：也可算量级"},
    {"ch": 31, "sec": "31.3", "planned": "不知道参数就没多大威胁", "kind": "magnitude", "note2": "原以为威胁小，实测毁掉 82%，差距巨大"},
    {"ch": 31, "sec": "31.3", "planned": "对抗训练必然牺牲干净精度", "kind": "direction", "note2": "原以为必然牺牲干净精度，实测不降反升"},
    {"ch": 31, "sec": "31.3", "planned": "训练时的扰动预算开得越大越安全", "kind": "direction", "note2": "原以为越大越安全，实测开到 0.70 两项精度都掉"},
    {"ch": 31, "sec": "31.4", "planned": "最朴素的成员推断准确率很高，就说明风险大", "kind": "yardstick", "note2": "准确率与曲线下面积两把尺子：准确率高但一律答否也有 83.3%"},
    {"ch": 31, "sec": "31.4", "planned": "差分隐私的代价是一个固定的数", "kind": "magnitude", "note2": "方向对（代价随数据量变）但同一 σ 下差 12 倍，不是一个固定数"},
    {"ch": 31, "sec": "31.5", "planned": "显著图都通不过清醒检查（第 26 章的说法）", "kind": "direction", "note2": "原以为都通不过，实测原始梯度通过，对错相反"},
    {"ch": 31, "sec": "31.5", "planned": "解释不稳定是因为采样太少", "kind": "direction", "note2": "原以为是采样太少，实测翻到十六倍也只涨 0.104，原因不对。拿不准：也可算量级"},
    {"ch": 31, "sec": "31.8", "planned": "校准之后，弃权会挑得更准", "kind": "magnitude", "note2": "方向对（校准略有帮助）但两条曲线只差 -0.0008，几乎重合"},
]


def _rater1():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import revised_facts
    return revised_facts.REVISED


def check():
    rev = _rater1()
    assert len(RATER2) == len(rev), (len(RATER2), len(rev))
    for i, (a, b) in enumerate(zip(RATER2, rev)):
        assert (a["ch"], a["sec"], a["planned"]) == (b["ch"], b["sec"], b["planned"]), i
        assert a["kind"] in KINDS, (i, a["kind"])
        assert a.get("note2"), i


def cohen_kappa(a, b, labels):
    n = len(a)
    po = sum(x == y for x, y in zip(a, b)) / n
    pe = sum((a.count(c) / n) * (b.count(c) / n) for c in labels)
    return po, pe, (po - pe) / (1 - pe) if pe < 1 else 1.0


def agreement():
    """返回两位评分者的一致性：条数、比例、kappa、3x3 混淆表（行=第一位，列=第二位）、分歧最集中的一对。"""
    r1 = [e["kind"] for e in _rater1()]
    r2 = [e["kind"] for e in RATER2]
    n = len(r1)
    same = sum(x == y for x, y in zip(r1, r2))
    po, pe, kappa = cohen_kappa(r1, r2, KINDS)
    table = [[sum(1 for x, y in zip(r1, r2) if x == a and y == b) for b in KINDS] for a in KINDS]
    pairs = {}
    for i, a in enumerate(KINDS):
        for j, b in enumerate(KINDS):
            if i < j:
                pairs[(a, b)] = table[i][j] + table[j][i]
    worst = max(pairs, key=pairs.get)
    return {"n": n, "same": same, "ratio": same / n, "pe": pe, "kappa": kappa,
            "kinds": KINDS, "table": table, "pair_disagreements": pairs,
            "worst_pair": worst, "worst_count": pairs[worst]}


if __name__ == "__main__":
    check()
    print("ok")
    r = agreement()
    print("一致 %d/%d = %.1f%%，kappa = %.3f（随机一致 %.3f）" % (r["same"], r["n"], 100 * r["ratio"], r["kappa"], r["pe"]))
    print("行=第一位，列=第二位", r["kinds"])
    for k, row in zip(r["kinds"], r["table"]):
        print("%-10s" % k, row)
    print("分歧各对：", r["pair_disagreements"], "最集中：", r["worst_pair"])
