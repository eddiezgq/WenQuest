"""Read aloud on this computer with Kokoro (CPU). If the voice model is not installed the page uses the
browser's own voices instead."""
from __future__ import annotations

import io
import re
import threading
from pathlib import Path

MODEL_FILES = {
    "kokoro-v1.0.onnx": ("https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
                         "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5"),
    "voices-v1.0.bin": ("https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
                        "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"),
}
VOICE = {"zh": ("zf_xiaoxiao", "cmn"), "en": ("af_heart", "en-us")}
MAX_CHARS = 600


class Speaker:
    def __init__(self, folder: Path):
        self.folder = folder
        self._k = None
        self._lock = threading.Lock()

    @property
    def available(self) -> bool:
        return all((self.folder / n).exists() for n in MODEL_FILES)

    def _kokoro(self):
        if self._k is None:
            from kokoro_onnx import Kokoro
            self._k = Kokoro(str(self.folder / "kokoro-v1.0.onnx"), str(self.folder / "voices-v1.0.bin"))
        return self._k

    def wav(self, text: str, lang: str | None = None, speed: float = 1.0) -> bytes:
        import numpy as np
        import soundfile as sf
        text = re.sub(r"\s+", " ", text).strip()[:MAX_CHARS]
        if not text:
            raise ValueError("nothing to read")
        lang = lang or ("zh" if len(re.findall(r"[\u4e00-\u9fff]", text)) > len(text) * 0.15 else "en")
        voice, code = VOICE.get(lang, VOICE["en"])
        with self._lock:                      # one synthesis at a time keeps the CPU free for reading
            samples, sr = self._kokoro().create(text, voice=voice, speed=max(0.6, min(speed, 1.6)), lang=code)
        buf = io.BytesIO()
        sf.write(buf, np.asarray(samples), sr, format="WAV", subtype="PCM_16")
        return buf.getvalue()
