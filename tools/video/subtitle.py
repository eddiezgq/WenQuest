#!/usr/bin/env python3
"""讲课视频的中英文字幕（第 205 轮）。

不是“猜 Eddie 说了什么”：课件每页的讲稿（slides/chNN.yaml 的 notes）本来就是中英文一对，
所以这里做的是**把已知的文本对到时间轴上**——中文几乎不会有错字，英文直接用讲稿的英文，不经机器翻译。

四步：
  1. 听写：faster-whisper（CPU，small）出带时间戳的初稿；
  2. 对齐：讲稿中文与初稿逐字比对（difflib 匹配块），给每句讲稿配上起止时间；
  3. 按实际说的改：某句与讲稿差得远（相似度低于 --thresh）时以实录为准，并写进报告让 Eddie 核英文；
  4. 出两条轨：zh.srt、en.srt（英文时间轴跟中文走，同一句）。

用法：
  python3 tools/video/subtitle.py <录像.mp4> --slides textbook/ai/course/slides/ch01.yaml --out <目录>
  可选：--model small|medium  --thresh 0.55  --asr <已有的听写.json>（跳过第 1 步，便于反复调）
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import yaml

CJK = re.compile(r"[\u4e00-\u9fff]")
# 中文断句：句号问号叹号分号，以及换行；破折号、逗号不断（一句字幕太碎反而难读）
ZH_END = "。！？；!?;\n"
EN_END = re.compile(r"(?<=[.!?])\s+")
MAXLEN = 42          # 一条中文字幕最多多少字，超了在逗号处再切
PLACE = re.compile(r"\{\{[^}]*\}\}")


# ---------------------------------------------------------------- 讲稿

def split_zh(text: str) -> list[str]:
    """中文讲稿拆成字幕句：先按句末标点，过长的再在逗号处切。"""
    out, buf = [], ""
    for ch in text:
        buf += ch
        if ch in ZH_END:
            s = buf.strip()
            if s:
                out.append(s)
            buf = ""
    if buf.strip():
        out.append(buf.strip())
    fine = []
    for s in out:
        while len(s) > MAXLEN:
            cut = max(s.rfind("，", 0, MAXLEN), s.rfind("、", 0, MAXLEN), s.rfind("——", 0, MAXLEN))
            if cut < MAXLEN // 3:
                cut = MAXLEN - 1
            fine.append(s[:cut + 1].strip())
            s = s[cut + 1:].strip()
        if s:
            fine.append(s)
    return fine


def split_en(text: str) -> list[str]:
    return [s.strip() for s in EN_END.split(text.strip()) if s.strip()]


def pair(zh: list[str], en: list[str]) -> list[tuple[str, str]]:
    """一页里中英句数常常不等：等长就一一对应，不等就按字数比例把英文摊到中文句上。"""
    if len(zh) == len(en):
        return list(zip(zh, en))
    if not en:
        return [(z, "") for z in zh]
    total = sum(len(z) for z in zh) or 1
    out, k, acc = [], 0, 0.0
    for i, z in enumerate(zh):
        acc += len(z) / total
        upto = len(en) if i == len(zh) - 1 else max(k + 1, round(acc * len(en)))
        out.append((z, " ".join(en[k:upto])))
        k = min(upto, len(en))
    return out


def script_lines(slides: Path) -> list[tuple[int, str, str]]:
    """读课件的 notes，返回 [(页号, 中文句, 英文句)]。{{算例}} 占位先去掉，不参与对齐。"""
    spec = yaml.safe_load(slides.read_text(encoding="utf-8"))
    rows = []
    for k, s in enumerate(spec["slides"], 1):
        n = s.get("notes") or ["", ""]
        zh, en = PLACE.sub("", n[0] or ""), PLACE.sub("", (n[1] if len(n) > 1 else "") or "")
        if not zh.strip():
            continue
        for z, e in pair(split_zh(zh), split_en(en)):
            rows.append((k, z, e))
    return rows


# ---------------------------------------------------------------- 听写

def transcribe(video: Path, model: str) -> list[dict]:
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        sys.exit("缺 faster-whisper：pip install --break-system-packages faster-whisper")
    with tempfile.TemporaryDirectory() as d:
        wav = Path(d) / "a.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-vn",
                        "-ac", "1", "-ar", "16000", str(wav)], check=True)
        m = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=2)
        segs, _ = m.transcribe(str(wav), language="zh", word_timestamps=True,
                               vad_filter=True, vad_parameters={"min_silence_duration_ms": 500})
        out = []
        for s in segs:
            for w in (s.words or []):
                out.append({"t0": w.start, "t1": w.end, "w": w.word.strip()})
            if not s.words:
                out.append({"t0": s.start, "t1": s.end, "w": s.text.strip()})
        return out


def char_stream(words: list[dict]) -> tuple[str, list[tuple[float, float]]]:
    """把听写结果摊成“逐字 + 每字的起止时间”，只留汉字和数字字母（标点听写本来就不准）。"""
    chars, times = [], []
    for w in words:
        txt = re.sub(r"[^\w\u4e00-\u9fff]", "", w["w"])
        if not txt:
            continue
        step = (w["t1"] - w["t0"]) / len(txt)
        for i, c in enumerate(txt):
            chars.append(c)
            times.append((w["t0"] + i * step, w["t0"] + (i + 1) * step))
    return "".join(chars), times


# ---------------------------------------------------------------- 对齐

def align(rows: list[tuple[int, str, str]], asr: str, times: list[tuple[float, float]], thresh: float):
    """讲稿全文与听写全文做一次匹配，再把每句讲稿的字区间换算成时间区间。"""
    plain = ["".join(re.findall(r"[\w\u4e00-\u9fff]", z)) for _, z, _ in rows]
    joined = "".join(plain)
    sm = difflib.SequenceMatcher(None, joined, asr, autojunk=False)
    m2a = {}                                   # 讲稿第 i 字 → 听写第 j 字
    for a, b, n in sm.get_matching_blocks():
        for k in range(n):
            m2a[a + k] = b + k
    subs, pos, miss = [], 0, []
    for idx, ((page, zh, en), p) in enumerate(zip(rows, plain)):
        rng = [m2a[i] for i in range(pos, pos + len(p)) if i in m2a]
        pos += len(p)
        if not rng:
            miss.append((idx, page, zh, "没对上（这句可能没讲，或者讲法完全不同）"))
            subs.append(None)
            continue
        j0, j1 = min(rng), max(rng)
        heard = asr[j0:j1 + 1]
        ratio = difflib.SequenceMatcher(None, p, heard, autojunk=False).ratio()
        text = zh
        if len(rng) < 0.35 * len(p) or ratio < 0.3:
            # 只零星对上几个字：这句多半没讲，或者讲法完全不同。此时听写的那一段不可信
            # （常常是隔壁句子的字），不能拿它当字幕，字幕仍用讲稿，交给 Eddie 核。
            miss.append((idx, page, zh, f"几乎没对上（相似度 {ratio:.2f}），字幕仍用讲稿，请核对这句讲没讲"))
        elif ratio < thresh:                   # 对上了但说法不同：以实录为准
            text = heard
            miss.append((idx, page, zh, f"实录与讲稿差得多（相似度 {ratio:.2f}），字幕用了实录：{heard[:60]}"))
        subs.append({"page": page, "t0": times[j0][0], "t1": times[j1][1],
                     "zh": text, "en": en, "ratio": round(ratio, 3), "heard": heard})
    return [s for s in subs if s], miss


def tidy(subs: list[dict]) -> list[dict]:
    """时间轴收尾：不许重叠、不许倒退，每条至少 0.8 秒。"""
    subs.sort(key=lambda s: s["t0"])
    for i, s in enumerate(subs):
        if i and s["t0"] < subs[i - 1]["t1"]:
            s["t0"] = subs[i - 1]["t1"] + 0.01
        s["t1"] = max(s["t1"], s["t0"] + 0.8)
        if i and subs[i - 1]["t1"] > s["t0"]:
            subs[i - 1]["t1"] = s["t0"] - 0.01
    return subs


# ---------------------------------------------------------------- 输出

def ts(x: float) -> str:
    x = max(0.0, x)
    h, r = divmod(x, 3600)
    m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}".replace(".", ",")


def srt(subs: list[dict], key: str) -> str:
    out, n = [], 0
    for s in subs:
        if not (s.get(key) or "").strip():
            continue
        n += 1
        out.append(f"{n}\n{ts(s['t0'])} --> {ts(s['t1'])}\n{s[key].strip()}\n")
    return "\n".join(out)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--slides", required=True, help="课件的 slides/chNN.yaml（讲稿在 notes 里）")
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="small")
    ap.add_argument("--thresh", type=float, default=0.55)
    ap.add_argument("--asr", default="", help="已有的听写 json（跳过听写，调参用）")
    a = ap.parse_args()

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    rows = script_lines(Path(a.slides))
    print(f"讲稿 {len(rows)} 句（{Path(a.slides).name}）")

    cache = Path(a.asr) if a.asr else out / "听写.json"
    if cache.exists():
        words = json.loads(cache.read_text(encoding="utf-8"))
        print(f"用已有听写 {cache}（{len(words)} 个词）")
    else:
        print("听写中（CPU，两核，半小时的片子要跑十几分钟）……")
        words = transcribe(Path(a.video), a.model)
        cache.write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
    asr, times = char_stream(words)
    print(f"听写 {len(asr)} 字")

    subs, miss = align(rows, asr, times, a.thresh)
    subs = tidy(subs)
    (out / "zh.srt").write_text(srt(subs, "zh"), encoding="utf-8")
    (out / "en.srt").write_text(srt(subs, "en"), encoding="utf-8")

    lines = [f"# 字幕报告 · {Path(a.video).name}", "",
             f"- 讲稿 {len(rows)} 句，对上 {len(subs)} 句，没对上或改过 {len(miss)} 句",
             f"- 片长（按最后一句）：{subs[-1]['t1'] / 60:.1f} 分钟" if subs else "- 一句都没对上",
             f"- 相似度阈值 {a.thresh}", ""]
    if miss:
        lines += ["## 要 Eddie 核一眼的句子（英文字幕还是讲稿原文，没跟着改）", ""]
        lines += [f"{i + 1}. 第 {p} 页：{why}\n   - 讲稿：{z}" for i, p, z, why in miss]
    else:
        lines += ["讲的和讲稿一致，没有需要核的句子。"]
    (out / "字幕报告.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"zh.srt / en.srt / 字幕报告.md → {out}；要核的句子 {len(miss)} 句")


if __name__ == "__main__":
    main()
