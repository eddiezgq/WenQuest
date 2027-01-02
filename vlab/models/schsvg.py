"""Hand-laid schematics of the E2 bench labs and E1-2 (第 214 轮): a small SVG drawing kit with exact placement, so
every wire, symbol and label sits where it should (schemdraw's automatic layout left overlaps in the op-amp and
rectifier drawings). Run: python3 vlab/models/schsvg.py  → labs/vlab/E*/sch/*.svg (inlined into the lab pages)."""
from __future__ import annotations

import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FONT = "Noto Sans SC, PingFang SC, Microsoft YaHei, sans-serif"


class S:
    def __init__(self, w, h):
        self.w, self.h, self.o = w, h, []

    def add(self, s):
        self.o.append(s)

    def wire(self, *p):
        self.add('<polyline fill="none" points="%s"/>' % " ".join(f"{x},{y}" for x, y in p))

    def text(self, x, y, t, a="middle", size=12):
        self.add(f'<text x="{x}" y="{y}" text-anchor="{a}" font-size="{size}" stroke="none" fill="#111">{t}</text>')

    def dot(self, x, y):
        self.add(f'<circle cx="{x}" cy="{y}" r="3" fill="#111"/>')

    def term(self, x, y, t=None, a="end", dx=-6, dy=4):
        self.add(f'<circle cx="{x}" cy="{y}" r="3.5" fill="#fff"/>')
        if t:
            self.text(x + dx, y + dy, t, a)

    def gnd(self, x, y):
        self.wire((x, y), (x, y + 8))
        for i, w in enumerate((12, 8, 4)):
            self.wire((x - w, y + 8 + 4 * i), (x + w, y + 8 + 4 * i))

    def _seg(self, x1, y1, x2, y2, body):
        """a two-terminal symbol of length `body` centred on the segment; returns (ux, uy, nx, ny, cx, cy)"""
        L = math.hypot(x2 - x1, y2 - y1)
        ux, uy = (x2 - x1) / L, (y2 - y1) / L
        cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
        a = (cx - ux * body / 2, cy - uy * body / 2)
        b = (cx + ux * body / 2, cy + uy * body / 2)
        self.wire((x1, y1), a)
        self.wire(b, (x2, y2))
        return ux, uy, -uy, ux, cx, cy, a

    def lab(self, cx, cy, nx, ny, t, off=16):
        if t:
            x, y = cx + nx * off, cy + ny * off + 4
            a = "middle" if abs(nx) < 0.5 else ("start" if nx > 0 else "end")
            self.text(round(x, 1), round(y, 1), t, a)

    def R(self, x1, y1, x2, y2, t="", side=1, arrow=False):
        ux, uy, nx, ny, cx, cy, a = self._seg(x1, y1, x2, y2, 40)
        pts = [a]
        for i in range(1, 8):
            s = 1 if i % 2 else -1
            pts.append((a[0] + ux * 5 * i + nx * 6 * s, a[1] + uy * 5 * i + ny * 6 * s))
        pts.append((a[0] + ux * 40, a[1] + uy * 40))
        self.wire(*[(round(x, 1), round(y, 1)) for x, y in pts])
        if arrow:
            self.add(f'<line x1="{cx + nx * 22}" y1="{cy + ny * 22}" x2="{cx + nx * 8}" y2="{cy + ny * 8}"/>'
                     f'<polygon points="{cx + nx * 8},{cy + ny * 8} {cx + nx * 13 + ux * 3},{cy + ny * 13 + uy * 3} '
                     f'{cx + nx * 13 - ux * 3},{cy + ny * 13 - uy * 3}" fill="#111"/>')
        self.lab(cx, cy, nx * side, ny * side, t, 18 if not arrow else 30)

    def C(self, x1, y1, x2, y2, t="", side=1, polar=False):
        ux, uy, nx, ny, cx, cy, a = self._seg(x1, y1, x2, y2, 8)
        for k in (-4, 4):
            px, py = cx + ux * k, cy + uy * k
            self.wire((round(px + nx * 11, 1), round(py + ny * 11, 1)), (round(px - nx * 11, 1), round(py - ny * 11, 1)))
        if polar:
            self.text(round(cx - ux * 10 + nx * 12, 1), round(cy - uy * 10 + ny * 12 + 4, 1), "+", size=11)
        self.lab(cx, cy, nx * side, ny * side, t, 22)

    def D(self, x1, y1, x2, y2, t="", side=1):
        """anode (x1, y1) → cathode (x2, y2)"""
        ux, uy, nx, ny, cx, cy, a = self._seg(x1, y1, x2, y2, 16)
        p1 = (a[0] + nx * 8, a[1] + ny * 8)
        p2 = (a[0] - nx * 8, a[1] - ny * 8)
        tip = (a[0] + ux * 16, a[1] + uy * 16)
        self.add('<polygon fill="#fff" points="%s"/>' % " ".join(f"{round(x, 1)},{round(y, 1)}" for x, y in (p1, p2, tip)))
        self.wire((round(tip[0] + nx * 8, 1), round(tip[1] + ny * 8, 1)), (round(tip[0] - nx * 8, 1), round(tip[1] - ny * 8, 1)))
        self.lab(cx, cy, nx * side, ny * side, t, 18)

    def src(self, x, y1, y2, t=""):
        cy = (y1 + y2) / 2
        self.wire((x, y1), (x, cy - 16))
        self.wire((x, cy + 16), (x, y2))
        self.add(f'<circle cx="{x}" cy="{cy}" r="16" fill="#fff"/>')
        self.add(f'<path d="M{x - 9} {cy} q4.5 -9 9 0 t9 0" fill="none"/>')
        if t:
            for i, line in enumerate(t.split("\\n")):
                self.text(x - 22, cy - 4 + 14 * i, line, "end")

    def bat(self, x, y1, y2, t=""):
        """a DC source, + at the top (y1)"""
        cy = (y1 + y2) / 2
        self.wire((x, y1), (x, cy - 4))
        self.wire((x, cy + 4), (x, y2))
        self.wire((x - 14, cy - 4), (x + 14, cy - 4))
        self.add(f'<line x1="{x - 7}" y1="{cy + 4}" x2="{x + 7}" y2="{cy + 4}" stroke-width="3.5"/>')
        self.text(x + 18, cy - 8, "+", "start", 11)
        if t:
            for i, line in enumerate(t.split("\\n")):
                self.text(x - 20, cy - 4 + 14 * i, line, "end")

    def arrow(self, x1, y1, x2, y2, t="", dx=0, dy=-8):
        """a reference-direction arrow from (x1, y1) to (x2, y2)"""
        import math as _m
        L = _m.hypot(x2 - x1, y2 - y1)
        ux, uy = (x2 - x1) / L, (y2 - y1) / L
        self.add(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#c0392b"/>')
        pts = f"{x2},{y2} {x2 - 8 * ux + 4 * uy},{y2 - 8 * uy - 4 * ux} {x2 - 8 * ux - 4 * uy},{y2 - 8 * uy + 4 * ux}"
        self.add(f'<polygon fill="#c0392b" stroke="#c0392b" points="{pts}"/>')
        if t:
            self.add(f'<text x="{(x1 + x2) / 2 + dx}" y="{(y1 + y2) / 2 + dy}" text-anchor="middle" font-size="12" '
                     f'stroke="none" fill="#c0392b">{t}</text>')

    def lamp(self, x, y, t=""):
        """an incandescent lamp centred at (x, y): circle with a cross, leads up and down (±14)"""
        self.add(f'<circle cx="{x}" cy="{y}" r="10" fill="#fff"/><line x1="{x - 7}" y1="{y - 7}" x2="{x + 7}" y2="{y + 7}"/>'
                 f'<line x1="{x + 7}" y1="{y - 7}" x2="{x - 7}" y2="{y + 7}"/>')
        if t:
            self.text(x + 14, y + 4, t, "start", 10)

    def meter(self, x, y, t="A"):
        self.add(f'<circle cx="{x}" cy="{y}" r="11" fill="#fff"/>')
        self.text(x, y + 4, t, "middle", 11)

    def nand(self, x, y, n=2, t=""):
        """NAND gate: inputs on the left edge at x (n of them, 16 px apart, centred on y), output end returned"""
        h = max(36, 16 * n + 4)
        self.add(f'<path fill="#fff" d="M{x + 10} {y - h / 2} h20 a{h / 2} {h / 2} 0 0 1 0 {h} h-20 z"/>')
        self.add(f'<circle cx="{x + 30 + h / 2 + 4}" cy="{y}" r="4" fill="#fff"/>')
        ins = [(x, y + (i - (n - 1) / 2) * 16) for i in range(n)]
        for px, py in ins:
            self.wire((px, py), (x + 10, py))
        out = (x + 30 + h / 2 + 18, y)
        self.wire((x + 30 + h / 2 + 8, y), out)
        if t:
            self.text(x + 26, y + 4, t, "middle", 10)
        return ins, out

    def opamp(self, x, y, t="741"):
        """inverting input (x, y−20), non-inverting (x, y+20), output (x+80, y)"""
        self.add(f'<polygon fill="#fff" points="{x + 10},{y - 40} {x + 10},{y + 40} {x + 70},{y}"/>')
        self.wire((x, y - 20), (x + 10, y - 20))
        self.wire((x, y + 20), (x + 10, y + 20))
        self.wire((x + 70, y), (x + 80, y))
        self.text(x + 18, y - 16, "−", "start", 14)
        self.text(x + 18, y + 25, "+", "start", 14)
        self.text(x + 36, y + 4, t, "middle", 11)
        return (x, y - 20), (x, y + 20), (x + 80, y)

    def bjt(self, x, y, t="", pnp=False, right=True):
        """base lead end (x, y); collector (x+30, y−32) top, emitter (x+30, y+32) bottom (pnp: emitter top)"""
        s = 1 if right else -1
        bx = x + 14 * s
        self.add(f'<circle cx="{x + 22 * s}" cy="{y}" r="18" fill="#fff"/>')
        self.wire((x, y), (bx, y))
        self.wire((bx, y - 11), (bx, y + 11))
        top, bot = (x + 30 * s, y - 32), (x + 30 * s, y + 32)
        self.wire((bx, y - 6), (x + 30 * s, y - 18), top)
        self.wire((bx, y + 6), (x + 30 * s, y + 18), bot)
        if not pnp:   # arrow out of the emitter (bottom)
            ex, ey = x + 30 * s, y + 18
            self.add(f'<polygon fill="#111" points="{ex},{ey} {ex - 9 * s},{ey - 1} {ex - 4 * s},{ey - 8}"/>')
        else:         # arrow into the base from the emitter (top)
            ex, ey = bx + 6 * s, y - 9
            self.add(f'<polygon fill="#111" points="{ex - 4 * s},{ey + 2} {ex + 5 * s},{ey - 1} {ex + 1 * s},{ey + 7}"/>')
        if t:
            self.text(x + 44 * s, y + 4, t, "start" if right else "end")
        return top, bot

    def rect(self, x, y, w, h, t=""):
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>')
        if t:
            self.text(x + w / 2, y + h / 2 + 4, t)

    def svg(self):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}" '
                f'stroke="#111" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" font-family="{FONT}">'
                f'<rect width="{self.w}" height="{self.h}" fill="#fff" stroke="none"/>' + "".join(self.o) + "</svg>\n")


