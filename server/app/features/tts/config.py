"""Cấu hình riêng của tính năng Text-to-Speech."""
from app.core import settings
from app.core.env import get_bool, get_float, get_int, get_path, get_str

# Văn bản
MAX_TEXT_CHARS = get_int("MAX_TEXT_CHARS", 5000)
SPLIT_MAX_CHARS = get_int("SPLIT_MAX_CHARS", 200)  # tách theo câu thành các đoạn <= số ký tự này (để báo tiến độ)

# Kokoro
KOKORO_PRELOAD = get_bool("KOKORO_PRELOAD", True)

# VieNeu
VIENEU_PRECISION = get_str("VIENEU_PRECISION", "fp32")  # fp32 | int8 (int8 cần CPU hỗ trợ VNNI)
VIENEU_THREADS = get_int("VIENEU_THREADS", 0)            # 0 = tự chọn
VIENEU_GAP_SECONDS = get_float("VIENEU_GAP_SECONDS", 0.15)

# Clone giọng
VOICES_DIR = get_path("VOICES_DIR", str(settings.DATA_DIR / "voices"))
CLONE_MIN_SECONDS = get_float("CLONE_MIN_SECONDS", 2.0)
CLONE_MAX_SECONDS = get_float("CLONE_MAX_SECONDS", 15.0)
CLONE_MAX_MB = get_float("CLONE_MAX_MB", 15)
