"""平缝机虚拟样机：主轴转一整圈，运动零件之间、运动零件与轴套 / 机壳 / 压脚 / 夹线器都不得重叠（第 203 轮）。

    python3 models/check_clash.py [步长度数，缺省 15]     有重叠时逐对列出最大体积（mm³）和转角，退出码 1

位姿与虚拟样机页 pose()、export_step.py 相同。要装 build123d，跑一圈几分钟，改过 proto_lockstitch.py 就跑。
"""
import itertools
import math
import sys
from pathlib import Path

import build123d as bd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import export_step as E  # noqa: E402
import proto_lockstitch as P  # noqa: E402


def vol(a, b):
    c = a & b
    if c is None:
        return 0.0
    return sum(x.volume for x in c) if isinstance(c, (list, bd.ShapeList)) else c.volume


def clashes(step=15, tol=0.001):
    up, ro, ba, tl, tk = P.upper_shaft(), P.needle_rod(), P.needle_bar(), P.takeup_lever(), P.takeup_link()
    tension, guide = P.tension_unit()
    fixed = {"bush": P.bushings(), "body": P.body(), "presser": P.presser(), "tension": tension, "guide": guide}
    ax, H, worst = bd.Axis.X, P.HS, {}
    for f in range(0, 360, step):
        a = f * P.DEG
        pp, M, _, Q = E.link_pose(f, P.LK)
        cy, cz, ly = P.RN * math.cos(a), P.RN * math.sin(a), P.RN - P.LN - P.xN(f)
        m = {
            "upper": bd.Pos(0, H, 0) * up.rotate(ax, f),
            "rod": bd.Pos(0, H + cy, cz) * ro.rotate(ax, math.degrees(math.atan2(cz, -(ly - cy)))),
            "nbar": bd.Pos(0, H + ly, 0) * ba,
            "tklever": bd.Pos(0, H + pp[1], pp[0]) * bd.Rot(E._rot_to(M[0] - pp[0], M[1] - pp[1]), 0, 0) * tl,
            "tklink": bd.Pos(0, H + Q[1], Q[0]) * bd.Rot(E._rot_to(M[0] - Q[0], M[1] - Q[1]), 0, 0) * tk,
        }
        for (i, x), (j, y) in itertools.chain(itertools.combinations(m.items(), 2), itertools.product(m.items(), fixed.items())):
            v = vol(x, y)
            if v > worst.get((i, j), (tol, 0))[0]:
                worst[i, j] = (round(v, 3), f)
    return worst


if __name__ == "__main__":
    w = clashes(int(sys.argv[1]) if len(sys.argv) > 1 else 15)
    for (i, j), (v, f) in w.items():
        print(f"{i} × {j}: {v} mm³，φ = {f}°")
    print("有重叠" if w else "转一整圈无重叠")
    sys.exit(1 if w else 0)