DRAW = {}


def sch(name, lab, w, h):
    def deco(f):
        DRAW[name] = (lab, w, h, f)
        return f
    return deco


def pm12(d, x, y):
    d.text(x, y, "电源 ±12 V：7 脚接 +12 V，4 脚接 −12 V", "start", 11)


@sch("e1_2", "E1", 460, 230)
def e1_2(d):
    d.src(60, 50, 170, "方波\\n0↔2 V")
    d.wire((60, 50), (90, 50))
    d.dot(90, 50)
    d.text(98, 72, "CH1", "start")
    d.R(90, 50, 230, 50, "R：10 kΩ / 4.7 kΩ / 1 MΩ", -1)
    d.dot(230, 50)
    d.text(222, 72, "CH2", "end")
    d.wire((230, 50), (270, 50), (270, 80))
    d.C(270, 80, 270, 140, "C：10 nF / 1 nF")
    d.wire((270, 140), (270, 170), (60, 170))
    d.gnd(165, 170)
    d.text(20, 215, "RL：把 R 换成 10 mH、把 C 换成 100 Ω，CH2 测 100 Ω 两端（∝ 电流）", "start", 11)


@sch("e2_1", "E2", 560, 340)
def e2_1(d):
    d.wire((120, 30), (380, 30))
    d.text(380, 22, "+12 V", "middle")
    d.R(140, 30, 140, 140, "R_B1 47k", -1)
    d.R(140, 140, 140, 250, "R_B2 10k", -1)
    d.gnd(140, 250)
    d.dot(140, 140)
    d.C(140, 140, 60, 140, "C1 10µ", 1, True)
    d.term(60, 140, "u_i")
    d.wire((140, 140), (240, 140))
    c, e = d.bjt(240, 140, "Q1 9013")
    d.R(270, 30, 270, 100, "R_C 2.2k", -1)
    d.wire((270, 100), c)
    d.dot(270, 100)
    d.C(270, 100, 380, 100, "C2 10µ", -1, True)
    d.dot(380, 100)
    d.text(392, 96, "u_o", "start")
    d.R(380, 100, 380, 220, "R_L 10k")
    d.gnd(380, 220)
    d.wire(e, (270, 200))
    d.dot(270, 200)
    d.R(270, 200, 270, 290, "R_E 470", 1)
    d.gnd(270, 290)
    d.wire((270, 200), (320, 200))
    d.C(320, 200, 320, 290, "C_E 100µ", -1, True)
    d.gnd(320, 290)
    d.text(20, 330, "9013 平面朝自己：E B C；电解电容 + 接直流电位高的一边", "start", 11)


@sch("e2_2", "E2", 560, 360)
def e2_2(d):
    d.wire((150, 30), (410, 30))
    d.text(280, 22, "+12 V")
    d.R(150, 30, 150, 110, "R_C1 10k", -1)
    d.R(410, 30, 410, 110, "R_C2 10k")
    d.term(150, 110, "c1", "start", 8, -4)
    d.term(410, 110, "c2", "end", -8, -4)
    c1, e1 = d.bjt(120, 142, "Q1")
    c2, e2 = d.bjt(440, 142, "Q2", right=False)
    d.wire((150, 110), c1)
    d.wire((410, 110), c2)
    d.wire(e1, (150, 200))
    d.wire(e2, (410, 200))
    d.R(150, 200, 410, 200, "R_P 100 Ω 调零", 1, arrow=True)
    d.wire((280, 182), (280, 230))
    d.R(280, 230, 280, 310, "R_E 10k（或恒流源）")
    d.text(280, 330, "−12 V")
    d.dot(120, 142)
    d.wire((120, 142), (60, 142))
    d.term(60, 142, "u_i1")
    d.R(120, 142, 120, 260, "10k", -1)
    d.gnd(120, 260)
    d.R(440, 142, 440, 260, "10k")
    d.gnd(440, 260)
    d.text(20, 352, "恒流源：Q3 集电极接 R_P 滑动端，基极 10k/10k 分压（地、−12 V），发射极 4.7k 到 −12 V", "start", 11)


@sch("e2_3", "E2", 760, 380)
def e2_3(d):
    d.wire((130, 30), (560, 30))
    d.text(560, 22, "+12 V")
    d.term(30, 160, "u_i", "start", -2, -10)
    d.C(30, 160, 110, 160, "C_in 10µ", -1, True)
    d.dot(130, 160)
    d.wire((110, 160), (190, 160))
    d.R(130, 30, 130, 160, "R_B11 47k", -1)
    d.R(130, 160, 130, 290, "R_B12 10k", -1)
    d.gnd(130, 290)
    c, e = d.bjt(190, 160, "Q1")
    d.R(220, 30, 220, 110, "R_C1 4.7k", -1)
    d.wire((220, 110), c)
    d.dot(220, 110)
    d.wire(e, (220, 210))
    d.dot(220, 210)
    d.R(220, 210, 220, 260, "R_E1A 100", -1)
    d.dot(220, 260)
    d.R(220, 260, 220, 330, "R_E1B 1k", 1)
    d.gnd(220, 330)
    d.wire((220, 260), (270, 260))
    d.C(270, 260, 270, 330, "100µ", -1, True)
    d.gnd(270, 330)
    d.C(220, 110, 330, 110, "C_12 10µ", -1, True)
    d.wire((330, 110), (360, 110), (360, 160), (420, 160))
    d.dot(390, 160)
    d.R(390, 30, 390, 160, "R_B21 47k", -1)
    d.R(390, 160, 390, 300, "R_B22 10k", -1)
    d.gnd(390, 300)
    c2, e2 = d.bjt(420, 160, "Q2")
    d.R(450, 30, 450, 110, "R_C2 2.2k", -1)
    d.wire((450, 110), c2)
    d.dot(450, 110)
    d.wire(e2, (450, 230))
    d.R(450, 230, 450, 300, "470", 1)
    d.gnd(450, 300)
    d.wire((450, 230), (500, 230))
    d.C(500, 230, 500, 300, "100µ", -1, True)
    d.gnd(500, 300)
    d.C(450, 110, 580, 110, "C_out 10µ", -1, True)
    d.dot(600, 110)
    d.wire((580, 110), (600, 110))
    d.text(612, 106, "u_o", "start")
    d.R(600, 110, 600, 230, "R_L 10k")
    d.gnd(600, 230)
    d.wire((600, 110), (660, 110), (660, 360), (480, 360))
    d.R(480, 360, 300, 360, "R_F 10k（负反馈：接 Q1 发射极）", 1)
    d.wire((300, 360), (240, 360), (240, 210), (220, 210))


@sch("e2_4", "E2", 520, 260)
def e2_4(d):
    n, p, o = d.opamp(250, 140)
    d.wire(p, (230, 160), (230, 190))
    d.gnd(230, 190)
    d.wire(n, (200, 120))
    d.dot(200, 120)
    d.R(200, 120, 80, 120, "R1 10k", -1)
    d.term(80, 120, "u_i")
    d.wire((200, 120), (200, 60))
    d.R(200, 60, 350, 60, "R_F 100k（积分器：10 nF ∥ 1 MΩ）", -1)
    d.wire((350, 60), (350, 140))
    d.dot(350, 140)
    d.wire(o, (380, 140))
    d.term(380, 140, "u_o", "start", 8)
    pm12(d, 20, 240)
    d.text(20, 222, "同相：u_i 接 3 脚、R1 接地；跟随器：6 脚接 2 脚", "start", 11)


