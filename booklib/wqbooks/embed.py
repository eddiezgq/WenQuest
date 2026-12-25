"""Meaning-based search vectors. Real model: multilingual MiniLM (384-d, ONNX, CPU). Tests use HashEmbedder."""
from __future__ import annotations

import hashlib
import re
from pathlib import Path

import numpy as np

MODEL_FILES = {
    "model.onnx": ("https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/resolve/main/"
                   "onnx/model_quint8_avx2.onnx",
                   "98a01d88b7de996cdea58c32ca71208c09968d143798814b2ea09d3439dc334f"),
    "tokenizer.json": ("https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/resolve/main/"
                       "tokenizer.json",
                       "2c3387be76557bd40970cec13153b3bbf80407865484b209e655e5e4729076b8"),
}
DIM = 384


class OnnxEmbedder:
    name = "minilm-multilingual"

    def __init__(self, folder: Path, threads: int = 0):
        import onnxruntime as ort
        from tokenizers import Tokenizer
        self.tok = Tokenizer.from_file(str(folder / "tokenizer.json"))
        if hasattr(self.tok, "enable_truncation"):  # tokenizers < 1.0; 1.x reads both from tokenizer.json
            self.tok.enable_truncation(128)
            self.tok.enable_padding(pad_id=1, pad_token="<pad>")
        so = ort.SessionOptions()
        if threads:
            so.intra_op_num_threads = threads
        self.sess = ort.InferenceSession(str(folder / "model.onnx"), so, providers=["CPUExecutionProvider"])
        self.inputs = {i.name for i in self.sess.get_inputs()}

    def encode(self, texts: list[str]) -> np.ndarray:
        enc = self.tok.encode_batch([t or " " for t in texts])
        ids = np.array([e.ids for e in enc], dtype=np.int64)
        mask = np.array([e.attention_mask for e in enc], dtype=np.int64)
        feed = {"input_ids": ids, "attention_mask": mask}
        if "token_type_ids" in self.inputs:
            feed["token_type_ids"] = np.zeros_like(ids)
        out = self.sess.run(None, feed)[0]
        m = mask[..., None].astype(np.float32)
        v = (out * m).sum(1) / np.maximum(m.sum(1), 1e-9)
        return (v / np.linalg.norm(v, axis=1, keepdims=True).clip(1e-9)).astype(np.float32)


class HashEmbedder:
    """Deterministic character-trigram hashing. Only for tests and as a no-model fallback; not cross-lingual."""
    name = "hash"

    def encode(self, texts: list[str]) -> np.ndarray:
        out = np.zeros((len(texts), DIM), dtype=np.float32)
        for i, t in enumerate(texts):
            t = re.sub(r"\s+", " ", (t or "").lower())
            for j in range(max(len(t) - 2, 1)):
                h = int.from_bytes(hashlib.blake2b(t[j:j + 3].encode(), digest_size=4).digest(), "little")
                out[i, h % DIM] += 1.0
        n = np.linalg.norm(out, axis=1, keepdims=True)
        return out / np.where(n == 0, 1, n)


def load(models_dir: Path):
    folder = models_dir / "minilm"
    if (folder / "model.onnx").exists() and (folder / "tokenizer.json").exists():
        return OnnxEmbedder(folder)
    return HashEmbedder()


def work_text(w: dict) -> str:
    return " ".join([w["title"], w["title"], " ".join(w.get("subjects") or []), (w.get("abstract") or "")[:600]])


def to_blob(v: np.ndarray) -> bytes:
    """int8 with one float scale: 388 bytes per work, so a few million works fit in memory."""
    s = float(np.abs(v).max()) or 1.0
    return np.float32(s / 127).tobytes() + np.round(v / s * 127).astype(np.int8).tobytes()


def from_blob(b: bytes) -> np.ndarray:
    scale = np.frombuffer(b[:4], dtype=np.float32)[0]
    return np.frombuffer(b[4:], dtype=np.int8).astype(np.float32) * scale


EMBED_KINDS = ("book", "textbook", "mine", "classic")  # papers get vectors later, in the background


def build(con, embedder, batch: int = 64, kinds=EMBED_KINDS, limit: int | None = None, log=print) -> int:
    import json
    q = ("SELECT w.id, w.title, w.subjects, w.abstract FROM works w LEFT JOIN vec_works v ON v.work_id=w.id "
         f"WHERE v.work_id IS NULL AND w.kind IN ({','.join('?' * len(kinds))})")
    rows = con.execute(q + (f" LIMIT {int(limit)}" if limit else ""), kinds).fetchall()
    for i in range(0, len(rows), batch):
        part = rows[i:i + batch]
        vecs = embedder.encode([work_text({"title": r["title"], "subjects": json.loads(r["subjects"]),
                                           "abstract": r["abstract"]}) for r in part])
        con.executemany("INSERT OR REPLACE INTO vec_works(work_id, v) VALUES(?,?)",
                        [(r["id"], to_blob(v)) for r, v in zip(part, vecs, strict=True)])
        con.commit()
        if (i // batch) % 50 == 0:
            log(f"vectors: {i + len(part)}/{len(rows)}")
    return len(rows)
