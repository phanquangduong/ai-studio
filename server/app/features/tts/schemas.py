from pydantic import BaseModel, Field

from . import config


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=config.MAX_TEXT_CHARS)
    engine: str = "kokoro"
    voice: str = "af_heart"
    speed: float = Field(1.0, ge=0.5, le=2.0)