@sch("e2_5", "E2", 580, 280)
def e2_5(d):
    d.term(40, 170, "u_i")
    d.R(40, 170, 160, 170, "R1 10k", -1)
    d.dot(160, 170)
    d.text(160, 190, "a")
    d.R(160, 170, 280, 170, "R2 10k", -1)
    d.dot(280, 170)
    d.C(280, 170, 280, 240, "C2 10n")
    d.gnd(280, 240)
    n, p, o = d.opamp(320, 150)
    d.wire((280, 170), p)
    d.wire(n, (310, 130), (310, 100), (420, 100), (420, 150))
    d.dot(420, 150)
    d.wire(o, (460, 150))
    d.term(460, 150, "u_o", "start", 8)
    d.wire((160, 170), (160, 50))
    d.C(160, 50, 440, 50, "C1 10n", -1)
    d.wire((440, 50), (440, 150))
    d.dot(440, 150)
    d.text(20, 270, "高通：R1、R2 换成 10 nF，C1、C2 换成 10 kΩ", "start", 11)
    pm12(d, 300, 270)


@sch("e2_6", "E2", 620, 330)
def e2_6(d):
    n, p, o = d.opamp(300, 150)
    d.wire(n, (250, 130))
    d.dot(250, 130)
    d.R(250, 130, 170, 130, "R_G 10k", -1)
    d.gnd(170, 130)
    d.wire((250, 130), (250, 50))
    d.R(250, 50, 340, 50, "10k ∥ 两只 1N4148", -1)
    d.R(340, 50, 430, 50, "4.7k", -1)
    d.R(430, 50, 520, 50, "电位器 10k", 1, arrow=True)
    d.wire((520, 50), (520, 150))
    d.dot(520, 150)
    d.wire(o, (560, 150))
    d.term(560, 150, "u_o", "start", 8)
    d.wire(p, (200, 170))
    d.dot(200, 170)
    d.R(200, 170, 200, 260, "R 10k", 1)
    d.gnd(200, 260)
    d.wire((200, 170), (110, 170))
    d.C(110, 170, 110, 260, "C 10n", 1)
    d.gnd(110, 260)
    d.wire((520, 150), (520, 290), (420, 290))
    d.R(420, 290, 320, 290, "R 10k", 1)
    d.C(320, 290, 230, 290, "C 10n", 1)
    d.wire((230, 290), (220, 290), (220, 170), (200, 170))
    d.text(20, 320, "方波–三角波：比较器（10k、22k）+ 积分器（10k、100n），首尾相接", "start", 11)


@sch("e2_7", "E2", 640, 380)
def e2_7(d):
    n, p, o = d.opamp(160, 190)
    d.wire(p, (150, 210), (150, 240))
    d.gnd(150, 240)
    d.wire(n, (130, 170))
    d.dot(130, 170)
    d.R(130, 170, 40, 170, "10k", -1)
    d.term(40, 170, "u_i", "start", -2, -10)
    d.wire(o, (290, 190))
    d.dot(290, 190)
    d.D(290, 120, 290, 190, "D1", -1)
    d.D(290, 190, 290, 260, "D2", -1)
    d.dot(290, 120)
    d.dot(290, 260)
    d.R(290, 50, 290, 120, "470", -1)
    d.R(290, 260, 290, 340, "470", -1)
    d.text(290, 44, "+12 V")
    d.text(290, 356, "−12 V")
    d.wire((290, 120), (360, 120))
    d.wire((290, 260), (360, 260))
    c1, e1 = d.bjt(360, 120, "TIP41")
    e2, c2 = d.bjt(360, 260, "TIP42", pnp=True)
    d.text(390, 80, "+12 V")
    d.text(390, 312, "−12 V")
    d.R(390, 152, 390, 190, "")
    d.text(400, 176, "1 Ω", "start", 10)
    d.R(390, 190, 390, 228, "")
    d.text(400, 214, "1 Ω", "start", 10)
    d.dot(390, 190)
    d.wire((390, 190), (520, 190))
    d.dot(520, 190)
    d.R(520, 190, 520, 300, "R_L 8 Ω/10 W")
    d.gnd(520, 300)
    d.wire((520, 190), (560, 190), (560, 20), (130, 20))
    d.R(500, 20, 400, 20, "R_F 47k（接负载端）", -1)
    d.wire((130, 20), (130, 170))
    d.text(20, 372, "无偏置时两管基极直接接 6 脚；“反馈取自运放输出”时 R_F 接 6 脚", "start", 11)


@sch("e2_8", "E2", 640, 300)
def e2_8(d):
    d.src(50, 80, 200, "12 V~\\n50 Hz")
    cx, cy, r = 170, 140, 60
    L, T, Rr, B = (cx - r, cy), (cx, cy - r), (cx + r, cy), (cx, cy + r)
    d.D(L[0], L[1], T[0], T[1], "D1", -1)
    d.D(B[0], B[1], L[0], L[1], "D4", -1)
    d.D(Rr[0], Rr[1], T[0], T[1], "D2", 1)
    d.D(B[0], B[1], Rr[0], Rr[1], "D3", 1)
    d.wire((50, 80), (50, 60), (90, 60), (90, cy), L)
    d.wire((50, 200), (50, 230), (250, 230), (250, cy), Rr)
    d.dot(*T)
    d.dot(*B)
    d.wire(T, (cx, 50), (300, 50))
    d.dot(300, 50)
    d.wire(B, (cx, 260), (600, 260))
    d.dot(300, 260)
    d.C(300, 50, 300, 260, "C_F 2200µ", -1, True)
    d.wire((300, 50), (360, 50))
    d.rect(360, 30, 80, 44, "7805")
    d.text(366, 88, "IN", "start", 9)
    d.text(434, 88, "OUT", "end", 9)
    d.wire((400, 74), (400, 260))
    d.dot(400, 260)
    d.text(405, 100, "GND", "start", 9)
    d.wire((440, 50), (600, 50))
    d.dot(490, 50)
    d.dot(560, 50)
    d.text(490, 40, "+5 V")
    d.C(490, 50, 490, 260, "10µ", 1, True)
    d.dot(490, 260)
    d.R(560, 50, 560, 260, "5 Ω 负载", -1)
    d.dot(560, 260)
    d.text(320, 290, "整流桥 − 端 = 电路的地（示波器地夹夹这里）；先试 470 µF，纹波不达标再换 2200 µF", "middle", 11)


@sch("j5_1", "J5", 540, 290)
def j5_1(d):
    d.bat(100, 60, 220, "E1 12 V\\n主电源")
    d.wire((100, 60), (110, 60))
    d.R(110, 60, 240, 60, "R1 470")
    d.wire((240, 60), (270, 60))
    d.dot(270, 60)
    d.text(270, 48, "A")
    d.R(270, 60, 270, 220, "R3 2.2k", 1)
    d.wire((270, 60), (300, 60))
    d.R(300, 60, 430, 60, "R2 1k")
    d.wire((430, 60), (480, 60))
    d.bat(480, 60, 220, "")
    d.text(462, 136, "E2 9 V", "end")
    d.text(462, 152, "备用电池", "end", 11)
    d.wire((100, 220), (480, 220))
    d.gnd(270, 220)
    d.arrow(140, 92, 210, 92, "I1", 0, 16)
    d.arrow(400, 92, 330, 92, "I2", 0, 16)
    d.arrow(300, 110, 300, 170, "I3", 14, 4)
    d.text(20, 280, "红色箭头 = 参考方向；电压的参考方向与电流相同（红表笔接箭头起点）", "start", 11)


@sch("j5_2", "J5", 560, 290)
def j5_2(d):
    d.bat(80, 50, 190, "E 12 V")
    d.wire((80, 50), (90, 50))
    d.R(90, 50, 210, 50, "R1 1k")
    d.wire((210, 50), (230, 50))
    d.dot(230, 50)
    d.R(230, 50, 230, 190, "R2 2.2k", 1)
    d.wire((230, 50), (260, 50))
    d.R(260, 50, 380, 50, "R3 470")
    d.wire((380, 50), (420, 50))
    d.term(420, 50, "out", "start", 8, 4)
    d.wire((80, 190), (420, 190))
    d.term(420, 190, "", "start")
    d.gnd(230, 190)
    d.add('<rect x="20" y="20" width="380" height="200" fill="none" stroke="#7f8c8d" stroke-dasharray="5 4"/>')
    d.text(220, 236, "虚线框 = 编码器接口板电源（对外看是 U_oc 串 R_eq）", "middle", 11)
    d.text(20, 258, "外特性：out 与地之间接 10 kΩ 电位器（1、2 脚当可变电阻），", "start", 11)
    d.text(20, 276, "万用表（mA 孔）串在 out 与电位器之间，CH1 夹电位器上端（DC 耦合）", "start", 11)


@sch("j5_6", "J5", 560, 390)
def j5_6(d):
    d.wire((120, 30), (380, 30))
    d.text(380, 22, "+12 V", "middle")
    d.R(140, 30, 140, 95, "R_B1 10k", -1)
    d.R(140, 95, 140, 160, "R_W 100k", -1, arrow=True)
    d.R(140, 160, 140, 270, "R_B2 10k", -1)
    d.gnd(140, 270)
    d.dot(140, 160)
    d.C(140, 160, 60, 160, "C1 10µ", 1, True)
    d.term(60, 160, "u_i")
    d.wire((140, 160), (240, 160))
    c, e = d.bjt(240, 160, "Q1 9013")
    d.R(270, 30, 270, 115, "R_C 2.2k", -1)
    d.wire((270, 115), c)
    d.dot(270, 115)
    d.C(270, 115, 380, 115, "C2 10µ", -1, True)
    d.dot(380, 115)
    d.text(392, 111, "u_o", "start")
    d.R(380, 115, 380, 240, "R_L 2.2k")
    d.gnd(380, 240)
    d.R(e[0], e[1], 270, 250, "R_F 100", -1)
    d.dot(270, 250)
    d.R(270, 250, 270, 330, "R_E 1k", 1)
    d.gnd(270, 330)
    d.wire((270, 250), (320, 250))
    d.C(320, 250, 320, 330, "C_E 100µ", -1, True)
    d.gnd(320, 330)
    d.text(20, 380, "R_W 用电位器的 1、2 脚当可变电阻；9013 平面朝自己 E B C", "start", 11)


