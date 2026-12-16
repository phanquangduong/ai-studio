"""Giao diện chung của một engine TTS. Muốn thêm model mới: tạo lớp kế thừa Engine rồi đăng ký ở engines/__init__.py."""
from abc import ABC, abstractmethod

import numpy as np

from app.core.errors import UserError


class CloneError(UserError):
    """Lỗi dữ liệu khi clone giọng (HTTP 400)."""


class Engine(ABC):
    id: str
    name: str
    description: str
    supports_speed: bool = False
    supports_clone: bool = False
    sample_rate: int = 24000
    gap_seconds: float = 0.0  # khoảng lặng chèn giữa các đoạn khi ghép

    def preload(self) -> None:
        """Nạp sẵn model khi khởi động server (mặc định: không làm gì, nạp khi dùng lần đầu)."""

    @abstractmethod
    def voices(self) -> list[dict]:
        """Danh sách giọng: {id, engine, group, label, custom}."""

    def has_voice(self, voice_id: str) -> bool:
        return any(v["id"] == voice_id for v in self.voices())

    @abstractmethod
    def generate(self, text: str, voice: str, speed: float) -> np.ndarray:
        """Đọc một đoạn văn bản, trả về audio float32 mono."""


class CloneableEngine(Engine):
    """Engine hỗ trợ clone giọng từ file audio mẫu."""

    supports_clone = True
    max_clone_bytes: int = 15 * 1024 * 1024

    @abstractmethod
    def add_clone(self, name: str, raw: bytes) -> dict: ...

    @abstractmethod
    def remove_clone(self, voice_id: str) -> bool: ...
