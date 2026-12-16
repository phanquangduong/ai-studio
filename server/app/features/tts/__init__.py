"""Tính năng Text-to-Speech (Kokoro, VieNeu, clone giọng)."""
from .engines import ENGINES
from .router import router

name = "tts"


def startup() -> None:
    for engine in ENGINES.values():
        engine.preload()


__all__ = ["name", "router", "startup"]