@sch("j5_7", "J5", 720, 370)
def j5_7(d):
    d.text(110, 22, "+12 V")
    d.wire((110, 28), (110, 40))
    d.dot(110, 40)
    d.R(110, 40, 50, 120, "", 1)
    d.R(110, 40, 170, 120, "", -1)
    d.R(50, 120, 110, 200, "", 1)
    d.R(170, 120, 110, 200, "", -1)
    d.dot(110, 200)
    d.gnd(110, 200)
    d.dot(50, 120)
    d.dot(170, 120)
    d.text(42, 116, "S−", "end")
    d.text(178, 136, "S+", "start")
    d.text(110, 125, "称重", "middle", 11)
    d.text(110, 139, "传感器", "middle", 11)
    d.text(110, 232, "四片应变片各 350 Ω", "middle", 11)
    n, p, o = d.opamp(300, 120, "U1")
    d.wire((170, 120), (170, 100), (190, 100))
    d.R(190, 100, 280, 100, "R1 1k", -1)
    d.wire((280, 100), n)
    d.dot(290, 100)
    d.wire((290, 100), (290, 55))
    d.R(290, 55, 400, 55, "R_F1 100k", -1)
    d.wire((400, 55), (400, 120))
    d.wire(o, (400, 120))
    d.dot(400, 120)
    d.text(400, 142, "u_o1", "middle", 11)
    d.wire((50, 120), (50, 250), (190, 250))
    d.R(190, 250, 280, 250, "R2 1k")
    d.wire((280, 250), (290, 250), (290, 140), p)
    d.dot(290, 250)
    d.R(290, 250, 290, 310, "R3 100k", -1)
    d.gnd(290, 310)
    n2, p2, o2 = d.opamp(510, 150, "U2")
    d.R(400, 120, 490, 130, "R4 4.7k", -1)
    d.wire((490, 130), n2)
    d.dot(495, 130)
    d.wire(p2, (495, 170), (495, 200))
    d.gnd(495, 200)
    d.wire((495, 130), (495, 80))
    d.R(495, 80, 565, 80, "R5 4.7k", -1)
    d.R(565, 80, 635, 80, "R_W 10k", -1, arrow=True)
    d.wire((635, 80), (635, 150))
    d.wire(o2, (635, 150))
    d.dot(635, 150)
    d.wire((635, 150), (670, 150))
    d.term(670, 150, "输出", "start", 8)
    d.text(640, 175, "1 V = 1 kg", "start", 11)
    d.text(20, 362, "U1 的 1、5 脚之间接 10 kΩ 调零电位器，滑动端接 −12 V；两片 741：7 脚 +12 V、4 脚 −12 V", "start", 11)


@sch("j5_8", "J5", 760, 480)
def j5_8(d):
    d.text(20, 20, "① 三人表决器 Y = AB + BC + CA（与非门实现）", "start", 12)
    i1, o1 = d.nand(150, 60, 2, "&amp;")
    i2, o2 = d.nand(150, 120, 2, "&amp;")
    i3, o3 = d.nand(150, 180, 2, "&amp;")
    for (lab, y) in (("A（S1）", 46), ("B（S2）", 82), ("C（S3）", 118)):
        d.term(40, y, "", "end")
        d.text(46, y - 6, lab, "start", 10)
    d.wire((40, 46), (70, 46), (70, i1[0][1]), i1[0])
    d.dot(70, 52)
    d.wire((70, 52), (70, 188), i3[1])
    d.wire((40, 82), (90, 82), (90, i1[1][1]), i1[1])
    d.dot(90, 82)
    d.wire((90, 82), (90, i2[0][1]), i2[0])
    d.wire((40, 118), (110, 118), (110, i2[1][1]), i2[1])
    d.dot(110, 128)
    d.wire((110, 128), (110, i3[0][1]), i3[0])
    i4, o4 = d.nand(330, 120, 4, "&amp;")
    d.wire(o1, (300, 60), (300, i4[0][1]), i4[0])
    d.wire(o2, (290, 120), (290, i4[1][1]), i4[1])
    d.wire(o3, (300, 180), (300, i4[2][1]), i4[2])
    d.wire(i4[3], (310, i4[3][1]), (310, 210))
    d.text(310, 224, "+5 V", "middle", 11)
    d.wire(o4, (450, 120))
    d.term(450, 120, "Y → L1", "start", 8)
    d.text(150, 214, "74LS00 三个门", "start", 11)
    d.text(330, 168, "74LS20", "middle", 11)
    d.text(20, 262, "② N 进制计数器：与非门检出状态 N → CLR̄（六进制检 QB·QC，十二进制检 QC·QD）", "start", 12)
    d.rect(150, 280, 130, 100, "")
    d.text(215, 300, "74LS161", "middle", 12)
    d.text(156, 320, "CLK", "start", 10)
    d.text(156, 360, "CLR̄", "start", 10)
    for i, q in enumerate(("QA", "QB", "QC", "QD")):
        d.text(274, 304 + 20 * i, q, "end", 10)
        d.wire((280, 300 + 20 * i), (400, 300 + 20 * i))
    d.term(60, 316, "CP", "end", -6, 4)
    d.wire((60, 316), (150, 316))
    d.rect(400, 280, 110, 100, "")
    d.text(455, 334, "74LS48", "middle", 12)
    d.wire((510, 330), (560, 330))
    d.rect(560, 290, 60, 80, "")
    d.text(590, 336, "8", "middle", 34)
    d.text(590, 388, "共阴数码管", "middle", 10)
    ia, oa = d.nand(330, 430, 2, "&amp;")
    d.wire((300, 320), (300, ia[0][1]), ia[0])
    d.dot(300, 320)
    d.wire((315, 340), (315, ia[1][1]), ia[1])
    d.dot(315, 340)
    d.text(360, 466, "与非门（74LS00）", "middle", 10)
    d.wire(oa, (440, 430), (440, 456), (130, 456), (130, 356), (150, 356))
    d.text(480, 420, "ENP、ENT、LOAD̄ 接 +5 V", "start", 10)
    d.text(480, 436, "QB、QC 接与非门 → 六进制", "start", 10)
    d.text(480, 452, "QC、QD 接与非门 → 十二进制", "start", 10)


@sch("j5_3", "J5", 640, 330)
def j5_3(d):
    d.term(30, 50, "L", "end")
    d.term(30, 290, "N", "end")
    d.rect(60, 30, 90, 40, "功率表 W")
    d.wire((30, 50), (60, 50))
    d.text(64, 84, "I*、I 串在总线上；U*、U 并在 L、N", "start", 10)
    d.wire((150, 50), (190, 50))
    d.meter(202, 50, "J")
    d.wire((213, 50), (250, 50))
    d.dot(250, 50)
    d.wire((250, 50), (300, 50))
    d.meter(312, 50, "JL")
    d.wire((323, 50), (350, 50))
    d.rect(350, 36, 80, 28, "镇流器")
    d.wire((430, 50), (470, 50), (470, 110))
    d.rect(440, 110, 60, 120, "")
    d.text(470, 176, "灯管", "middle", 11)
    d.text(506, 122, "A1", "start", 10)
    d.text(506, 226, "B2", "start", 10)
    d.wire((480, 120), (540, 120), (540, 145))
    d.add('<circle cx="540" cy="170" r="14" fill="#fff"/>')
    d.text(540, 174, "S", "middle", 11)
    d.text(560, 174, "启辉器", "start", 10)
    d.wire((540, 195), (540, 220), (480, 220))
    d.text(506, 140, "A2", "start", 10)
    d.text(506, 214, "B1", "start", 10)
    d.wire((470, 230), (470, 290), (30, 290))
    d.wire((250, 50), (250, 120))
    d.meter(250, 132, "JC")
    d.wire((250, 143), (250, 190))
    d.C(250, 190, 250, 250, "电容箱 C", -1)
    d.wire((250, 250), (250, 290))
    d.dot(250, 290)
    d.text(20, 322, "J 总电流、JL 灯管支路、JC 电容支路：电流插孔平时是通的，插头插进去才把电流表串入", "start", 10)


@sch("j5_4", "J5", 620, 300)
def j5_4(d):
    for i, (l, ph) in enumerate((("L1", "A"), ("L2", "B"), ("L3", "C"))):
        y = 40 + 60 * i
        d.term(30, y, l, "end")
        d.wire((30, y), (100, y))
        d.meter(112, y, "J" + ph)
        d.wire((123, y), (200, y))
        for k in range(3):
            d.wire((200, y), (200 + 60 * k + 40, y))
            d.lamp(200 + 60 * k + 40, y + 18)
            d.wire((200 + 60 * k + 40, y + 28), (200 + 60 * k + 40, y + 40), (420, y + 40))
        d.text(400, y - 6, f"{ph} 相灯组（3 × 25 W）", "middle", 10)
        d.wire((420, y + 40), (460, y + 40))
    d.wire((460, 80), (460, 200))
    d.dot(460, 80); d.dot(460, 140); d.dot(460, 200)
    d.text(470, 144, "N′", "start", 11)
    d.wire((460, 200), (460, 250), (420, 250))
    d.meter(408, 250, "JN")
    d.wire((397, 250), (30, 250))
    d.term(30, 250, "N", "end")
    d.text(20, 290, "断中线：拆掉 N′ 到 JN 的线；JA、JB、JC、JN 为电流插孔", "start", 10)


