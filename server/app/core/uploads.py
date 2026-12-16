"""Nhận file tải lên: giới hạn dung lượng, lưu tạm."""
import os
import tempfile
from pathlib import Path

from fastapi import UploadFile

from .errors import UserError


def read_upload(file: UploadFile, max_bytes: int) -> bytes:
    raw = file.file.read(max_bytes + 1)
    if not raw:
        raise UserError("File rỗng")
    if len(raw) > max_bytes:
        raise UserError(f"File quá lớn (tối đa {max_bytes / 1024 / 1024:g} MB)")
    return raw


def save_temp(raw: bytes, filename: str | None) -> Path:
    """Ghi dữ liệu ra file tạm (giữ phần đuôi file gốc). Người gọi chịu trách nhiệm xóa."""
    fd, path = tempfile.mkstemp(suffix=Path(filename or "").suffix or ".bin")
    with os.fdopen(fd, "wb") as fh:
        fh.write(raw)
    return Path(path)
