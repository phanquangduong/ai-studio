import importlib.util
import io
import json
import threading
import uuid
from pathlib import Path

import numpy as np
import soundfile as sf

from app.features.tts import config

from .base import CloneableEngine, CloneError


class VieneuEngine(CloneableEngine):
    id = "vieneu"
    name = "VieNeu-TTS"
    description = "Tiếng Việt · clone giọng"
    supports_speed = False  # VieNeu v3 Turbo không có tham số tốc độ
    sample_rate = 48000
    gap_seconds = config.VIENEU_GAP_SECONDS
    max_clone_bytes = int(config.CLONE_MAX_MB * 1024 * 1024)

    CLONE_GROUP = "Giọng clone của bạn"
    PRESET_GROUP = "Giọng có sẵn"

    def __init__(self) -> None:
        self._tts = None
        self._lock = threading.RLock()
        self._dir: Path = config.VOICES_DIR
        self._index_path = self._dir / "clones.json"

    # ---- danh sách giọng (không cần nạp model)
    def _presets(self) -> list[tuple[str, str]]:
        spec = importlib.util.find_spec("vieneu")
        if spec is None or not spec.origin:
            return []
        path = Path(spec.origin).parent / "assets" / "voices_v3_turbo.json"
        if not path.exists():
            return []
        presets = json.loads(path.read_text(encoding="utf-8")).get("presets", {})

        def rank(v: dict):
            try:
                r = int(v.get("featured"))
            except (TypeError, ValueError):
                r = 0
            return (r <= 0, r)

        out = []
        for name, v in sorted(presets.items(), key=lambda kv: rank(kv[1])):
            desc = v.get("description")
            out.append((name, f"{name} ({desc})" if desc else name))
        return out

    def _read_index(self) -> list[dict]:
        if not self._index_path.exists():
            return []
        try:
            return json.loads(self._index_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return []

    def _write_index(self, items: list[dict]) -> None:
        self._dir.mkdir(parents=True, exist_ok=True)
        tmp = self._index_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(self._index_path)

    def voices(self) -> list[dict]:
        out = [
            {"id": vid, "engine": self.id, "group": self.PRESET_GROUP, "label": label, "custom": False}
            for vid, label in self._presets()
        ]
        # Giọng clone lên đầu danh sách để dễ chọn.
        clones = [
            {"id": c["id"], "engine": self.id, "group": self.CLONE_GROUP, "label": c["name"], "custom": True}
            for c in self._read_index()
        ]
        return clones + out

    # ---- nạp model (lười, lần đầu sẽ tải model từ Hugging Face)
    def _load(self):
        with self._lock:
            if self._tts is None:
                from vieneu import Vieneu

                tts = Vieneu(precision=config.VIENEU_PRECISION, threads=config.VIENEU_THREADS)
                for c in self._read_index():  # đăng ký lại các giọng đã clone
                    wav = self._dir / c["file"]
                    if wav.exists():
                        tts.add_voice(c["id"], wav)
                self._tts = tts
            return self._tts

    def generate(self, text: str, voice: str, speed: float) -> np.ndarray:
        tts = self._load()
        with self._lock:
            audio = tts.infer(text, voice=voice)
        return np.asarray(audio, dtype=np.float32).reshape(-1)

    # ---- clone giọng
    def add_clone(self, name: str, raw: bytes) -> dict:
        name = name.strip()
        if not 1 <= len(name) <= 40:
            raise CloneError("Tên giọng phải từ 1 đến 40 ký tự.")
        try:
            data, sr = sf.read(io.BytesIO(raw), dtype="float32", always_2d=True)
        except Exception:
            raise CloneError("Không đọc được file audio. Hãy dùng WAV, FLAC, OGG hoặc MP3.")
        data = data.mean(axis=1)  # về mono
        seconds = len(data) / sr
        if seconds < config.CLONE_MIN_SECONDS:
            raise CloneError(
                f"Mẫu giọng quá ngắn ({seconds:.1f}s). Cần ít nhất {config.CLONE_MIN_SECONDS:g}s, nên dùng 5–10s."
            )
        data = data[: int(config.CLONE_MAX_SECONDS * sr)]  # engine tự cắt về <= 8s; giữ dư để nó chọn đoạn sạch

        with self._lock:
            index = self._read_index()
            if any(c["name"].casefold() == name.casefold() for c in index):
                raise CloneError(f"Đã có giọng tên '{name}'.")
            voice_id = f"clone-{uuid.uuid4().hex[:8]}"
            filename = f"{voice_id}.wav"
            self._dir.mkdir(parents=True, exist_ok=True)
            path = self._dir / filename
            sf.write(path, data, sr, subtype="PCM_16")
            try:
                self._load().add_voice(voice_id, path)
            except Exception:
                path.unlink(missing_ok=True)
                raise
            index.append({"id": voice_id, "name": name, "file": filename})
            self._write_index(index)
        return {"id": voice_id, "engine": self.id, "group": self.CLONE_GROUP, "label": name, "custom": True}

    def remove_clone(self, voice_id: str) -> bool:
        with self._lock:
            index = self._read_index()
            item = next((c for c in index if c["id"] == voice_id), None)
            if item is None:
                return False
            self._write_index([c for c in index if c["id"] != voice_id])
            (self._dir / item["file"]).unlink(missing_ok=True)
            if self._tts is not None:
                self._tts.remove_voice(voice_id)
            return True