@sch("j5_9", "J5", 680, 320)
def j5_9(d):
    d.term(30, 40, "L", "end")
    d.term(30, 100, "N", "end")
    d.R(60, 100, 60, 200, "R_n 4 Ω", -1)
    d.wire((30, 100), (60, 100))
    d.dot(60, 100)
    d.gnd(60, 200)
    d.rect(110, 25, 110, 90, "漏电保护器")
    d.wire((30, 40), (110, 40))
    d.wire((60, 100), (110, 100))
    d.wire((220, 40), (300, 40))
    d.wire((220, 100), (300, 100))
    d.rect(300, 25, 140, 90, "")
    d.text(370, 66, "用电设备", "middle", 11)
    d.text(370, 82, "（金属外壳）", "middle", 10)
    d.add('<line x1="320" y1="40" x2="400" y2="110" stroke-dasharray="4 3" stroke="#c0392b"/>')
    d.text(410, 108, "碰壳", "start", 10)
    d.wire((370, 115), (370, 150))
    d.dot(370, 150)
    d.text(378, 146, "PE", "start", 10)
    d.wire((370, 150), (300, 150))
    d.R(300, 150, 300, 230, "R_g 4 Ω", -1)
    d.gnd(300, 230)
    d.wire((370, 150), (480, 150))
    d.R(480, 150, 480, 220, "人体 1 kΩ")
    d.meter(480, 232, "J")
    d.wire((480, 243), (480, 260))
    d.gnd(480, 260)
    d.text(20, 300, "漏电试验：漏电保护器出线 Lo → 试验电阻（100 kΩ～5 kΩ）→ 插孔 JK → 大地", "start", 10)


# relay–contactor symbols for the control-cabinet drawing (GB/T 4728 style, vertical)
def _no(d, x, y1, y2, t=""):
    m = (y1 + y2) / 2
    d.wire((x, y1), (x, m - 10))
    d.wire((x, m + 10), (x, y2))
    d.wire((x, m + 10), (x - 9, m - 10))
    if t:
        d.text(x + 8, m + 4, t, "start", 10)


def _nc(d, x, y1, y2, t=""):
    m = (y1 + y2) / 2
    d.wire((x, y1), (x, m - 10))
    d.wire((x, m - 10), (x + 9, m - 10))
    d.wire((x, m + 10), (x, y2))
    d.wire((x, m + 10), (x + 10, m - 13))
    if t:
        d.text(x - 6, m + 4, t, "end", 10)


def _coil(d, x, y1, y2, t=""):
    m = (y1 + y2) / 2
    d.wire((x, y1), (x, m - 10))
    d.wire((x, m + 10), (x, y2))
    d.rect(x - 14, m - 10, 28, 20)
    d.text(x, m + 4, t, "middle", 10)


@sch("j5_5", "J5", 900, 470)
def j5_5(d):
    # main circuit
    X = (50, 80, 110)
    for x, t in zip(X, ("L1", "L2", "L3")):
        d.term(x, 30, t, "middle", 0, -8)
        d.wire((x, 30), (x, 60))
        _no(d, x, 60, 100)
        d.wire((x, 100), (x, 120))
        d.rect(x - 5, 120, 10, 24)
        d.wire((x, 144), (x, 170))
        d.wire((x, 170), (x, 190))
        _no(d, x, 190, 230)
    d.text(125, 84, "QF", "start", 10); d.text(125, 136, "FU1", "start", 10); d.text(38, 214, "KM1", "end", 10); d.dot(50, 170)
    # KM2 in parallel with KM1's inputs; its outputs swapped L1 <-> L3
    d.wire((50, 170), (160, 170))
    d.wire((80, 160), (190, 160))
    d.wire((110, 150), (220, 150))
    d.dot(80, 160)
    d.dot(110, 150)
    for x in (160, 190, 220):
        d.wire((x, 170 if x == 160 else 160 if x == 190 else 150), (x, 190))
        _no(d, x, 190, 230)
    d.text(232, 214, "KM2", "start", 10)
    d.wire((50, 230), (50, 260))
    d.wire((80, 230), (80, 260))
    d.wire((110, 230), (110, 260))
    d.wire((160, 230), (160, 250), (110, 250))
    d.wire((190, 230), (190, 244), (80, 244))
    d.wire((220, 230), (220, 256), (50, 256))
    for x in X:
        d.dot(x, 250 if x == 110 else 244 if x == 80 else 256)
    d.rect(40, 260, 80, 24)
    d.text(80, 276, "FR", "middle", 10)
    for x, t in zip(X, ("U", "V", "W")):
        d.wire((x, 284), (x, 330))
        d.text(x - 6, 322, t, "end", 10)
    d.add('<circle cx="80" cy="360" r="30" fill="#fff"/>')
    d.text(80, 358, "M", "middle", 14)
    d.text(80, 374, "3~", "middle", 10)
    d.wire((50, 330), (62, 336))
    d.wire((110, 330), (98, 336))
    d.wire((80, 330), (80, 330))
    d.text(140, 410, "KM2 出线对调 L1、L3 → 反转", "start", 10)
    # control circuit (ladder)
    d.term(300, 40, "L1（FU1 后）", "start", 8, 4)
    d.wire((300, 40), (300, 56))
    d.rect(295, 56, 10, 22)
    d.text(312, 72, "FU2", "start", 10)
    _nc(d, 300, 78, 118, "FR")
    _nc(d, 300, 118, 158, "SB1")
    d.dot(300, 170)
    d.wire((300, 158), (300, 170), (620, 170))
    for x, sb, kh, sbx, sq, kx, coil in ((360, "SB2", "KM1", "SB3", "SQ2", "KM2", "KM1"), (560, "SB3", "KM2", "SB2", "SQ1", "KM1", "KM2")):
        d.wire((x, 170), (x, 180))
        d.dot(x, 180)
        d.wire((x, 180), (x + 40, 180))
        d.wire((x, 180), (x, 190))
        _no(d, x, 190, 230, sb)
        _no(d, x + 40, 190, 230, kh)
        d.wire((x + 40, 180), (x + 40, 190))
        d.wire((x + 40, 230), (x + 40, 240), (x, 240))
        d.wire((x, 230), (x, 240))
        d.dot(x, 240)
        d.wire((x, 240), (x, 250))
        _nc(d, x, 250, 290, sbx)
        _nc(d, x, 290, 330, sq)
        _nc(d, x, 330, 370, kx)
        _coil(d, x, 370, 420, coil)
        d.wire((x, 420), (x, 440))
    d.wire((360, 440), (560, 440))
    d.wire((460, 440), (460, 452))
    d.term(460, 456, "N", "start", 8, 4)
    d.text(640, 200, "自锁：KM 13-14 并在启动按钮上", "start", 10)
    d.text(640, 270, "按钮互锁：对方按钮的常闭 1-2", "start", 10)
    d.text(640, 310, "限位：SQ 常闭 1-2 到头断开", "start", 10)
    d.text(640, 350, "接触器互锁：对方 KM 21-22", "start", 10)
    d.text(640, 222, "自动往返：SQ1 3-4 并 SB2、SQ2 3-4 并 SB3", "start", 10)
    d.text(640, 400, "线圈 220 V（相线—N）", "start", 10)


@sch("j2_1", "J2", 700, 300)
def j2_1(d):
    # (a) half deflection
    d.text(150, 20, "（a）半偏法测表头内阻", "middle", 11)
    d.bat(40, 60, 200, "E")
    d.wire((40, 60), (40, 50), (80, 50))
    d.wire((80, 50), (90, 50))
    d.wire((110, 50), (120, 50))
    d.add('<line x1="90" y1="50" x2="108" y2="40"/>')
    d.text(100, 34, "K", "middle", 10)
    d.R(120, 50, 200, 50, "R1", 1, arrow=True)
    d.wire((200, 50), (240, 50), (240, 100))
    d.meter(240, 111, "µA")
    d.wire((240, 122), (240, 200), (40, 200))
    d.dot(240, 80)
    d.dot(240, 150)
    d.wire((240, 80), (290, 80))
    d.R(290, 80, 290, 150, "R2", -1, arrow=True)
    d.wire((290, 150), (240, 150))
    # (b) calibration against the potentiometer
    d.text(520, 20, "（b）改装电压表用电位差计校准", "middle", 11)
    d.bat(370, 60, 200, "E")
    d.wire((370, 60), (370, 50), (430, 50), (430, 70))
    d.R(430, 70, 430, 190, "RH", 1)
    d.wire((430, 190), (430, 200), (370, 200))
    d.arrow(470, 130, 440, 130)
    d.wire((470, 130), (500, 130), (500, 60), (560, 60))
    d.wire((430, 200), (500, 200), (500, 230), (560, 230))
    d.dot(500, 200)
    d.R(560, 60, 620, 60, "R_m")
    d.wire((620, 60), (640, 60), (640, 100))
    d.meter(640, 111, "µA")
    d.wire((640, 122), (640, 230), (560, 230))
    d.dot(500, 130)
    d.wire((500, 130), (500, 170), (510, 170))
    d.wire((600, 170), (640, 170))
    d.dot(640, 170)
    d.rect(510, 150, 90, 40, "")
    d.text(555, 166, "UJ31", "middle", 10)
    d.text(555, 181, "未知 ×10", "middle", 9)
    d.text(20, 270, "电位差计：工作电源 E₂ 接 E+/E−，检流计接 G+/G−；先 K2“标准”调 Rp 指零，再 K2“未知”调测量盘指零", "start", 10)
    d.text(20, 286, "改装表示值 = 格数 × 0.05 V", "start", 10)


