"""算例 M0.5.1：先转后拉 ≠ 先拉后转（M0.5 节）。

两个矩阵换个顺序，面积一样（行列式相同），形状完全不同——
矩阵乘法不可交换，不是代数上的古怪规定，是这两件事本来就不一样。
"""
import numpy as np

from bookout import out

DEG, K = 30.0, 2.0
t = np.radians(DEG)
R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]])   # 转 30 度
S = np.array([[K, 0.0], [0.0, 1.0]])                              # 横向拉 2 倍

sq = np.array([[0.0, 1.0, 1.0, 0.0], [0.0, 0.0, 1.0, 1.0]])       # 单位正方形的四个角
p_rs, p_sr = R @ S @ sq, S @ R @ sq


def area(p):
    """多边形面积（鞋带公式）。"""
    x, y = p
    return float(abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2)


gap = float(np.abs(p_rs - p_sr).max())
assert gap > 0.1, "两种顺序的结果必须明显不同"
out(deg=int(DEG), k=K, area_rs=area(p_rs), area_sr=area(p_sr),
    det=float(np.linalg.det(R @ S)), gap=gap)
