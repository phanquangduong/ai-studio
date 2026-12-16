"""Đăng ký các engine TTS. Thêm model mới: tạo file engine rồi thêm vào ENGINES bên dưới."""
from .base import CloneableEngine, CloneError, Engine
from .kokoro import KokoroEngine
from .vieneu import VieneuEngine

ENGINES: dict[str, Engine] = {e.id: e for e in (KokoroEngine(), VieneuEngine())}

__all__ = ["ENGINES", "CloneableEngine", "CloneError", "Engine"]