@sch("j2_2", "J2", 520, 300)
def j2_2(d):
    # the diamond a (left) c (top) b (right) d (bottom)
    a, c, b, dd = (80, 150), (240, 60), (400, 150), (240, 240)
    d.R(a[0], a[1], c[0], c[1], "R1", -1)
    d.R(c[0], c[1], b[0], b[1], "R2", -1)
    d.R(a[0], a[1], dd[0], dd[1], "R_x", 1)
    d.R(dd[0], dd[1], b[0], b[1], "R0", 1, arrow=True)
    for p, t in ((a, "a"), (c, "c"), (b, "b"), (dd, "d")):
        d.dot(*p)
        d.text(p[0] + (-10 if p is a else 10 if p is b else 0), p[1] + (-8 if p is c else 18 if p is dd else 4), t, "middle", 11)
    d.wire(c, (240, 110))
    d.meter(240, 121, "G")
    d.wire((240, 132), (240, 140))
    d.R(240, 140, 240, 205, "RP", 1, arrow=True)
    d.wire((240, 205), dd)
    d.wire(a, (30, 150), (30, 280), (460, 280), (460, 150), b)
    d.bat(30, 190, 250, "E")
    d.text(440, 272, "K", "middle", 10)
    d.text(260, 20, "平衡：R_x = R0·R1 / R2；交换法 R_x = √(R0·R0′)", "middle", 11)


@sch("j2_7", "J2", 520, 290)
def j2_7(d):
    d.add('<circle cx="160" cy="130" r="100" fill="#f1f1f1"/>')
    d.add('<circle cx="160" cy="130" r="100" fill="none" stroke-width="5" stroke="#888"/>')
    d.add('<circle cx="160" cy="130" r="14" fill="#888"/>')
    for r in (26, 42, 64):
        d.add(f'<circle cx="160" cy="130" r="{r}" fill="none" stroke="#2a5fd0" stroke-dasharray="4 3"/>')
    d.text(160, 134, "A", "middle", 11)
    d.text(272, 124, "B", "middle", 11)
    d.wire((160, 130), (160, 20), (330, 20))
    d.bat(330, 20, 120, "10 V")
    d.wire((330, 120), (330, 130), (262, 130))
    d.dot(262, 130)
    d.rect(380, 170, 80, 36, "V")
    d.wire((420, 206), (420, 250), (160, 250), (160, 233))
    d.dot(160, 233)
    d.wire((380, 188), (240, 188), (240, 170))
    d.dot(240, 170)
    d.text(248, 164, "P（探针）", "start", 10)
    d.text(260, 278, "同轴：U(r) = U₀ ln(b/r) / ln(b/a)，a = 8 mm，b = 60 mm", "middle", 10)

@sch("j2_3", "J2", 640, 240)
def j2_3(d):
    d.text(140, 20, "（a）RC 相位差", "middle", 11)
    d.src(40, 60, 180)
    d.text(62, 124, "1 kHz", "start", 10)
    d.wire((40, 60), (40, 50), (80, 50))
    d.R(80, 50, 160, 50, "1 kΩ")
    d.wire((160, 50), (200, 50), (200, 90))
    d.C(200, 90, 200, 150, "100 nF", -1)
    d.wire((200, 150), (200, 190), (40, 190), (40, 180))
    d.dot(80, 50)
    d.dot(200, 70)
    d.text(80, 38, "CH1", "middle", 10)
    d.text(214, 74, "CH2", "start", 10)
    d.gnd(120, 190)
    d.text(460, 20, "（b）李萨如图形测未知频率", "middle", 11)
    d.rect(330, 70, 90, 50, "待测信号源")
    d.wire((420, 85), (470, 85))
    d.text(476, 89, "CH1（X）", "start", 10)
    d.src(560, 60, 160)
    d.text(540, 114, "信号源", "end", 10)
    d.wire((560, 60), (560, 50), (600, 50))
    d.text(596, 40, "CH2（Y）", "end", 10)
    d.wire((375, 120), (375, 190), (560, 190), (560, 160))
    d.gnd(470, 190)
    d.text(330, 225, "图形不转时 f_Y / f_X = X 方向切点数 / Y 方向切点数", "start", 10)


@sch("j2_4", "J2", 620, 230)
def j2_4(d):
    d.text(130, 20, "（a）RC：τ = (R + 50 Ω)·C_x", "middle", 11)
    d.src(40, 60, 180)
    d.text(62, 124, "方波", "start", 10)
    d.wire((40, 60), (40, 50), (80, 50))
    d.R(80, 50, 160, 50, "10 kΩ")
    d.wire((160, 50), (200, 50), (200, 90))
    d.C(200, 90, 200, 150, "C_x", -1)
    d.wire((200, 150), (200, 190), (40, 190), (40, 180))
    d.gnd(120, 190)
    d.text(430, 20, "（b）RLC：欠阻尼、临界、过阻尼", "middle", 11)
    d.src(300, 60, 180)
    d.text(322, 124, "方波", "start", 10)
    d.wire((300, 60), (300, 50), (330, 50))
    d.R(330, 50, 400, 50, "R / 电位器", 1, arrow=True)
    d.add('<path d="M400 50 h10 c0 -12 14 -12 14 0 c0 -12 14 -12 14 0 c0 -12 14 -12 14 0 c0 -12 14 -12 14 0 h10" fill="none"/>')
    d.text(438, 34, "L_x", "middle", 10)
    d.wire((476, 50), (520, 50), (520, 90))
    d.C(520, 90, 520, 150, "10 nF", -1)
    d.wire((520, 150), (520, 190), (300, 190), (300, 180))
    d.gnd(410, 190)
    d.text(300, 222, "R总 = R + 50 Ω + 电感直流电阻；R总 = 2√(L/C) 时临界", "start", 10)


@sch("j2_5", "J2", 640, 280)
def j2_5(d):
    # the Hall element: a square, I_s left→right, V_H top/bottom; the magnet's field into the page
    d.add('<rect x="270" y="90" width="100" height="100" fill="#eef3fb"/>')
    for x in (290, 320, 350):
        for y in (110, 140, 170):
            d.add(f'<circle cx="{x}" cy="{y}" r="4" fill="none" stroke="#2a5fd0" stroke-width="1"/>')
            d.add(f'<circle cx="{x}" cy="{y}" r="1.2" fill="#2a5fd0" stroke="none"/>')
    d.text(320, 82, "B（垂直纸面，由电磁铁 I_M 产生）", "middle", 10)
    d.rect(40, 115, 90, 50, "I_s 恒流")
    d.wire((130, 130), (170, 130))
    d.rect(170, 115, 60, 50, "K1")
    d.wire((230, 140), (270, 140))
    d.wire((370, 140), (400, 140), (400, 240), (150, 240), (150, 150), (130, 150))
    d.arrow(240, 128, 262, 128, "I_s", 0, -6)
    d.wire((320, 90), (320, 60), (480, 60))
    d.wire((320, 190), (320, 220), (480, 220))
    d.rect(480, 110, 80, 60, "mV / 锁相")
    d.wire((480, 60), (520, 60), (520, 110))
    d.wire((480, 220), (520, 220), (520, 170))
    d.text(330, 56, "H+", "start", 10)
    d.text(330, 232, "H−", "start", 10)
    d.text(560, 250, "K2：电磁铁电流 I_M 换向", "end", 10)
    d.text(320, 272, "V_H = R_H·I_s·B / d；四次换向 V_H = (V1 − V2 + V3 − V4) / 4", "middle", 10)


@sch("j2_6", "J2", 600, 270)
def j2_6(d):
    # two coils seen edge-on, a compass between them, the circuit below
    d.add('<ellipse cx="200" cy="110" rx="14" ry="70" fill="#f5efe0"/><ellipse cx="300" cy="110" rx="14" ry="70" fill="#f5efe0"/>')
    d.add('<circle cx="250" cy="110" r="24" fill="#fff"/><path d="M250 92 L256 110 L250 128 L244 110 Z" fill="#c62828" stroke="none"/>')
    d.wire((150, 110), (350, 110))
    d.text(360, 114, "线圈轴线（东西向）", "start", 10)
    d.text(250, 26, "N 匝、半径 R，间距 = R", "middle", 10)
    d.arrow(250, 200, 250, 160, "北（B_h）", 8, 0)
    d.wire((200, 180), (200, 230), (420, 230))
    d.wire((300, 180), (300, 210), (420, 210))
    d.rect(420, 195, 60, 50, "换向")
    d.wire((480, 210), (520, 210), (520, 150))
    d.rect(490, 110, 60, 40, "mA")
    d.wire((520, 110), (520, 60), (560, 60))
    d.bat(560, 60, 130, "E")
    d.wire((560, 130), (560, 160))
    d.R(560, 160, 560, 245, "R", 1, arrow=True)
    d.wire((560, 245), (560, 255), (480, 255), (480, 230))
    d.text(20, 262, "B_c = 0.7155 μ0·N·I / R；tan θ = B_c / B_h", "start", 10)


