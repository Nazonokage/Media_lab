import os
from pathlib import Path

from flask import Flask, abort, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename

import auth
import db
import social
from auth import current_user, login_required, view_only

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR", BASE_DIR / "uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EXTS = {"png", "jpg", "jpeg", "gif", "webp", "mp4", "webm", "mov"}
MAX_MB = 95

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_MB * 1024 * 1024
app.config["SECRET_KEY"] = os.environ["SECRET_KEY"]
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.register_blueprint(auth.bp)
app.register_blueprint(social.bp)
app.cli.add_command(db.create_admin)


def allowed(name: str) -> bool:
    return "." in name and name.rsplit(".", 1)[1].lower() in ALLOWED_EXTS


def save_unique(f, stem: str, ext: str) -> str:
    number = 0
    while True:
        name = f"{stem}_{number}.{ext}" if number else f"{stem}.{ext}"
        try:
            with open(UPLOAD_DIR / name, "xb") as out:
                f.save(out)
            return name
        except FileExistsError:
            number += 1


@app.get("/api/health")
def health():
    return jsonify({"ok": True, "can_upload": not view_only()})


@app.get("/api/media")
@login_required
def list_media():
    user = current_user()
    names = social.visible_names(user)
    paths = [p for p in UPLOAD_DIR.iterdir()
             if p.is_file() and allowed(p.name) and (user["role"] == "admin" or p.name in names)]
    paths.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    return jsonify({"files": [p.name for p in paths]})


@app.post("/api/upload")
@login_required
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
    social.sql("DELETE FROM files WHERE filename = %s", (name,))
    social.sql("INSERT INTO files (filename, owner_id) VALUES (%s, %s)", (name, current_user()["id"]))
    return jsonify({"saved": name, "url": f"/media/{name}"}), 201


@app.errorhandler(413)
def too_large(_error):
    return jsonify({"error": f"File is over {MAX_MB} MB"}), 413


@app.get("/media/<path:filename>")
@login_required
def media(filename):
    if not social.can_see(filename, current_user()):
        abort(404)
    return send_from_directory(UPLOAD_DIR, filename)