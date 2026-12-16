import threading

import numpy as np

from app.features.tts import config

from .base import Engine


class KokoroEngine(Engine):
    id = "kokoro"
    name = "Kokoro-82M"
    description = "Tiếng Anh · nhẹ, nhanh"
    supports_speed = True
    sample_rate = 24000

    LANGUAGES = {"a": "Tiếng Anh (Mỹ)", "b": "Tiếng Anh (Anh)"}
    ACCENTS = {"a": "Mỹ", "b": "Anh"}
    GENDERS = {"f": "nữ", "m": "nam"}
    # Ký tự 1 của id = ngôn ngữ, ký tự 2 = giới tính (quy ước của Kokoro).
    VOICE_NAMES = {
        "af_heart": "Heart", "af_bella": "Bella", "af_nicole": "Nicole",
        "af_sarah": "Sarah", "am_michael": "Michael", "am_adam": "Adam",
        "bf_emma": "Emma", "bf_isabella": "Isabella",
        "bm_george": "George", "bm_lewis": "Lewis",
    }

    def __init__(self) -> None:
        self._pipelines: dict = {}
        self._lock = threading.Lock()  # model không an toàn khi gọi song song

    def preload(self) -> None:
        if config.KOKORO_PRELOAD:
            with self._lock:
                self._pipeline("a")

    def _pipeline(self, lang: str):
        if lang not in self._pipelines:
            from kokoro import KPipeline

            self._pipelines[lang] = KPipeline(lang_code=lang)
        return self._pipelines[lang]

    def voices(self) -> list[dict]:
        return [
            {
                "id": vid,
                "engine": self.id,
                "group": self.LANGUAGES[vid[0]],
                "label": f"{name} ({self.ACCENTS[vid[0]]}, {self.GENDERS[vid[1]]})",
                "custom": False,
            }
            for vid, name in self.VOICE_NAMES.items()
        ]

    def has_voice(self, voice_id: str) -> bool:
        return voice_id in self.VOICE_NAMES

    def generate(self, text: str, voice: str, speed: float) -> np.ndarray:
        with self._lock:
            pipeline = self._pipeline(voice[0])
            chunks = [
                a.numpy() if hasattr(a, "numpy") else a
                for _, _, a in pipeline(text, voice=voice, speed=speed)
            ]
        return np.concatenate(chunks).astype(np.float32) if chunks else np.zeros(0, np.float32)
