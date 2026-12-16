"""Tính năng tạo phụ đề từ audio/video (faster-whisper)."""
from .router import router

name = "transcribe"

__all__ = ["name", "router"]
