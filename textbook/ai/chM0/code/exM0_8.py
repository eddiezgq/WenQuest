"""算例 M0.8.1：同一片地形，四种学习率（M0.8 节）。

地形取一个细长的碗 L = (x² + k y²)/2，k 越大谷越扁。四种学习率走同样多步：
太小爬不到、刚好几步到底、偏大在两壁之间来回但还在靠近、太大越弹越高直接发散。
"""
import numpy as np

from bookout import out

K = 12.0          # 谷有多扁（条件数就是 K）
STEPS = 60
START = np.array([2.0, 1.0])


def run(lr: float):
    w = START.copy()
    cross = 0
    for _ in range(STEPS):
        g = np.array([w[0], K * w[1]])             # 梯度
        prev = w[1]
        w = w - lr * g
        if prev * w[1] < 0:                        # 越过谷底，落到对面
            cross += 1
        if not np.isfinite(w).all() or np.abs(w).max() > 1e12:
            return float("inf"), cross
    return float((w[0] ** 2 + K * w[1] ** 2) / 2), cross


LR = {"small": 0.005, "good": 0.08, "big": 0.16, "bad": 0.18}
v = {f"lr_{k}": x for k, x in LR.items()}
for k, lr in LR.items():
    loss, cross = run(lr)
    v[f"loss_{k}"] = loss
    if k == "big":
        v["cross"] = cross
v["loss_bad"] = min(v["loss_bad"], 1e30) if np.isfinite(v["loss_bad"]) else 1e30
v["steps"] = STEPS
assert v["loss_good"] < v["loss_small"] < v["loss_bad"], "刚好 < 太小 < 太大"
assert v["cross"] > 5, "偏大的那一档应当来回穿越谷底"
out(**v)