@sch("j2_8", "J2", 680, 260)
def j2_8(d):
    # the ring sample with primary N1 and secondary N2
    d.add('<circle cx="300" cy="120" r="70" fill="none" stroke="#888" stroke-width="16"/>')
    for i in range(5):
        d.add(f'<path d="M{222 + i * 6} {95 + i * 10} h18" stroke="#c62828"/>')
        d.add(f'<path d="M{360 + i * 0} {95 + i * 10} h18" stroke="#2a5fd0"/>')
    d.text(300, 124, "样品", "middle", 11)
    d.text(210, 80, "N1", "end", 11)
    d.text(392, 80, "N2", "start", 11)
    d.src(70, 70, 190)
    d.text(48, 134, "~", "middle", 12)
    d.wire((70, 70), (70, 50), (222, 50), (222, 95))
    d.wire((240, 135), (240, 210), (180, 210))
    d.R(180, 210, 110, 210, "R1", 1)
    d.wire((110, 210), (70, 210), (70, 190))
    d.dot(180, 210)
    d.text(180, 236, "→ X（U_x = i·R1 ∝ H）", "middle", 10)
    d.wire((378, 95), (378, 50), (440, 50))
    d.R(440, 50, 530, 50, "R2", -1)
    d.wire((530, 50), (560, 50), (560, 90))
    d.C(560, 90, 560, 160, "C", -1)
    d.wire((560, 160), (560, 210), (378, 210), (378, 135))
    d.dot(560, 90)
    d.text(572, 94, "→ Y（U_y ∝ B）", "start", 10)
    d.gnd(470, 210)
    d.text(320, 252, "H = N1·U_x / (R1·L)，B = R2·C·U_y / (N2·S)", "middle", 10)


@sch("j2_9", "J2", 620, 250)
def j2_9(d):
    d.add('<rect x="60" y="40" width="60" height="150" fill="#ddd"/><rect x="240" y="40" width="60" height="150" fill="#ddd"/>')
    d.text(90, 30, "N", "middle", 11)
    d.text(270, 30, "S", "middle", 11)
    d.text(180, 30, "永磁铁 B0", "middle", 10)
    d.add('<rect x="160" y="95" width="40" height="40" rx="6" fill="#e3f2fd"/>')
    d.add('<path d="M150 105 q30 -10 60 0 M150 115 q30 -10 60 0 M150 125 q30 -10 60 0" fill="none" stroke="#c62828"/>')
    d.text(180, 160, "样品 + 射频线圈", "middle", 10)
    d.add('<path d="M120 60 q60 -14 120 0 M120 172 q60 14 120 0" fill="none" stroke="#2a5fd0"/>')
    d.text(180, 210, "扫场线圈（50 Hz）→ X", "middle", 10)
    d.wire((210, 115), (340, 115))
    d.rect(340, 90, 110, 50, "边限振荡器")
    d.wire((450, 105), (500, 105))
    d.text(506, 109, "频率计 f", "start", 10)
    d.wire((450, 125), (500, 125))
    d.text(506, 129, "检波 → Y", "start", 10)
    d.text(310, 238, "共振：f = (γ/2π)·B；峰等间距时共振点正好在扫场零点，B = B0", "middle", 10)


