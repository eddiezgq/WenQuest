#!/usr/bin/env python3
"""讲课录像的剪辑（第 205 轮）：掐头去尾、压停顿、去重说、响度归一。

规矩（《实施细则 · 第 205 轮》第五节）：
  - 切掉开头结尾的空白；
  - 超过 2 秒的停顿压到 0.6 秒（Eddie 翻页、喝水、想词都在这里）；
  - 重复说的句子剪掉——Eddie 说错时的办法是“停两秒，把那句重说一遍”，所以重复总是紧挨着的；
  - 响度归一到 −16 LUFS（与《公共设置》一致）；
  - 片头片尾用课件自己的封面页和小结页，不另做；
  - **字幕不烧进画面**，另挂轨道；要烧录版加 --burn。

用法：
  python3 tools/video/cut.py <录像.mp4> --out <目录> [--subs <subtitle.py 的输出目录>] [--burn]
不给 --subs 就只做停顿和响度（没有听写就认不出重说的句子）。
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import subprocess
import sys
from pathlib import Path

PAUSE_KEEP = 0.6          # 长停顿压到多少秒
PAUSE_MAX = 2.0           # 超过多少秒算长停顿
EDGE_DB = "-34dB"         # 静音判定
MIN_PIECE = 0.25          # 太碎的片段不要


def run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def duration(v: Path) -> float:
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(v)])
    return float(r.stdout.strip() or 0)


def silences(v: Path) -> list[tuple[float, float]]:
    r = run(["ffmpeg", "-v", "info", "-i", str(v), "-af", f"silencedetect=noise={EDGE_DB}:d=0.5",
             "-f", "null", "-"])
    out, start = [], None
    for m in re.finditer(r"silence_(start|end): ([0-9.]+)", r.stderr):
        if m.group(1) == "start":
            start = float(m.group(2))
        elif start is not None:
            out.append((start, float(m.group(2))))
            start = None
    return out


def repeats(subs_dir: Path) -> list[tuple[float, float]]:
    """紧挨着说了两遍的句子：留后一遍，前一遍的时间段剪掉。"""
    f = subs_dir / "听写.json"
    if not f.exists():
        print(f"没有 {f}，跳过“去重说”这一步")
        return []
    words = json.loads(f.read_text(encoding="utf-8"))
    # 按 1 秒以上的间隔切成“说话片段”
    runs, cur = [], None
    for w in words:
        txt = re.sub(r"[^\w\u4e00-\u9fff]", "", w["w"])
        if not txt:
            continue
        if cur and w["t0"] - cur["t1"] <= 1.0:
            cur["t1"] = w["t1"]
            cur["s"] += txt
        else:
            cur = {"t0": w["t0"], "t1": w["t1"], "s": txt}
            runs.append(cur)
    drop = []
    for a, b in zip(runs, runs[1:]):
        if len(a["s"]) < 6 or len(b["s"]) < 6:
            continue
        if difflib.SequenceMatcher(None, a["s"], b["s"], autojunk=False).ratio() >= 0.78:
            drop.append((a["t0"], b["t0"]))        # 前一遍连同它后面的停顿一起去掉
            print(f"  重说：{a['t0']:.1f}—{b['t0']:.1f}s 「{a['s'][:24]}」")
    return drop


def keep_ranges(total: float, sil: list[tuple[float, float]], drop: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """把要去掉的段算出来（长停顿只去掉超出 PAUSE_KEEP 的部分），剩下的就是要留的。"""
    cut = list(drop)
    for k, (s, e) in enumerate(sil):
        if k == 0 and s <= 0.3:                     # 开头空白：整段切掉
            cut.append((0.0, e - 0.15))
        elif e >= total - 0.3:                      # 结尾空白
            cut.append((s + 0.3, total))
        elif e - s > PAUSE_MAX:
            mid = (s + e) / 2
            cut.append((mid - (e - s - PAUSE_KEEP) / 2, mid + (e - s - PAUSE_KEEP) / 2))
    cut = [(max(0.0, a), min(total, b)) for a, b in sorted(cut) if b - a > 0.05]
    merged: list[list[float]] = []
    for a, b in cut:
        if merged and a <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    keep, pos = [], 0.0
    for a, b in merged:
        if a - pos > MIN_PIECE:
            keep.append((pos, a))
        pos = b
    if total - pos > MIN_PIECE:
        keep.append((pos, total))
    return keep


def shift_srt(src: Path, dst: Path, keep: list[tuple[float, float]]) -> None:
    """剪过之后字幕的时间要跟着往前挪；落在剪掉的段里的字幕整条丢掉。"""
    def newt(t: float):
        off = 0.0
        for a, b in keep:
            if t < a:
                return None
            if t <= b:
                return off + (t - a)
            off += b - a
        return None

    def fmt(x):
        h, r = divmod(x, 3600)
        m, s = divmod(r, 60)
        return f"{int(h):02d}:{int(m):02d}:{s:06.3f}".replace(".", ",")

    def parse(x):
        h, m, s = x.replace(",", ".").split(":")
        return int(h) * 3600 + int(m) * 60 + float(s)

    out, n = [], 0
    for blk in src.read_text(encoding="utf-8").split("\n\n"):
        L = [x for x in blk.splitlines() if x.strip()]
        if len(L) < 3:
            continue
        m = re.match(r"([\d:,.]+)\s*-->\s*([\d:,.]+)", L[1])
        if not m:
            continue
        t0, t1 = newt(parse(m.group(1))), newt(parse(m.group(2)))
        if t0 is None or t1 is None or t1 <= t0:
            continue
        n += 1
        out.append(f"{n}\n{fmt(t0)} --> {fmt(t1)}\n" + "\n".join(L[2:]) + "\n")
    dst.write_text("\n".join(out), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--out", required=True)
    ap.add_argument("--subs", default="", help="subtitle.py 的输出目录（听写.json、zh.srt、en.srt）")
    ap.add_argument("--burn", action="store_true", help="另出一份把中文字幕烧进画面的备用版")
    a = ap.parse_args()

    v, out = Path(a.video), Path(a.out)
    if not v.exists():
        sys.exit(f"没有这个文件：{v}")
    out.mkdir(parents=True, exist_ok=True)
    total = duration(v)
    print(f"原片 {total / 60:.1f} 分钟")

    sil = silences(v)
    drop = repeats(Path(a.subs)) if a.subs else []
    keep = keep_ranges(total, sil, drop)
    kept = sum(b - a_ for a_, b in keep)
    print(f"静音段 {len(sil)}，重说 {len(drop)} 处，剪后 {kept / 60:.1f} 分钟（去掉 {(total - kept) / 60:.1f} 分钟），{len(keep)} 段")

    sel = "+".join(f"between(t,{a_:.3f},{b:.3f})" for a_, b in keep)
    fc = (f"[0:v]select='{sel}',setpts=N/FRAME_RATE/TB[v];"
          f"[0:a]aselect='{sel}',asetpts=N/SR/TB,loudnorm=I=-16:TP=-1.5:LRA=11[a]")
    cut = out / "成片.mp4"
    cmd = ["ffmpeg", "-v", "error", "-stats", "-y", "-i", str(v), "-filter_complex", fc,
           "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
           "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(cut)]
    r = subprocess.run(cmd)
    if r.returncode:
        sys.exit("ffmpeg 剪辑失败")

    tracks = []
    for name in ("zh", "en"):
        src = Path(a.subs) / f"{name}.srt" if a.subs else None
        if src and src.exists():
            shift_srt(src, out / f"{name}.srt", keep)
            tracks.append(out / f"{name}.srt")
    if tracks:                              # 字幕挂成轨道，不烧进画面
        mkv = out / "成片（带字幕轨）.mkv"
        cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(cut)]
        for t in tracks:
            cmd += ["-i", str(t)]
        cmd += ["-map", "0:v", "-map", "0:a"]
        for i in range(len(tracks)):
            cmd += ["-map", str(i + 1)]
        cmd += ["-c", "copy", "-c:s", "srt"]
        for i, t in enumerate(tracks):
            cmd += [f"-metadata:s:s:{i}", f"language={'chi' if t.stem == 'zh' else 'eng'}"]
        cmd.append(str(mkv))
        subprocess.run(cmd, check=True)
        print(f"字幕轨：{mkv.name}（{', '.join(t.name for t in tracks)}）")
        if a.burn and (out / "zh.srt").exists():
            burn = out / "成片（烧录中文字幕）.mp4"
            style = "FontName=Noto Sans CJK SC,FontSize=22,Outline=2,Shadow=0,MarginV=42"
            subprocess.run(["ffmpeg", "-v", "error", "-stats", "-y", "-i", str(cut),
                            "-vf", f"subtitles={out / 'zh.srt'}:force_style='{style}'",
                            "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p",
                            "-c:a", "copy", str(burn)], check=True)
            print(f"烧录备用版：{burn.name}")
    print(f"成片 → {cut}")


if __name__ == "__main__":
    main()
