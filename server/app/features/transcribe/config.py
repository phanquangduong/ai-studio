"""Cấu hình riêng của tính năng tạo phụ đề (faster-whisper)."""
from app.core.env import get_bool, get_float, get_int, get_list, get_str

MODELS = get_list("WHISPER_MODELS", "tiny,base,small,medium,large-v3-turbo")  # các cỡ model cho phép chọn
MODEL = get_str("WHISPER_MODEL", "small")                  # cỡ model mặc định

# Mô tả tương đối (tốc độ, độ chính xác) hiển thị ở giao diện. Tốc độ tính trên CPU.
MODEL_INFO = {
    "tiny": "rất nhanh, độ chính xác thấp",
    "base": "rất nhanh, độ chính xác thấp",
    "small": "nhanh, độ chính xác vừa",
    "medium": "chậm, độ chính xác khá",
    "large-v3-turbo": "chậm, độ chính xác cao",
    "large-v3": "rất chậm, độ chính xác cao nhất",
    "turbo": "chậm, độ chính xác cao",
}
DEVICE = get_str("WHISPER_DEVICE", "auto")                 # auto | cpu | cuda
COMPUTE_TYPE = get_str("WHISPER_COMPUTE_TYPE", "int8")     # int8 | float16 | float32
THREADS = get_int("WHISPER_THREADS", 0)                    # 0 = tự chọn
BEAM_SIZE = get_int("WHISPER_BEAM_SIZE", 5)                # 1 = nhanh nhất, 5 = chính xác hơn
VAD = get_bool("WHISPER_VAD", True)                        # lọc khoảng lặng, giảm "ảo giác"
MAX_MB = get_float("TRANSCRIBE_MAX_MB", 200)

SUBTITLE_SHORT_CHARS = get_int("SUBTITLE_SHORT_CHARS", 42)    # chế độ "Ngắn": số ký tự tối đa mỗi dòng
SUBTITLE_MEDIUM_CHARS = get_int("SUBTITLE_MEDIUM_CHARS", 70)  # chế độ "Vừa"
SUBTITLE_DEFAULT_MODE = get_str("SUBTITLE_DEFAULT_MODE", "short")  # segment | short | medium

# Các chế độ độ dài dòng: id -> (nhãn hiển thị, số ký tự tối đa; None = giữ nguyên các đoạn model tự chia)
LINE_MODES: dict[str, tuple[str, int | None]] = {
    "segment": ("Theo câu của model", None),
    "short": (f"Ngắn (~{SUBTITLE_SHORT_CHARS} ký tự)", SUBTITLE_SHORT_CHARS),
    "medium": (f"Vừa (~{SUBTITLE_MEDIUM_CHARS} ký tự)", SUBTITLE_MEDIUM_CHARS),
}
if SUBTITLE_DEFAULT_MODE not in LINE_MODES:
    SUBTITLE_DEFAULT_MODE = "short"

# Thời lượng tối đa mỗi dòng ở chế độ "Ngắn"; chế độ dài hơn được nới theo tỉ lệ số ký tự
SUBTITLE_MAX_SECONDS = get_float("SUBTITLE_MAX_SECONDS", 6.0)
SUBTITLE_PAUSE_SECONDS = get_float("SUBTITLE_PAUSE_SECONDS", 0.8)  # ngắt cue khi im lặng lâu hơn mức này
