# AI Studio – Server

API FastAPI chạy local. Hiện có hai tính năng: **text-to-speech** (Kokoro, VieNeu, clone giọng) và **tạo phụ đề** (faster-whisper).

## Chạy

```powershell
cd server
uv run dev        # http://localhost:8000  ·  docs: http://localhost:8000/docs
```

Cấu hình qua `.env` (sao chép từ `.env.example`). Sau khi sửa `.env` cần khởi động lại server.

## Cấu trúc

```
server/
├─ app/
│  ├─ main.py              # tạo FastAPI app, gắn middleware + router của các tính năng
│  ├─ core/                # PHẦN LÕI dùng chung, không biết gì về tính năng cụ thể
│  │  ├─ env.py            #   đọc .env (get_str/get_int/get_bool/get_path...)
│  │  ├─ settings.py       #   cấu hình chung: HOST, PORT, CORS, DATA_DIR
│  │  ├─ errors.py         #   UserError (400) / NotFoundError (404) -> JSON {"detail"}
│  │  ├─ streaming.py      #   ndjson_response(): stream tiến độ NDJSON
│  │  ├─ uploads.py        #   read_upload(), save_temp()
│  │  └─ audio.py          #   to_wav()
│  └─ features/            # CÁC TÍNH NĂNG, mỗi tính năng là một package độc lập
│     ├─ __init__.py       #   FEATURES = (tts, transcribe)  <- danh sách đăng ký
│     ├─ tts/
│     │  ├─ config.py      #   cấu hình riêng của tts
│     │  ├─ engines/       #   base.py + kokoro.py + vieneu.py, đăng ký ở __init__.py
│     │  ├─ synthesis.py   #   tách câu, ghép audio, tiến độ
│     │  ├─ schemas.py     #   request model
│     │  └─ router.py      #   /api/engines, /api/voices, /api/tts ...
│     └─ transcribe/
│        ├─ config.py
│        ├─ cues.py        #   gom từ thành cue phụ đề (hàm thuần)
│        ├─ service.py     #   faster-whisper
│        └─ router.py      #   /api/transcribe/...
├─ data/                   # dữ liệu runtime (giọng clone...), không đưa lên git
├─ pyproject.toml
└─ .env / .env.example
```

Quy tắc phụ thuộc: `features/*` được import từ `core`, **`core` không import từ `features`**, và các tính năng không import lẫn nhau.

## Thêm một tính năng mới

1. Tạo package `app/features/<ten>/` với tối thiểu:
   - `router.py`: một `APIRouter(prefix="/api/<ten>", tags=["<ten>"])`
   - `__init__.py`:
     ```python
     from .router import router
     name = "<ten>"
     # def startup() -> None: ...   # tùy chọn, chạy khi server khởi động
     ```
   - `config.py` (nếu cần): đọc biến môi trường bằng `app.core.env`.
2. Thêm vào `FEATURES` trong `app/features/__init__.py`.
3. Với tác vụ lâu, trả về bằng `ndjson_response()` để client hiện được tiến độ. Ném `UserError("...")` cho lỗi do người dùng.
4. Thư viện mới: `uv add <package>` (nên tắt server trước vì Windows khóa `dev.exe`).

## Thêm một model TTS mới

Tạo `app/features/tts/engines/<model>.py` với lớp kế thừa `Engine` (hoặc `CloneableEngine` nếu hỗ trợ clone), rồi thêm vào `ENGINES` ở `engines/__init__.py`. Client tự nhận model mới qua `GET /api/engines`.

## API

| Endpoint | Mô tả |
|---|---|
| `GET /api/health` | trạng thái và danh sách tính năng |
| `GET /api/engines`, `GET /api/voices` | model và giọng TTS |
| `POST /api/tts`, `POST /api/tts/stream` | đọc văn bản (WAV / NDJSON có tiến độ) |
| `POST /api/voices/clone`, `DELETE /api/voices/{engine}/{id}` | clone / xóa giọng |
| `GET /api/transcribe/options`, `POST /api/transcribe/stream` | tạo phụ đề từ audio/video |
