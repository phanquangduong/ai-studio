"""Đọc biến môi trường / file .env. Mỗi tính năng tự khai báo cấu hình của mình bằng các hàm này."""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]  # thư mục server/
load_dotenv(BASE_DIR / ".env")


def get_str(name: str, default: str) -> str:
    return os.getenv(name, default).strip()


def get_int(name: str, default: int) -> int:
    return int(get_str(name, str(default)))


def get_float(name: str, default: float) -> float:
    return float(get_str(name, str(default)))


def get_bool(name: str, default: bool) -> bool:
    return get_str(name, str(default)).lower() in {"1", "true", "yes", "on"}


def get_list(name: str, default: str) -> list[str]:
    return [x.strip() for x in get_str(name, default).split(",") if x.strip()]


def get_path(name: str, default: str) -> Path:
    """Đường dẫn tương đối được tính từ thư mục server/."""
    p = Path(get_str(name, default))
    return p if p.is_absolute() else BASE_DIR / p