@sch("j1_1", "J1", 660, 250)
def j1_1(d):
    # (a) a vernier reading 21.36 mm: main scale above, vernier below, line 18 coincides
    d.text(170, 18, "（a）游标卡尺：21 mm + 18 × 0.02 mm = 21.36 mm", "middle", 11)
    R, P, x0 = 21.36, 11, 20
    for k in range(18, 50):
        X = x0 + (k - 18) * P
        if X > 320:
            break
        d.wire((X, 40), (X, 40 + (16 if k % 10 == 0 else 11 if k % 5 == 0 else 7)))
        if k % 10 == 0:
            d.text(X, 36, str(k // 10), "middle", 10)
    for v in range(0, 51):
        X = x0 + (R + v * 0.98 - 18) * P
        if X > 320:
            break
        col = "#c62828" if v == 18 else "#1a3d7c"
        d.add(f'<line x1="{X:.1f}" y1="58" x2="{X:.1f}" y2="{70 if v % 5 else 76}" stroke="{col}" stroke-width="{2 if v == 18 else 1}"/>')
        if v % 5 == 0:
            d.add(f'<text x="{X:.1f}" y="90" text-anchor="middle" font-size="10" stroke="none" fill="#1a3d7c">{v // 5}</text>')
    d.text(x0 + (R - 18) * P, 104, "游标零线", "middle", 9)
    d.text(170, 124, "红线：第 18 格与主尺对齐", "middle", 10)
    # (b) a micrometer reading 5.783 mm: sleeve 5.5 visible, thimble 28.3 on the reference line
    d.text(500, 18, "（b）千分尺：5.5 mm + 28.3 × 0.01 mm = 5.783 mm", "middle", 11)
    ly, sx0, Pm = 80, 380, 18
    d.wire((sx0, ly), (sx0 + 6.3 * Pm, ly))
    for k in range(0, 13):
        X = sx0 + k * Pm / 2
        d.wire((X, ly), (X, ly + (-10 if k % 2 == 0 else 8)))
        if k % 2 == 0 and k % 4 == 0:
            d.text(X, ly - 14, str(k // 2), "middle", 10)
    edge = sx0 + 5.783 * Pm
    d.add(f'<rect x="{edge:.1f}" y="{ly - 45}" width="90" height="90" fill="#e3e6ea"/>')
    f = 28.3
    for k in range(24, 34):
        Y = ly + (f - k) * 9
        d.wire((edge, round(Y, 1)), (edge + (14 if k % 5 == 0 else 8), round(Y, 1)))
        if k % 5 == 0:
            d.text(edge + 24, round(Y + 4, 1), str(k), "middle", 10)
    d.text(edge + 45, ly + 60, "微分筒", "middle", 9)
    d.text(sx0 + 40, ly + 34, "套筒：下排半毫米线已露出", "middle", 9)
    d.text(330, 170, "千分尺测量值 = 读数 − 零点读数（零点在 0 线下方为负）", "middle", 11)
    d.text(330, 196, "显微镜：两条边读数相减；两次对准必须朝同一方向转鼓轮（消回程差）", "middle", 11)
    d.text(330, 222, "天平复称：m = √(m₁·m₂)；加减砝码前先止动横梁", "middle", 11)


@sch("j1_2", "J1", 660, 250)
def j1_2(d):
    # the air track seen from the side: levelling screw, glider with flag, gates A and B, pulley and hanging mass
    d.add('<rect x="40" y="90" width="520" height="12" fill="#cfd8dc"/>')
    d.add('<path d="M48 102 v24 h10 v-24" fill="#888"/>')
    d.text(54, 142, "底脚螺钉", "middle", 9)
    d.add('<path d="M110 90 l6 -16 h48 l6 16 z" fill="#1565c0"/><rect x="160" y="60" width="4" height="14" fill="#111"/>')
    d.text(140, 56, "滑块 + 挡光片 d", "middle", 9)
    for x, n in ((250, "A"), (450, "B")):
        d.add(f'<path d="M{x - 6} 46 h12 v40 h-4 v-30 h-4 v30 h-4 z" fill="#37474f"/>')
        d.text(x, 40, f"光电门 {n}", "middle", 9)
    d.wire((250, 118), (450, 118))
    d.text(350, 132, "s = 50.0 cm", "middle", 10)
    d.add('<circle cx="572" cy="86" r="10" fill="#90a4ae"/>')
    d.wire((166, 80), (572, 76))
    d.wire((582, 86), (582, 150))
    d.add('<rect x="575" y="150" width="14" height="16" fill="#c9a227"/>')
    d.text(600, 180, "mg", "start", 10)
    d.text(330, 204, "v = d/Δt，a = (v₂² − v₁²)/(2s)，a = mg/(M + m)", "middle", 11)
    d.text(330, 226, "碰撞：m₁v₁ = m₁v₁′ + m₂v₂′，e = (v₂′ − v₁′)/v₁；冲量 ∫F dt = Δp", "middle", 11)


@sch("j1_3", "J1", 660, 250)
def j1_3(d):
    # (a) the trifilar pendulum from the side; (b) the torsion pendulum
    d.text(170, 18, "（a）三线摆", "middle", 11)
    d.add('<rect x="120" y="34" width="100" height="6" fill="#90a4ae"/>')
    d.add('<rect x="80" y="132" width="180" height="8" fill="#cfd8dc" stroke="#455a64"/>')
    for x1, x2 in ((140, 96), (170, 170), (200, 244)):
        d.wire((x1, 40), (x2, 132))
    d.wire((280, 40), (280, 132))
    d.text(292, 90, "H", "start", 11)
    d.text(170, 156, "上盘悬点半径 r，下盘悬点半径 R", "middle", 9)
    d.text(170, 186, "I = m g R r T²/(4π²H)", "middle", 11)
    d.text(170, 208, "平行轴：I = I₀ + 2(I柱心 + m柱 d²)", "middle", 10)
    d.text(500, 18, "（b）扭摆", "middle", 11)
    path = ""
    import math
    for k in range(81):
        a = k / 80 * 5 * 2 * math.pi
        rr = 4 + k / 80 * 22
        path += ("L" if k else "M") + f"{500 + rr * math.cos(a):.1f} {120 + rr * math.sin(a):.1f}"
    d.add(f'<path d="{path}" fill="none" stroke="#607d8b"/>')
    d.add('<rect x="450" y="56" width="100" height="26" fill="#e0e0e0" stroke="#555"/>')
    d.wire((500, 82), (500, 96))
    d.text(500, 164, "涡卷弹簧 K", "middle", 9)
    d.text(500, 186, "T = 2π√(I/K)，K = 4π²I柱/(T₁² − T₀²)", "middle", 11)
    d.text(500, 208, "摆角小于 5°；计时器数 10 个周期", "middle", 10)


@sch("j1_4", "J1", 660, 250)
def j1_4(d):
    # the optical lever: wire, platform, lever with mirror, telescope and scale at distance D
    d.wire((80, 20), (80, 150))
    d.add('<rect x="60" y="14" width="40" height="8" fill="#607d8b"/>')
    d.add('<rect x="66" y="118" width="28" height="8" fill="#90a4ae"/>')
    d.add('<path d="M80 118 l60 -10 l0 -40 l5 0 l0 40" fill="none" stroke="#37474f" stroke-width="2"/>')
    d.text(150, 64, "镜", "start", 10)
    d.wire((80, 160), (80, 170))
    d.add('<rect x="70" y="170" width="20" height="24" fill="#c9a227"/>')
    d.text(80, 212, "F", "middle", 11)
    d.wire((100, 104), (140, 104))
    d.text(118, 98, "b", "middle", 11)
    d.add('<rect x="400" y="70" width="70" height="16" fill="#90a4ae"/>')
    d.text(435, 62, "望远镜", "middle", 10)
    d.add('<rect x="480" y="20" width="10" height="140" fill="#fdd835" stroke="#555"/>')
    d.text(500, 40, "标尺", "start", 10)
    d.wire((145, 78), (400, 78))
    d.wire((145, 78), (480, 50))
    d.wire((150, 178), (470, 178))
    d.text(310, 172, "D", "middle", 11)
    d.text(330, 222, "ΔL = bΔn/(2D)，E = 8FLD/(πd²bΔn)；逐差：Δn = Σ(n̄ᵢ₊₄ − n̄ᵢ)/4", "middle", 11)
    d.text(330, 244, "应变片：E = σ/ε，σ = mg/A", "middle", 10)


@sch("j1_5", "J1", 660, 250)
def j1_5(d):
    # the sonometer: fixed end, string with three loops, the wedge, pulley and weight; driver and pick-up coils
    import math
    d.add('<rect x="30" y="120" width="560" height="12" fill="#8d6e63"/>')
    d.add('<path d="M36 120 l4 -12 l4 12 z" fill="#555"/><path d="M445 120 l5 -12 l5 12 z" fill="#1565c0"/>')
    for sgn in (1, -1):
        path = ""
        for k in range(121):
            x = 40 + k / 120 * 410
            path += ("L" if k else "M") + f"{x:.1f} {100 + sgn * 18 * math.sin(3 * math.pi * k / 120):.1f}"
        d.add(f'<path d="{path}" fill="none" stroke="#37474f"/>')
    d.wire((450, 100), (600, 100))
    d.add('<circle cx="608" cy="100" r="8" fill="#90a4ae"/>')
    d.wire((616, 100), (616, 160))
    d.add('<rect x="608" y="160" width="16" height="20" fill="#c9a227"/>')
    d.text(630, 196, "T = Mg", "middle", 10)
    d.add('<rect x="70" y="124" width="14" height="8" fill="#6a1b9a"/>')
    d.text(77, 150, "驱动线圈", "middle", 9)
    d.wire((40, 160), (450, 160))
    d.text(245, 154, "L = nλ/2（图中 n = 3）", "middle", 10)
    d.text(450, 90, "劈尖", "middle", 9)
    d.text(330, 214, "v = fλ = √(T/μ)；v² 对 T 作直线，斜率 1/μ", "middle", 11)
    d.text(330, 238, "扫频：fₙ = nv/(2L)；张力不得超过 50 N", "middle", 10)


@sch("j1_9", "J1", 660, 250)
def j1_9(d):
    # the reversible pendulum upright: knife edges 1 and 2, the heavy bob, the movable mass, the centre of mass
    d.add('<rect x="96" y="20" width="8" height="200" fill="#78909c"/>')
    d.add('<path d="M88 46 l12 -10 l12 10 z" fill="#333"/><path d="M88 176 l12 10 l12 -10 z" fill="#333"/>')
    d.text(120, 44, "刀口 1", "start", 10)
    d.text(120, 186, "刀口 2", "start", 10)
    d.add('<rect x="80" y="200" width="40" height="16" fill="#5d4037"/>')
    d.text(130, 212, "重摆锤", "start", 9)
    d.add('<rect x="86" y="78" width="28" height="12" fill="#c9a227"/>')
    d.text(120, 88, "活动摆锤", "start", 9)
    d.add('<circle cx="100" cy="150" r="4" fill="#c62828"/>')
    d.text(86, 154, "C", "end", 10)
    d.wire((40, 40), (40, 180))
    d.text(34, 114, "L", "end", 11)
    d.wire((60, 40), (60, 150))
    d.text(56, 100, "h₁", "end", 10)
    d.text(420, 60, "T = 2π√(I/(Mgh))", "middle", 12)
    d.text(420, 92, "T₁ = T₂ 时：g = 4π²L/T²", "middle", 12)
    d.text(420, 130, "贝塞尔公式：", "middle", 11)
    d.text(420, 154, "8π²/g = (T₁² + T₂²)/L + (T₁² − T₂²)/(2h₁ − L)", "middle", 11)
    d.text(420, 196, "摆角约 2°；计时器数 50 个周期", "middle", 10)


@sch("j1_6", "J1", 660, 250)
def j1_6(d):
    # the falling-ball viscometer: cylinder, liquid, gates A and B, the ball and the forces on it
    d.add('<rect x="80" y="20" width="60" height="210" fill="none" stroke="#607d8b" stroke-width="2"/>')
    d.add('<rect x="81" y="34" width="58" height="195" fill="#d9b65a" opacity="0.7"/>')
    for y, n in ((70, "A"), (190, "B")):
        d.wire((60, y), (160, y))
        d.text(168, y + 4, n, "start", 10)
    d.wire((200, 70), (200, 190))
    d.text(206, 134, "l", "start", 11)
    d.wire((70, 34), (70, 70))
    d.text(64, 56, "离液面", "end", 8)
    d.add('<circle cx="110" cy="120" r="5" fill="#333"/>')
    d.wire((110, 125), (110, 150))
    d.text(116, 152, "mg", "start", 9)
    d.wire((110, 115), (110, 96))
    d.text(116, 100, "浮力 + 3πηdv", "start", 9)
    d.wire((80, 232), (140, 232))
    d.text(110, 246, "D", "middle", 10)
    d.text(430, 80, "匀速时：mg = ρgV + 3πηdv", "middle", 11)
    d.text(430, 112, "η = (ρs − ρ)g d² t / [18 l (1 + 2.4d/D)]", "middle", 11)
    d.text(430, 150, "A 离液面要足够远；从量筒中心放球", "middle", 10)
    d.text(430, 176, "η(T) 随温度升高很快下降", "middle", 10)


@sch("j1_7", "J1", 660, 250)
def j1_7(d):
    # left: the calorimeter with the sample; right: the T–t graph and the extrapolation to the drop time
    d.add('<rect x="40" y="60" width="120" height="120" fill="#eceff1" stroke="#455a64" stroke-width="2"/>')
    d.add('<rect x="54" y="74" width="92" height="96" fill="#bbdefb" stroke="#78909c"/>')
    d.add('<rect x="86" y="140" width="28" height="22" fill="#c77b30"/>')
    d.wire((130, 30), (130, 150))
    d.text(136, 40, "温度计", "start", 9)
    d.text(100, 200, "量热器：水 + 铝内筒 + 样品", "middle", 9)
    d.wire((300, 210), (620, 210))
    d.wire((300, 210), (300, 30))
    d.text(620, 226, "t", "end", 10)
    d.text(292, 36, "T", "end", 10)
    d.add('<path d="M310 180 L380 176 L386 80 Q400 60 430 64 L610 90" fill="none" stroke="#c62828" stroke-width="1.5"/>')
    d.add('<path d="M380 176 L384 176" stroke="#1565c0"/><path d="M430 64 L384 57.4" fill="none" stroke="#1565c0" stroke-dasharray="4 3"/>')
    d.wire((384, 60), (384, 210))
    d.text(384, 244, "投入时刻", "middle", 9)
    d.text(372, 56, "T末", "end", 10)
    d.text(372, 180, "T初", "end", 10)
    d.text(330, 20, "m样c(T样 − T末) = (m水c水 + m筒c铝)(T末 − T初)", "start", 10)


@sch("j1_8", "J1", 660, 250)
def j1_8(d):
    # the stack: heater plate A, sample B, lower plate P on three supports, thermocouples to the DVM
    d.add('<rect x="60" y="40" width="200" height="24" fill="#ef9a9a" stroke="#333"/>')
    d.add('<rect x="60" y="64" width="200" height="16" fill="#8d6e63" stroke="#333"/>')
    d.add('<rect x="60" y="80" width="200" height="14" fill="#d4a94a" stroke="#333"/>')
    for x in (90, 160, 230):
        d.wire((x, 94), (x, 124))
    d.text(270, 56, "加热盘 A（T₁）", "start", 10)
    d.text(270, 76, "样品 B（λ，h_B）", "start", 10)
    d.text(270, 92, "散热盘 P（m，c，T₂）", "start", 10)
    d.wire((60, 52), (30, 52))
    d.wire((60, 87), (30, 87))
    d.text(26, 56, "E₁", "end", 10)
    d.text(26, 91, "E₂", "end", 10)
    d.text(330, 160, "稳态：λ(T₁ − T₂)πR_B²/h_B = 散热盘散热速率", "middle", 11)
    d.text(330, 186, "λ = m c (dT/dt) (R_P + 2h_P)/(2R_P + 2h_P) · h_B/[(T₁ − T₂)πR_B²]", "middle", 11)
    d.text(330, 212, "dT/dt：取下样品后散热盘单独冷却，在 T₂ 处的斜率", "middle", 10)


def main():
    for name, (lab, w, h, f) in DRAW.items():
        d = S(w, h)
        f(d)
        out = ROOT / "labs/vlab" / lab / "sch" / f"{name}.svg"
        out.write_text(d.svg(), encoding="utf-8")
        print(out.relative_to(ROOT))


if __name__ == "__main__":
    main()
