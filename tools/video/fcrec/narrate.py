"""给录屏配音（第三版）：每条字幕用本机 Kokoro（sherpa-onnx，离线）读出来，放在字幕出来的那一刻；读不完就稍微快一点（最多 1.25 倍）。
    python3 narrate.py 录像.mp4 zh|en      要同名的 .vtt；模型目录 WQ_TTS（缺省 /home/claude/ttsm/kokoro-int8-multi-lang-v1_0）"""
import os, re, subprocess, sys, wave
from pathlib import Path
import numpy as np
import sherpa_onnx as so

mp4, lang = Path(sys.argv[1]), sys.argv[2]
M = os.environ.get("WQ_TTS", "/home/claude/ttsm/kokoro-int8-multi-lang-v1_0") + "/"
SID = {"zh": 52, "en": 16}[lang]
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=so.OfflineTtsKokoroModelConfig(
    model=M + "model.int8.onnx", voices=M + "voices.bin", tokens=M + "tokens.txt", data_dir=M + "espeak-ng-data", dict_dir=M + "dict",
    lexicon=M + ("lexicon-zh.txt," + M + "lexicon-us-en.txt" if lang == "zh" else "lexicon-us-en.txt")), num_threads=2),
    rule_fsts=",".join(M + x for x in ("date-zh.fst", "number-zh.fst", "phone-zh.fst")) if lang == "zh" else ""))
SAY = [("〔", ""), ("〕", ""), (" → ", "，"), ("Ø", "直径"), ("Φ", "直径"), ("⌀", "直径"), ("×", "乘"), ("±", "正负"), ("—", "到"), ("N·m", "牛米"), ("MPa", "兆帕"),
       ("mm", "毫米"), ("r/min", "转每分"), ("kg", "千克"), ("min", "分钟"), ("Ra ", "粗糙度 "), ("“", ""), ("”", "")] if lang == "zh" else \
      [("Ø", "diameter "), ("Φ", "diameter "), ("⌀", "diameter "), (" × ", " by "), ("×", " by "), ("±", "plus or minus "), ("N·m", "newton metres"), ("MPa", "megapascals"),
       ("mm", "millimetres"), ("r/min", "r p m"), ("kg", "kilograms"), ("→", ","), ("–", " ")]


def sec(t):
    h, m, s = t.split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


cues = [(sec(a), sec(b), x.strip()) for a, b, x in re.findall(r"([\d:.]+) --> ([\d:.]+)\n(.+?)(?:\n\n|\n?$)", mp4.with_suffix(".vtt").read_text(encoding="utf-8"), re.S)]
dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp4)], capture_output=True, text=True).stdout)
sr = tts.sample_rate
end = 0.0
out = np.zeros(int((dur + 0.5) * sr), dtype=np.float32)
for i, (a, _b, x) in enumerate(cues):
    for p, q in SAY:
        x = x.replace(p, q)
    if lang == "en":
        x = re.sub(r"(\d) min\b", r"\1 minutes", x)
    a = max(a, end + 0.12)                    # 上一条还没读完：等它读完再读，不叠在一起
    room = max(1.0, (cues[i + 1][0] if i + 1 < len(cues) else dur) - a - 0.15)
    au = tts.generate(x, sid=SID, speed=1.0)
    n = len(au.samples) / sr
    if n > room:
        k = min(1.25, n / room)
        au = tts.generate(x, sid=SID, speed=k)
        if len(au.samples) / sr > room + 0.1:
            print("LONG", round(a, 1), round(len(au.samples) / sr, 1), ">", round(room, 1), x)
    end = a + len(au.samples) / sr
    s = np.array(au.samples, dtype=np.float32)
    j = int(a * sr)
    s = s[:max(0, len(out) - j)]
    out[j:j + len(s)] += s
out = np.clip(out * 0.9 / max(0.2, float(np.abs(out).max())), -1, 1)
w = mp4.with_suffix(".wav")
with wave.open(str(w), "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr); f.writeframes((out * 32767).astype(np.int16).tobytes())
t = mp4.with_suffix(".n.mp4")
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(mp4), "-i", str(w), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "96k",
                "-shortest", "-movflags", "+faststart", str(t)], check=True)
os.replace(t, mp4); w.unlink()
print("narrated", len(cues), "cues", round(dur, 1), "s")
