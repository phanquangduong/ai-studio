"""Điểm vào của server: tạo FastAPI app, gắn middleware và router của các tính năng."""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core import settings
from app.core.errors import UserError
from app.features import FEATURES


@asynccontextmanager
async def lifespan(_: FastAPI):
    for feature in FEATURES:
        startup = getattr(feature, "startup", None)
        if startup:
            startup()
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="AI Studio API", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(UserError)
    async def user_error_handler(_: Request, exc: UserError):
        return JSONResponse({"detail": str(exc)}, status_code=exc.status_code)

    @app.get("/api/health", tags=["core"])
    def health():
        return {"status": "ok", "features": [f.name for f in FEATURES]}

    for feature in FEATURES:
        app.include_router(feature.router)

    return app


app = create_app()


def run() -> None:
    import uvicorn

    uvicorn.run(
        "app.main:app", host=settings.HOST, port=settings.PORT, reload=settings.RELOAD,
        reload_excludes=[".venv", "data"],  # data/ thay đổi khi clone giọng, không được kích hoạt reload
    )


if __name__ == "__main__":
    run()
