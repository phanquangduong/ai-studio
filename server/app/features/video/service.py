"""Gọi các script Node trong project remotion. Logic duyệt nằm ở đó để CLI và web dùng chung."""
import json
import os
import shutil
import subprocess
import threading
from collections import deque
from collections.abc import Iterator

from ...core.errors import NotFoundError, UserError
from .config import REMOTION_DIR

_job_lock = threading.Lock()  # render rất tốn CPU: mỗi lúc một tác vụ


def _command(script: str, args: list[str]) -> list[str]:
    node = shutil.which("node")
    if not node:
        raise UserError("Máy chủ không tìm thấy Node.js")
    if not (REMOTION_DIR / "node_modules").is_dir():
        raise UserError(f"Chưa cài project video. Chạy: npm install trong {REMOTION_DIR}")
    return [node, "--import", "tsx", f"scripts/{script}.ts", *args, "--json"]


def _parse(line: str) -> dict | None:
    if not line.startswith("{"):
        return None
    try:
        return json.loads(line)
    except json.JSONDecodeError:
        return None


def run_script(script: str, *args: str, env: dict[str, str] | None = None, stdin: str | None = None) -> dict:
    """Chạy script ngắn, trả về dòng JSON cuối cùng."""
    result = subprocess.run(
        _command(script, list(args)), cwd=REMOTION_DIR, capture_output=True, encoding="utf-8", errors="replace", timeout=120,
        env={**os.environ, **(env or {})}, input=stdin,
    )
    messages = [m for m in map(_parse, result.stdout.splitlines()) if m]
    if messages and "error" in messages[-1]:
        raise UserError(messages[-1]["error"])
    if result.returncode != 0:
        raise UserError((result.stderr or result.stdout).strip()[-600:] or f"Script {script} lỗi")
    return messages[-1] if messages else {}


def _kill_tree(process: subprocess.Popen) -> None:
    if process.poll() is not None:
        return
    if os.name == "nt":  # diệt cả Chrome headless / ffmpeg con
        subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True)
    else:
        process.kill()


def stream_script(script: str, args: list[str], env: dict[str, str], stdin: str | None = None) -> Iterator[dict]:
    """Chạy script lâu, yield {"progress", "message"} theo thời gian thực, cuối cùng {"done": true}."""
    command = _command(script, args)
    if not _job_lock.acquire(blocking=False):
        raise UserError("Đang có một tác vụ video khác chạy, hãy đợi nó xong")
    process = None
    try:
        process = subprocess.Popen(
            command, cwd=REMOTION_DIR, env={**os.environ, **env},
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace",
            stdin=None if stdin is None else subprocess.PIPE,
        )
        if stdin is not None:  # script đọc hết stdin ngay khi khởi động
            try:
                process.stdin.write(stdin)
                process.stdin.close()
            except OSError:
                pass  # script đã thoát sớm; lỗi của nó được đọc ở dưới
        tail: deque[str] = deque(maxlen=12)
        for line in process.stdout:
            message = _parse(line)
            if message is None:
                tail.append(line.rstrip())
            elif "error" in message:
                raise UserError(message["error"])
            else:
                yield message
        if process.wait() != 0:
            raise UserError("\n".join(tail).strip()[-600:] or f"Script {script} lỗi")
        yield {"done": True}
    finally:
        if process:
            _kill_tree(process)
        _job_lock.release()


def has_project(project_id: str) -> bool:
    return (REMOTION_DIR / "projects" / project_id / "project.json").is_file()


def check_project(project_id: str, *, draft: bool = False) -> None:
    """draft=True: chấp nhận dự án mới chỉ có kịch bản."""
    if has_project(project_id):
        return
    if draft and (REMOTION_DIR / "projects" / project_id / "story.json").is_file():
        return
    raise NotFoundError(f"Không có dự án video '{project_id}'")


def story_title(project_id: str) -> str:
    file = REMOTION_DIR / "projects" / project_id / "story.json"
    try:
        story = json.loads(file.read_text(encoding="utf-8"))
        return (story.get("script") or {}).get("title") or story["title"]
    except (OSError, ValueError, KeyError, TypeError):
        return project_id


def list_projects() -> list[dict]:
    projects = []
    folders = {f.parent for name in ("project.json", "story.json") for f in REMOTION_DIR.glob(f"projects/*/{name}")}
    for folder in sorted(folders):
        file = folder / "project.json"
        if not file.is_file():
            projects.append({"id": folder.name, "title": story_title(folder.name)})
            continue
        try:
            title = json.loads(file.read_text(encoding="utf-8"))["project"]["title"]
        except (OSError, ValueError, KeyError, TypeError):
            title = f"{folder.name} (project.json lỗi)"
        projects.append({"id": folder.name, "title": title})
    return projects
