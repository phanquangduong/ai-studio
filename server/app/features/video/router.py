import json
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Path, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from ...core.errors import NotFoundError, UserError
from ...core.streaming import ndjson_response
from . import service
from .config import REMOTION_DIR

router = APIRouter(prefix="/api/video", tags=["video"])

ProjectId = Annotated[str, Path(pattern=r"^[a-z0-9-]+$")]
Stage = Literal["assets", "storyboard"]
IMAGE = r"^[A-Za-z0-9_-]+\.jpeg$"
ImageName = Annotated[str, Path(pattern=IMAGE)]
ImageQuery = Annotated[str | None, Query(pattern=IMAGE)]
JOBS = {
    "audio": ("build-audio", []),
    "review-assets": ("review", ["--stage=assets"]),
    "review-storyboard": ("review", ["--stage=storyboard"]),
    "render": ("render-video", []),
    "variant": ("variant", []),
    "variant-reset": ("variant", ["--reset"]),
}


@router.get("/projects")
def projects():
    return service.list_projects()


@router.get("/projects/{project_id}")
def status(project_id: ProjectId):
    service.check_project(project_id, draft=True)
    if not service.has_project(project_id):
        return {"draft": True, "title": service.story_title(project_id)}
    return service.run_script("status", project_id)


class RefImage(BaseModel):
    """Ảnh minh họa đính kèm ý tưởng (base64, không có tiền tố data:)."""

    type: Literal["image/jpeg", "image/png", "image/webp"]
    data: str = Field(min_length=1, max_length=4_000_000, pattern=r"^[A-Za-z0-9+/=]+$")


class IdeaRequest(BaseModel):
    idea: str = Field(min_length=5)
    seconds: int = Field(ge=20, le=1800)
    audience: str = Field(default="", max_length=100)
    images: list[RefImage] = Field(default_factory=list, max_length=4)


class ScriptRequest(BaseModel):
    script: dict


class NoteRequest(BaseModel):
    note: str = Field(default="", max_length=1000)


def _story_stream(project_id: str, step: str, data: dict, request: Request):
    env = {"STORY_STDIN": "1", "TTS_URL": str(request.base_url).rstrip("/")}
    text = json.dumps(data, ensure_ascii=False)
    return ndjson_response(service.stream_script("story", [project_id, f"--step={step}"], env, text))


def _story_run(project_id: str, step: str, data: dict | None = None) -> dict:
    text = json.dumps(data or {}, ensure_ascii=False)
    return service.run_script("story", project_id, f"--step={step}", env={"STORY_STDIN": "1"}, stdin=text)


@router.post("/stories")
def create_story(body: IdeaRequest, request: Request):
    """Claude đọc truyện và liệt kê hình cần có cho một dự án mới. NDJSON như /jobs; mã dự án ở header."""
    project_id = f"truyen-{datetime.now():%y%m%d-%H%M%S}"
    stream = _story_stream(project_id, "create", body.model_dump(), request)
    stream.headers["X-Project-Id"] = project_id
    stream.headers["Access-Control-Expose-Headers"] = "X-Project-Id"
    return stream


@router.get("/projects/{project_id}/story")
def story(project_id: ProjectId):
    service.check_project(project_id, draft=True)
    return _story_run(project_id, "status")


@router.put("/projects/{project_id}/story")
def save_script(project_id: ProjectId, body: ScriptRequest):
    service.check_project(project_id, draft=True)
    return _story_run(project_id, "save", {"script": body.script})


@router.post("/projects/{project_id}/story/approve/{what}")
def approve_story(project_id: ProjectId, what: Literal["script", "storyboard"]):
    service.check_project(project_id, draft=True)
    return _story_run(project_id, f"approve-{what}")


class PlanChoices(BaseModel):
    """Duyệt danh sách hình: mỗi mục "new" hoặc mã hình trong kho; kèm mô tả đã sửa."""

    choices: dict[str, Annotated[str, Field(min_length=1, max_length=80)]] = Field(min_length=1)
    descriptions: dict[str, Annotated[str, Field(max_length=600)]] = Field(default_factory=dict)


@router.post("/projects/{project_id}/story/assets")
def story_assets(project_id: ProjectId, body: PlanChoices, request: Request):
    """Claude vẽ các hình mới đã duyệt vào kho chung, rồi viết kịch bản. NDJSON như /jobs."""
    service.check_project(project_id, draft=True)
    return _story_stream(project_id, "assets", body.model_dump(), request)


@router.post("/projects/{project_id}/story/{step}")
def story_job(project_id: ProjectId, step: Literal["revise", "build", "replan"], body: NoteRequest, request: Request):
    """revise: sửa kịch bản. build: dàn cảnh, tạo project.json. replan: sửa danh sách hình."""
    service.check_project(project_id, draft=True)
    return _story_stream(project_id, step, {"note": body.note}, request)


