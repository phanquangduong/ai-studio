"""Danh sách các tính năng của server.

Mỗi tính năng là một package trong thư mục này, export:
    name      : tên ngắn gọn
    router    : APIRouter (bắt buộc)
    startup() : hàm chạy khi server khởi động (tùy chọn)

Thêm tính năng mới: tạo package, rồi thêm vào FEATURES bên dưới.
"""
from . import transcribe, tts, video

FEATURES = (tts, transcribe, video)
