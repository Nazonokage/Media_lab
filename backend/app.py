import os
from pathlib import Path

from flask import Flask, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename

BASE_DIR = Path(__file__).resolve().parent
# The VM sets UPLOAD_DIR; on Kali it falls back to backend/uploads
UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR", BASE_DIR / "uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EXTS = {"png", "jpg", "jpeg", "gif", "webp", "mp4", "webm", "mov"}
MAX_MB = 95

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_MB * 1024 * 1024


def allowed(name: str) -> bool:
    return "." in name and name.rsplit(".", 1)[1].lower() in ALLOWED_EXTS


def view_only() -> bool:
    # Nginx sets this header on the tunnel entry (port 8080)
    return request.headers.get("X-View-Only") == "1"


def save_unique(f, stem: str, ext: str) -> str:
    number = 0
    while True:
        name = f"{stem}_{number}.{ext}" if number else f"{stem}.{ext}"
        try:
            # "xb" fails if the file exists, so nothing gets overwritten
            with open(UPLOAD_DIR / name, "xb") as out:
                f.save(out)
            return name
        except FileExistsError:
            number += 1


@app.get("/api/health")
def health():
    return jsonify({"ok": True, "can_upload": not view_only()})


@app.get("/api/media")
def list_media():
    paths = [p for p in UPLOAD_DIR.iterdir() if p.is_file() and allowed(p.name)]
    paths.sort(key=lambda p: p.stat().st_mtime, reverse=True)  # newest first
    return jsonify({"files": [p.name for p in paths]})


@app.post("/api/upload")
def upload():
    if view_only():
        return jsonify({"error": "View only"}), 403
    f = request.files.get("file")
    if not f or not f.filename:
        return jsonify({"error": "No file"}), 400
    if not allowed(f.filename):
        return jsonify({"error": "Unsupported file type"}), 400
    stem, ext = f.filename.rsplit(".", 1)
    stem = secure_filename(stem)[:100] or "file"
    name = save_unique(f, stem, ext.lower())
    return jsonify({"saved": name, "url": f"/media/{name}"}), 201


@app.errorhandler(413)
def too_large(_error):
    return jsonify({"error": f"File is over {MAX_MB} MB"}), 413


@app.get("/media/<path:filename>")
def media(filename):
    return send_from_directory(UPLOAD_DIR, filename)