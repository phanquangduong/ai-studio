"""Trả kết quả dạng NDJSON (mỗi dòng một JSON) để báo tiến độ theo thời gian thực."""
import json
from collections.abc import Callable, Iterable

from fastapi.responses import StreamingResponse


def ndjson_response(
    events: Iterable[dict],
    *,
    on_close: Callable[[], None] | None = None,
    format_error: Callable[[Exception], str] = str,
) -> StreamingResponse:
    """Stream các sự kiện dict. Lỗi giữa chừng được gửi thành {"error": ...} (vì không đổi được status code).

    `on_close` luôn được gọi khi stream kết thúc hoặc client ngắt kết nối (dùng để dọn file tạm).
    """

    def body():
        try:
            for event in events:
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except Exception as e:
            yield json.dumps({"error": format_error(e)}, ensure_ascii=False) + "\n"
        finally:
            close = getattr(events, "close", None)
            if close:
                close()  # đóng generator ngay để nhả khóa / tài nguyên
            if on_close:
                on_close()

    return StreamingResponse(body(), media_type="application/x-ndjson")
