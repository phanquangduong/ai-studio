"""Nhận dạng giọng nói bằng faster-whisper (chạy local)."""
import gc
import threading

from . import config
from .cues import build_cues

# Mã ngôn ngữ cho phép chọn ở giao diện ("auto" = tự nhận diện)
LANGUAGES = {
    "auto": "Tự động nhận diện",
    "vi": "Tiếng Việt",
    "en": "Tiếng Anh",
    "zh": "Tiếng Trung",
    "ja": "Tiếng Nhật",
    "ko": "Tiếng Hàn",
    "fr": "Tiếng Pháp",
    "de": "Tiếng Đức",
    "es": "Tiếng Tây Ban Nha",
    "ru": "Tiếng Nga",
    "th": "Tiếng Thái",
    "id": "Tiếng Indonesia",
}


class Transcriber:
    def __init__(self) -> None:
        self._model = None
        self._model_name: str | None = None
        self._lock = threading.Lock()  # CPU: mỗi lần chỉ nhận dạng một file

    def _load(self, name: str):
        if self._model_name != name:
            self._model = None
            gc.collect()
            from faster_whisper import WhisperModel

            self._model = WhisperModel(
                name,
                device=config.DEVICE,
                compute_type=config.COMPUTE_TYPE,
                cpu_threads=config.THREADS,
            )
            self._model_name = name
        return self._model

    def run(self, path: str, model: str, language: str | None, max_chars: int | None):
        """Generator các sự kiện: stage / progress / done.

        max_chars: số ký tự tối đa mỗi dòng phụ đề; None = giữ nguyên các đoạn model tự chia.
        """
        with self._lock:
            yield {"stage": "loading"}
            whisper = self._load(model)
            segments, info = whisper.transcribe(
                path,
                language=language,
                word_timestamps=True,
                vad_filter=config.VAD,
                beam_size=config.BEAM_SIZE,
                condition_on_previous_text=False,  # giảm lặp từ / ảo giác trên audio dài
            )
            duration = max(info.duration, 0.001)
            yield {"stage": "transcribing", "language": info.language, "duration": info.duration}

            words: list[dict] = []
            fallback: list[dict] = []  # dùng khi không có mốc thời gian theo từ
            for seg in segments:
                fallback.append({"start": seg.start, "end": seg.end, "text": seg.text.strip()})
                for w in seg.words or []:
                    words.append({"start": w.start, "end": w.end, "word": w.word})
                yield {"progress": min(seg.end / duration, 0.99)}

            # max_chars=None: giữ nguyên các đoạn do model tự chia (cũng là cách dự phòng khi không có mốc theo từ)
            if words and max_chars:
                cues = build_cues(words, max_chars)
            else:
                cues = [c for c in fallback if c["text"]]
            yield {
                "done": True,
                "language": info.language,
                "duration": info.duration,
                "cues": [
                    {"start": round(c["start"], 3), "end": round(c["end"], 3), "text": c["text"]}
                    for c in cues
                ],
            }


transcriber = Transcriber()