@router.post("/projects/{project_id}/jobs/{job}")
def run_job(
    project_id: ProjectId,
    job: Literal["audio", "review-assets", "review-storyboard", "render", "variant", "variant-reset"],
    request: Request,
    item: ImageQuery = None,
):
    """NDJSON: {"progress": 0..1, "message"} ..., cuối cùng {"done": true}."""
    service.check_project(project_id)
    script, args = JOBS[job]
    if item:
        args = [*args, f"--item={item}"]
    elif script == "variant":
        raise UserError("Cần chọn ảnh để đổi mẫu")
    # script tạo giọng gọi ngược lại chính server này
    env = {"TTS_URL": str(request.base_url).rstrip("/")}
    return ndjson_response(service.stream_script(script, [project_id, *args], env))


SceneId = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]+$")]


class SceneRequest(BaseModel):
    note: str = Field(min_length=1, max_length=1000)


class Moment(BaseModel):
    line: int = Field(ge=-1, le=200)
    edge: Literal["start", "end"]
    offset: float = Field(ge=-60, le=600)


class Shot(BaseModel):
    preset: str = Field(max_length=30)
    at: Moment
    intensity: float = Field(ge=0, le=2)
    target: str = Field(max_length=100)


class ShotsRequest(BaseModel):
    shots: list[Shot] = Field(min_length=1, max_length=30)


@router.post("/projects/{project_id}/scenes/{scene_id}/shots")
def save_shots(project_id: ProjectId, scene_id: SceneId, body: ShotsRequest):
    """Góc máy sửa tay, không dùng Claude. NDJSON như /jobs."""
    service.check_project(project_id)
    env = {"SCENE_SHOTS": json.dumps([s.model_dump() for s in body.shots])}
    args = [project_id, f"--scene={scene_id}", "--shots"]
    return ndjson_response(service.stream_script("scene", args, env))


@router.post("/projects/{project_id}/scenes/{scene_id}/preview")
def preview_scene(project_id: ProjectId, scene_id: SceneId):
    """Render riêng một cảnh để xem thử, không cần duyệt. NDJSON như /jobs."""
    service.check_project(project_id)
    return ndjson_response(service.stream_script("render-video", [project_id, f"--scene={scene_id}"], {}))


@router.post("/projects/{project_id}/scenes/{scene_id}/edit")
def edit_scene(project_id: ProjectId, scene_id: SceneId, body: SceneRequest):
    """Claude sửa riêng một cảnh theo yêu cầu."""
    service.check_project(project_id)
    args = [project_id, f"--scene={scene_id}"]
    return ndjson_response(service.stream_script("scene", args, {"SCENE_NOTE": body.note}))


@router.post("/projects/{project_id}/scenes/{scene_id}/undo")
def undo_scene(project_id: ProjectId, scene_id: SceneId):
    service.check_project(project_id)
    args = [project_id, f"--scene={scene_id}", "--undo"]
    return ndjson_response(service.stream_script("scene", args, {}))


@router.get("/projects/{project_id}/scenes/{scene_id}/video")
def scene_video(project_id: ProjectId, scene_id: SceneId):
    file = REMOTION_DIR / "out" / "scenes" / project_id / f"{scene_id}.mp4"
    if not file.is_file():
        raise NotFoundError("Chưa có bản xem thử")
    return FileResponse(file, media_type="video/mp4", headers={"Cache-Control": "no-cache"})


class LinesRequest(BaseModel):
    """Nội dung mới của các câu thoại, theo id cảnh. Số câu giữ nguyên."""

    scenes: dict[str, list[str]] = Field(min_length=1)


def _written_run(project_id: str, step: str, data: dict | None = None) -> dict:
    service.check_project(project_id)
    env = {"STORY_INPUT": json.dumps(data or {}, ensure_ascii=False)}
    return service.run_script("written", project_id, f"--step={step}", env=env)


@router.put("/projects/{project_id}/written")
def save_lines(project_id: ProjectId, body: LinesRequest):
    """Sửa lời thoại của dự án viết tay."""
    if len(json.dumps(body.scenes, ensure_ascii=False)) > 20000:
        raise UserError("Lời thoại quá dài")
    return _written_run(project_id, "save", {"scenes": body.scenes})


@router.post("/projects/{project_id}/written/approve/{what}")
def approve_written(project_id: ProjectId, what: Literal["script", "storyboard"]):
    return _written_run(project_id, f"approve-{what}")


class VoicesRequest(BaseModel):
    """Giọng mới theo khoá nhân vật trong cast."""

    voices: dict[str, Annotated[str, Field(min_length=1, max_length=100)]] = Field(min_length=1)


@router.put("/projects/{project_id}/voices")
def set_voices(project_id: ProjectId, body: VoicesRequest, request: Request):
    service.check_project(project_id)
    env = {"STORY_INPUT": json.dumps({"voices": body.voices}, ensure_ascii=False), "TTS_URL": str(request.base_url).rstrip("/")}
    # script hỏi danh sách giọng của chính server này, nên chạy ngoài event loop (def thường)
    return service.run_script("audio", project_id, "--step=voices", env=env)


