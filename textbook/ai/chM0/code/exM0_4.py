"""算例 M0.4.1—M0.4.2：高维里的两件怪事（M0.4 节）。

（1）半径 1 的球，内层半径 0.95 的小球占多少体积：维数一高，几乎什么都不剩——体积全挤在壳上。
（2）随手抓两个向量，夹角离 90 度有多远：维数一高，几乎必然接近垂直。
    这正是几千维的词向量能装下几万个互不干扰概念的原因。
"""
import numpy as np

from bookout import out

v = {}
for n in (2, 3, 10, 100):
    v[f"sh{n}"] = 0.95 ** n                       # 体积正比于半径的 n 次方

rng = np.random.default_rng(214)
for n in (2, 10, 1000):
    a = rng.normal(size=(20000, n))
    b = rng.normal(size=(20000, n))
    cos = (a * b).sum(1) / (np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1))
    v[f"a{n}"] = float(np.abs(np.degrees(np.arccos(np.clip(cos, -1, 1))) - 90).mean())

assert v["a1000"] < v["a10"] < v["a2"], "维数越高，越接近垂直"
out(**v)
