import base64

import numpy as np
from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import Response

from app.core.audio import to_wav
from app.core.errors import NotFoundError, UserError
from app.core.streaming import ndjson_response
from app.core.uploads import read_upload

from .engines import ENGINES, CloneableEngine, Engine
from .schemas import TTSRequest
from .synthesis import iter_synthesis

router = APIRouter(prefix="/api", tags=["tts"])


def _engine(engine_id: str) -> Engine:
    engine = ENGINES.get(engine_id)
    if engine is None:
        raise UserError(f"Model không hợp lệ: {engine_id}")
    return engine


def _cloneable(engine_id: str) -> CloneableEngine:
    engine = ENGINES.get(engine_id)
    if not isinstance(engine, CloneableEngine):
        raise UserError(f"Model '{engine_id}' không hỗ trợ clone giọng")
    return engine


def _validate(req: TTSRequest) -> tuple[Engine, str]:
    engine = _engine(req.engine)
    if not engine.has_voice(req.voice):
        raise UserError(f"Giọng không hợp lệ cho {engine.name}: {req.voice}")
    text = req.text.strip()
    if not text:
        raise UserError("Văn bản rỗng")
    return engine, text


@router.get("/engines")
def list_engines():
    return {
        "engines": [
            {
                "id": e.id,
                "name": e.name,
                "description": e.description,
                "supports_speed": e.supports_speed,
                "supports_clone": e.supports_clone,
            }
            for e in ENGINES.values()
        ]
    }


@router.get("/voices")
def list_voices():
    return {"voices": [v for e in ENGINES.values() for v in e.voices()]}


@router.post("/voices/clone")
def clone_voice(name: str = Form(...), file: UploadFile = File(...), engine: str = Form("vieneu")):
    """Clone giọng từ file audio mẫu (5–10s, sạch tiếng ồn). Lần đầu sẽ tải model nên có thể mất vài phút."""
    eng = _cloneable(engine)
    return eng.add_clone(name, read_upload(file, eng.max_clone_bytes))


@router.delete("/voices/{engine}/{voice_id}")
def delete_voice(engine: str, voice_id: str):
    eng = ENGINES.get(engine)
    if not isinstance(eng, CloneableEngine) or not eng.remove_clone(voice_id):
        raise NotFoundError("Không tìm thấy giọng clone này")
    return {"deleted": voice_id}


@router.post("/tts", response_class=Response, responses={200: {"content": {"audio/wav": {}}}})
def tts(req: TTSRequest):
    """Trả về file WAV một lần (không có tiến độ)."""
    engine, text = _validate(req)
    chunks = [c for _, c in iter_synthesis(engine, text, req.voice, req.speed) if c is not None]
    if not chunks:
        raise UserError("Không tạo được audio")
    return Response(to_wav(np.concatenate(chunks), engine.sample_rate), media_type="audio/wav")


@router.post("/tts/stream")
def tts_stream(req: TTSRequest):
    """NDJSON: {"progress": 0..1} ..., cuối cùng {"done": true, "audio": <wav base64>}."""
    engine, text = _validate(req)

    def events():
        chunks = []
        yield {"progress": 0}
        for progress, chunk in iter_synthesis(engine, text, req.voice, req.speed):
            if chunk is not None:
                chunks.append(chunk)
            yield {"progress": progress}
        if not chunks:
            raise ValueError("Không tạo được audio (văn bản không có nội dung đọc được?)")
        wav = to_wav(np.concatenate(chunks), engine.sample_rate)
        yield {"done": True, "audio": base64.b64encode(wav).decode()}

    return ndjson_response(events())