@router.post("/projects/{project_id}/audio/approve")
def approve_audio(project_id: ProjectId):
    service.check_project(project_id)
    return service.run_script("audio", project_id, "--step=approve")


@router.post("/projects/{project_id}/audio/redo")
def redo_line(
    project_id: ProjectId,
    scene: Annotated[str, Query(pattern=r"^[A-Za-z0-9_-]+$")],
    line: Annotated[int, Query(ge=0, le=200)],
    request: Request,
):
    """Đọc lại riêng một câu. NDJSON như /jobs."""
    service.check_project(project_id)
    env = {"TTS_URL": str(request.base_url).rstrip("/")}
    return ndjson_response(service.stream_script("build-audio", [project_id, f"--redo={scene}:{line}"], env))


@router.get("/projects/{project_id}/audio/{name}")
def line_audio(project_id: ProjectId, name: Annotated[str, Path(pattern=r"^[a-f0-9]+\.wav$")]):
    file = REMOTION_DIR / "public" / "projects" / project_id / "audio" / name
    if not file.is_file():
        raise NotFoundError("Không có file âm thanh này")
    return FileResponse(file, media_type="audio/wav", headers={"Cache-Control": "no-cache"})


class ThemeRequest(BaseModel):
    """Phong cách theo nhóm và các màu đã đổi. Script kiểm tra chi tiết."""

    styles: dict[Literal["characters", "scenery"], str]
    colors: dict[str, dict[str, str]]


@router.post("/projects/{project_id}/theme")
def set_theme(project_id: ProjectId, body: ThemeRequest):
    """Lưu màu / phong cách riêng của dự án và chụp lại ảnh tạo hình. NDJSON như /jobs."""
    service.check_project(project_id)
    theme = json.dumps(body.model_dump())
    if len(theme) > 20000:
        raise UserError("Tuỳ chỉnh quá lớn")
    return ndjson_response(service.stream_script("theme", [project_id], {"THEME": theme}))


Section = Literal["hat", "face", "beard", "outfit", "shape", "accessory"]
SectionText = Annotated[str, Field(min_length=1, max_length=500)]


class DesignRequest(BaseModel):
    """Chỉ gồm các mục mô tả đã sửa."""

    sections: dict[Section, SectionText] = Field(min_length=1)


@router.post("/projects/{project_id}/design")
def design(
    project_id: ProjectId,
    item: Annotated[str, Query(pattern=r"^(character|environment|prop)-[A-Za-z0-9_-]+\.jpeg$")],
    body: DesignRequest,
):
    """Claude vẽ lại theo mô tả đã sửa. NDJSON như /jobs."""
    service.check_project(project_id)
    env = {"DESIGN_SECTIONS": json.dumps(body.sections, ensure_ascii=False)}
    return ndjson_response(service.stream_script("design", [project_id, f"--item={item}"], env))


@router.post("/projects/{project_id}/approve/{stage}")
def approve(project_id: ProjectId, stage: Stage, item: ImageQuery = None):
    """Duyệt một ảnh (item) hoặc tất cả ảnh của bước đó."""
    service.check_project(project_id)
    service.run_script("approve", project_id, f"--stage={stage}", *([f"--item={item}"] if item else []))
    return {"ok": True}


@router.delete("/projects/{project_id}/approve/{stage}")
def revoke(project_id: ProjectId, stage: Stage, item: Annotated[str, Query(pattern=IMAGE)]):
    service.check_project(project_id)
    service.run_script("approve", project_id, f"--stage={stage}", f"--item={item}", "--revoke")
    return {"ok": True}


@router.get("/projects/{project_id}/review/{stage}/{name}")
def review_image(project_id: ProjectId, stage: Stage, name: ImageName):
    file = REMOTION_DIR / "out" / "review" / project_id / stage / name
    if not file.is_file():
        raise NotFoundError("Không có ảnh này")
    return FileResponse(file, headers={"Cache-Control": "no-cache"})


@router.get("/library/{name}")
def library_image(name: ImageName):
    """Ảnh nhỏ của một hình trong kho chung."""
    file = REMOTION_DIR / "out" / "library" / name
    if not file.is_file():
        raise NotFoundError("Không có ảnh này")
    return FileResponse(file, headers={"Cache-Control": "no-cache"})


@router.get("/projects/{project_id}/video")
def video(project_id: ProjectId, download: bool = False):
    file = REMOTION_DIR / "out" / f"{project_id}.mp4"
    if not file.is_file():
        raise NotFoundError("Chưa có video")
    return FileResponse(
        file, media_type="video/mp4", filename=file.name,
        content_disposition_type="attachment" if download else "inline",
        headers={"Cache-Control": "no-cache"},
    )
