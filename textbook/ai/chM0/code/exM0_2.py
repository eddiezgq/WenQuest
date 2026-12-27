"""算例 M0.2.1：同一个加权求和的四种算法（M0.2 节）。

循环、点积、矩阵乘、卷积——四种写法，同一件事。结果只在浮点末位上有差别，
那不是算错，是加法的次序不同（M0.9 节）。
"""
import numpy as np

from bookout import out

rng = np.random.default_rng(206)
N = 64
x = rng.normal(size=N)
w = rng.normal(size=N)

s_loop = 0.0
for i in range(N):
    s_loop += w[i] * x[i]
s_dot = float(w @ x)
s_mat = float((w.reshape(1, N) @ x.reshape(N, 1))[0, 0])
s_conv = float(np.convolve(x, w[::-1], mode="valid")[0])   # 卷积＝翻转后滑动着加权求和

vals = [s_loop, s_dot, s_mat, s_conv]
gap = max(vals) - min(vals)
assert gap < 1e-10, "四种写法必须是同一个数"

out(n=N, s=s_dot, gap=gap)
