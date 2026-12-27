"""算例 M0.9.1：浮点数之间的空隙（M0.9 节）。

单精度只有约 42 亿个可表示的值。数越大，相邻两个之间隔得越远——
所以 0.1+0.2 不等于 0.3，所以几十亿个梯度累加时小的那些会被直接吃掉。
"""
import numpy as np

from bookout import out

f32 = np.float32
diff = float(abs(f32(f32(0.1) + f32(0.2)) - f32(0.3)))


def gap(x: float) -> float:
    """x 附近，相邻两个单精度数之间隔多远。"""
    return float(np.nextafter(f32(x), f32(np.inf)) - f32(x))


v = dict(diff=diff, eps1=gap(1.0), eps1k=gap(1000.0), eps1m=gap(1e6))
assert v["eps1"] < v["eps1k"] < v["eps1m"], "数越大，网眼越粗"
# 大数吃小数：累加值一大，再加小数就被舍掉
acc = f32(0.0)
for _ in range(1000):
    acc = f32(acc + f32(1.0))
assert float(f32(acc + f32(1e-8))) == float(acc), "1000 上再加 1e-8，单精度下加了等于没加"
out(**v)
