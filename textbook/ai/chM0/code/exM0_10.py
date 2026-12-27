"""算例 M0.10.1：欠拟合、刚好、过拟合（M0.10 节）。

同一组带噪声的点，用一次／三次／十五次多项式去拟合。
次数越高，训练集上越好看，新数据上越糟——这就是为什么评价模型绝不能看训练集。
"""
import numpy as np

from bookout import out

rng = np.random.default_rng(210)
N = 18


def truth(x):
    return np.sin(2.2 * x) + 0.3 * x


xs = np.sort(rng.uniform(-1.6, 1.6, N))
ys = truth(xs) + rng.normal(0, 0.18, N)
xt = np.sort(rng.uniform(-1.6, 1.6, 400))          # 没见过的新数据
yt = truth(xt) + rng.normal(0, 0.18, 400)

v = {"n": N}
for deg in (1, 3, 15):
    c = np.polyfit(xs, ys, deg)
    v[f"tr{deg}"] = float(np.sqrt(((np.polyval(c, xs) - ys) ** 2).mean()))
    v[f"te{deg}"] = float(np.sqrt(((np.polyval(c, xt) - yt) ** 2).mean()))
v["ratio"] = v["te15"] / v["te3"]
assert v["tr15"] < v["tr3"] < v["tr1"], "次数越高，训练误差越小"
assert v["te15"] > v["te3"], "十五次在新数据上必须更差"
out(**v)
