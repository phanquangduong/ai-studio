"""Gom các từ có mốc thời gian thành các cue phụ đề ngắn gọn dễ đọc (hàm thuần, không phụ thuộc model)."""
from . import config

_SENTENCE_END = ("。", "！", "？", ".", "!", "?", "…")
_CLAUSE_END = (",", "，", "、", ";", ":", "；", "：")


def build_cues(words: list[dict], max_chars: int | None = None) -> list[dict]:
    """words: [{start, end, word}] -> cues: [{start, end, text}].

    `max_chars` là giới hạn mềm: một từ dài hơn giới hạn vẫn nằm trọn trên một dòng,
    và cue có thể ngắn hơn vì còn bị ngắt ở cuối câu, khi im lặng lâu, hoặc khi quá thời lượng.
    """
    max_chars = max_chars or config.SUBTITLE_SHORT_CHARS
    # Dòng dài hơn thì cho phép kéo dài hơn theo tỉ lệ, nếu không giới hạn thời lượng sẽ cắt dòng sớm
    max_secs = config.SUBTITLE_MAX_SECONDS * max(1.0, max_chars / config.SUBTITLE_SHORT_CHARS)
    pause = config.SUBTITLE_PAUSE_SECONDS

    cues: list[dict] = []
    cur: list[dict] = []

    def text_of(ws: list[dict]) -> str:
        return "".join(w["word"] for w in ws).strip()

    def flush() -> None:
        nonlocal cur
        text = text_of(cur)
        if text:
            cues.append({"start": cur[0]["start"], "end": cur[-1]["end"], "text": text})
        cur = []

    for w in words:
        if cur:
            gap = w["start"] - cur[-1]["end"]
            too_long = len(text_of(cur + [w])) > max_chars or w["end"] - cur[0]["start"] > max_secs
            if gap > pause or too_long:
                flush()
        cur.append(w)
        stripped = w["word"].strip()
        if stripped.endswith(_SENTENCE_END):
            flush()
        elif stripped.endswith(_CLAUSE_END) and len(text_of(cur)) >= max_chars * 0.6:
            flush()
    flush()
    return cues
