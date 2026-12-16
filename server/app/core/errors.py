"""Lỗi nghiệp vụ: ném ở bất kỳ đâu, main.py sẽ chuyển thành JSON {"detail": ...}."""


class UserError(Exception):
    """Lỗi do dữ liệu người dùng gửi lên (HTTP 400)."""

    status_code = 400


class NotFoundError(UserError):
    status_code = 404
