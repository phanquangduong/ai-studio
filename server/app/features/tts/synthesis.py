"""Tách văn bản theo câu và ghép audio từng đoạn (để báo tiến độ)."""
import re

import numpy as np

from . import config
from .engines import Engine


def split_text(text: str, max_len: int = config.SPLIT_MAX_CHARS) -> list[str]:
    """Tách theo câu rồi gộp thành các đoạn <= max_len ký tự."""
    sentences = re.split(r"(?<=[.!?。！？])\s+|\n+", text)
    parts: list[str] = []
    cur = ""
    for s in filter(None, (s.strip() for s in sentences)):
        if cur and len(cur) + 1 + len(s) > max_len:
            parts.append(cur)
            cur = s
        else:
            cur = f"{cur} {s}".strip()
    if cur:
        parts.append(cur)
    return parts


def iter_synthesis(engine: Engine, text: str, voice: str, speed: float):
    """Sinh audio từng đoạn, yield (tiến_độ 0..0.99, đoạn_audio hoặc None)."""
    parts = split_text(text)
    total = max(sum(len(p) for p in parts), 1)
    gap = np.zeros(int(engine.sample_rate * engine.gap_seconds), dtype=np.float32)
    done = 0
    first = True
    for part in parts:
        audio = engine.generate(part, voice, speed)
        done += len(part)
        if audio.size:
            chunk = audio if first else np.concatenate([gap, audio])
            first = False
        else:
            chunk = None
        yield min(done / total, 0.99), chunk
