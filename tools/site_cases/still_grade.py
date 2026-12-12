"""第 190 轮：产品图后期（只调明暗，不改内容）：上方渐暗把地平线融进黑背景，四角压暗，轻微颗粒；出 JPEG。
    python3 tools/site_cases/still_grade.py 输入.png 输出.jpg [--top 0.42] [--vignette 0.35]"""
from __future__ import annotations

import argparse

import numpy as np
from PIL import Image


def grade(src: str, dst: str, top: float = 0.42, vignette: float = 0.35, grain: float = 2.0, width: int = 1920):
    im = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
    h, w, _ = im.shape
    y = np.linspace(0, 1, h)[:, None]
    fade = np.clip(y / top, 0, 1) ** 1.8                      # 画面上部 top 以上渐暗到黑
    xx, yy = np.meshgrid(np.linspace(-1, 1, w), np.linspace(-1, 1, h))
    vig = 1 - vignette * np.clip((xx ** 2 * 0.8 + yy ** 2) / 1.6, 0, 1) ** 1.3
    out = im * (fade * vig)[..., None]
    rng = np.random.default_rng(190)
    out += rng.normal(0, grain, out.shape[:2])[..., None]
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    if w > width:
        img = img.resize((width, round(h * width / w)), Image.LANCZOS)
    img.save(dst, quality=86, optimize=False, progressive=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--top", type=float, default=0.42)
    ap.add_argument("--vignette", type=float, default=0.35)
    a = ap.parse_args()
    grade(a.src, a.dst, a.top, a.vignette)
