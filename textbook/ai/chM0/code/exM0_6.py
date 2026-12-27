"""算例 M0.6.1：黎曼和就是加法，切得越细越准（M0.6 节）。

算 y = x² 在 0 到 1 之间的面积（真值 1/3）。中点法的误差与条数的平方成反比：
条数乘 10，误差约除以 100。
"""
import numpy as np

from bookout import out

TRUE = 1 / 3
v = {}
err = {}
for n in (10, 100, 1000, 10000):
    w = 1.0 / n
    mid = (np.arange(n) + 0.5) * w                 # 每一条取中点的高度
    s = float((mid ** 2).sum() * w)                # 高 × 宽，加起来
    err[n] = abs(s - TRUE)
    v[f"e{n}"] = err[n]

v["rate"] = err[100] / err[1000]
assert err[10] > err[100] > err[1000] > err[10000], "条数越多误差越小"
out(**v)
