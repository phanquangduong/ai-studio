from pathlib import Path

from fastapi import APIRouter, File, Form, UploadFile

from app.core.errors import UserError
from app.core.streaming import ndjson_response
from app.core.uploads import read_upload, save_temp

from . import config
from .service import LANGUAGES, transcriber

router = APIRouter(prefix="/api/transcribe", tags=["transcribe"])


def _friendly_error(e: Exception) -> str:
    msg = str(e)
    if "Invalid data" in msg or "avcodec" in msg or "No such file" in msg:
        return "Không đọc được file. Hãy dùng file audio hoặc video hợp lệ (MP3, WAV, M4A, MP4...)."
    return msg


@router.get("/options")
def options():
    return {
        "models": [{"id": m, "description": config.MODEL_INFO.get(m, "")} for m in config.MODELS],
        "default_model": config.MODEL,
        "languages": [{"id": k, "name": v} for k, v in LANGUAGES.items()],
        "max_mb": config.MAX_MB,
        "line_modes": [{"id": k, "label": label} for k, (label, _) in config.LINE_MODES.items()],
        "default_line_mode": config.SUBTITLE_DEFAULT_MODE,
    }


@router.post("/stream")
def transcribe_stream(
    file: UploadFile = File(...),
    language: str = Form("auto"),
    model: str = Form(""),
    line_mode: str = Form(""),
):
    """Nhận file audio/video. NDJSON: {"stage"}, {"progress"}, rồi {"done": true, "cues": [...]}.

    `line_mode`: segment (theo câu của model) | short (~42 ký tự) | medium (~70 ký tự).
    """
    model = model or config.MODEL
    if model not in config.MODELS:
        raise UserError(f"Model không hợp lệ: {model}")
    if language not in LANGUAGES:
        raise UserError(f"Ngôn ngữ không hợp lệ: {language}")
    line_mode = line_mode or config.SUBTITLE_DEFAULT_MODE
    if line_mode not in config.LINE_MODES:
        raise UserError(f"Chế độ độ dài dòng không hợp lệ: {line_mode}")
    max_chars = config.LINE_MODES[line_mode][1]

    raw = read_upload(file, int(config.MAX_MB * 1024 * 1024))
    tmp = save_temp(raw, file.filename)
    del raw

    return ndjson_response(
        transcriber.run(str(tmp), model, None if language == "auto" else language, max_chars),
        on_close=lambda: Path(tmp).unlink(missing_ok=True),
        format_error=_friendly_error,
    )
