"""Schematics of the E1 / E2 bench labs (第 214 轮), drawn with schemdraw into labs/vlab/E*/sch/*.svg.

Run: python3 vlab/models/schematics.py   (needs schemdraw; the SVGs are committed, the lab pages only inline them)
Labels match the scenario schematics in labs/vlab/E1|E2/machine_labs.yaml (R1, Q1, …, node names a, b, …)."""
from __future__ import annotations

import sys
from pathlib import Path

import schemdraw
import schemdraw.elements as e

ROOT = Path(__file__).resolve().parents[2]
schemdraw.use("svg")          # text stays text: the page font draws the Chinese labels
schemdraw.config(fontsize=12, unit=2.6, lw=1.4, font="Noto Sans SC, PingFang SC, Microsoft YaHei, sans-serif")
DRAW = {}


def sch(name, lab):
    def deco(f):
        DRAW[name] = (lab, f)
        return f
    return deco


@sch("e1_1", "E1")
def e1_1(d):
    d += (s1 := e.SourceV().up().label("E1\n12 V", loc="left"))
    d += e.Resistor().right().label("R1 1 kΩ")
    d += (a := e.Dot().label("A", loc="top"))
    d += e.Resistor().right().label("R2 2.2 kΩ")
    d += e.SourceV().down().reverse().label("E2\n6 V", loc="right")
    d += e.Line().left().tox(a.start)
    d += (g := e.Dot())
    d += e.Line().left().tox(s1.start)
    d += e.Resistor().at(a.start).down().toy(g.start).label("R3 470 Ω", loc="bottom")
    d += e.Ground().at(g.start)


def _gen(d, label="信号源"):
    d += (g := e.SourceSin().up().label(label, loc="left"))
    return g


@sch("e1_2", "E1")
def e1_2(d):
    g = _gen(d, "方波\n0↔2 V")
    d += e.Dot().label("CH1", loc="top")
    d += e.Resistor().right().label("R 10 kΩ（4.7 kΩ / 1 MΩ）")
    d += (o := e.Dot().label("CH2", loc="top"))
    d += e.Capacitor().down().label("C 10 nF（1 nF）", loc="bottom")
    d += e.Line().left().tox(g.start)
    d += e.Ground()
    d += e.Line().at(o.start).right(1.5)
    d += e.Gap().down().label(["", "RL：把 R 换成 10 mH，C 换成 100 Ω，CH2 测 100 Ω", ""])


@sch("e1_3", "E1")
def e1_3(d):
    g = _gen(d, "方波\n0↔2 V")
    d += e.Dot().label("CH1", loc="top")
    d += e.Resistor().right().label("R 100 Ω / 电位器 / 10 kΩ")
    d += e.Inductor2().right().label("L 10 mH")
    d += e.Dot().label("CH2", loc="top")
    d += e.Capacitor().down().label("C 10 nF", loc="bottom")
    d += e.Line().left().tox(g.start)
    d += e.Ground()


@sch("e1_5", "E1")
def e1_5(d):
    d += (a := e.Dot(open=True).label("1", loc="left"))
    d += e.Resistor().right().label("R1 1 kΩ")
    d += (m := e.Dot().label("m", loc="top"))
    d += e.Resistor().right().label("R3 470 Ω")
    d += e.Dot(open=True).label("2", loc="right")
    d += e.Resistor().at(m.start).down().label("R2 2.2 kΩ", loc="bottom")
    d += (b := e.Dot())
    d += e.Line().left().tox(a.start)
    d += e.Dot(open=True).label("1'", loc="left")
    d += e.Line().at(b.start).right().length(d.unit * 1)
    d += e.Dot(open=True).label("2'", loc="right")


def main(names):
    for name, (lab, f) in DRAW.items():
        if names and name not in names:
            continue
        with schemdraw.Drawing(show=False) as d:
            f(d)
        out = ROOT / "labs/vlab" / lab / "sch" / f"{name}.svg"
        out.write_bytes(d.get_imagedata("svg"))
        print(out.relative_to(ROOT))


if __name__ == "__main__":
    main(sys.argv[1:])
