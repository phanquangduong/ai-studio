"""Cấu hình chung của server (không thuộc về tính năng cụ thể nào)."""
from .env import get_bool, get_int, get_list, get_path, get_str

HOST = get_str("HOST", "127.0.0.1")
PORT = get_int("PORT", 8000)
RELOAD = get_bool("RELOAD", True)
CORS_ORIGINS = get_list("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
DATA_DIR = get_path("DATA_DIR", "data")  # nơi lưu dữ liệu runtime (giọng clone, ...)
