"""算例 M0.1.1：除法就是一直减（M0.1 节）。

同一个除法，两种办法：一次减一个除数（最朴素），和一位一位地移位试减（计算机真正用的）。
答案完全一样，步数差几十倍——"算法"两个字的全部意思，就在这个差里。
"""
from bookout import out

A, B = 2026, 7


def by_subtracting(a: int, b: int) -> tuple[int, int, int]:
    """一直减，数减了几次。"""
    q, steps = 0, 0
    while a >= b:
        a -= b
        q += 1
        steps += 1
    return q, a, steps


def by_shifting(a: int, b: int) -> tuple[int, int, int]:
    """移位试减：从最高位往下，减得动就记 1，减不动就记 0。"""
    n = max(a.bit_length() - b.bit_length(), 0)
    q, steps = 0, 0
    for k in range(n, -1, -1):
        steps += 1
        if a >= (b << k):
            a -= b << k
            q += 1 << k
    return q, a, steps


q1, r1, s1 = by_subtracting(A, B)
q2, r2, s2 = by_shifting(A, B)
assert (q1, r1) == (q2, r2) == divmod(A, B), "两种办法必须给同一个答案"

out(a=A, b=B, q=q1, r=r1, steps=s2, ratio=s1 / s2)
