from flask import Blueprint, abort, jsonify, request

import db
from auth import current_user, login_required, view_only

bp = Blueprint("social", __name__)


def sql(statement, args=()):
    with db.connect() as connection, connection.cursor() as cursor:
        cursor.execute(statement, args)
        return cursor.fetchall()


def visible_names(user):
    rows = sql("SELECT f.filename FROM files f "
               "LEFT JOIN file_shares s ON s.file_id = f.id AND s.user_id = %s "
               "WHERE f.owner_id = %s OR f.visibility = 'shared' OR s.user_id IS NOT NULL",
               (user["id"], user["id"]))
    return {row["filename"] for row in rows}


def can_see(name, user):
    return user["role"] == "admin" or name in visible_names(user)


def file_row(name):
    user = current_user()
    if not can_see(name, user):
        abort(404)
    rows = sql("SELECT * FROM files WHERE filename = %s", (name,))
    if not rows:  # an old file with no record yet (only an admin gets here)
        from app import UPLOAD_DIR
        if name not in {p.name for p in UPLOAD_DIR.iterdir()}:
            abort(404)
        sql("INSERT IGNORE INTO files (filename, owner_id) VALUES (%s, %s)", (name, user["id"]))
        rows = sql("SELECT * FROM files WHERE filename = %s", (name,))
    row = rows[0]
    owner = user["role"] == "admin" or row["owner_id"] == user["id"]
    return row, user, owner and not view_only()


@bp.get("/api/files/<name>")
@login_required
def details(name):
    row, user, can_change = file_row(name)
    people = sql("SELECT u.id, u.username, s.user_id IS NOT NULL AS picked FROM users u "
                 "LEFT JOIN file_shares s ON s.user_id = u.id AND s.file_id = %s "
                 "WHERE u.id <> %s ORDER BY u.username",
                 (row["id"], row["owner_id"])) if can_change else []
    comments = sql("SELECT c.id, c.user_id, c.body, u.username FROM comments c "
                   "JOIN users u ON u.id = c.user_id WHERE c.file_id = %s ORDER BY c.id", (row["id"],))
    for c in comments:
        c["can_delete"] = not view_only() and (user["role"] == "admin" or c["user_id"] == user["id"])
    mode = row["visibility"]
    if mode == "private" and any(p["picked"] for p in people):
        mode = "people"
    return jsonify({"mode": mode, "can_change": can_change, "can_comment": not view_only(),
                    "people": people, "comments": comments})


@bp.post("/api/files/<name>/access")
@login_required
def access(name):
    row, _, can_change = file_row(name)
    data = request.get_json(silent=True) or {}
    mode = data.get("mode")
    if not can_change:
        abort(403)
    if mode not in ("private", "people", "shared"):
        abort(400)
    sql("UPDATE files SET visibility = %s WHERE id = %s",
        ("shared" if mode == "shared" else "private", row["id"]))
    sql("DELETE FROM file_shares WHERE file_id = %s", (row["id"],))
    if mode == "people":
        for user_id in data.get("users", []):
            sql("INSERT IGNORE INTO file_shares (file_id, user_id) "
                "SELECT %s, id FROM users WHERE id = %s", (row["id"], user_id))
    return jsonify({"ok": True})


@bp.post("/api/files/<name>/comments")
@login_required
def add_comment(name):
    row, user, _ = file_row(name)
    body = str((request.get_json(silent=True) or {}).get("body", "")).strip()
    if view_only():
        abort(403)
    if not 1 <= len(body) <= 500:
        abort(400)
    sql("INSERT INTO comments (file_id, user_id, body) VALUES (%s, %s, %s)", (row["id"], user["id"], body))
    return jsonify({"ok": True}), 201


@bp.delete("/api/comments/<int:comment_id>")
@login_required
def delete_comment(comment_id):
    user = current_user()
    if view_only():
        abort(403)
    sql("DELETE FROM comments WHERE id = %s AND (user_id = %s OR %s)",
        (comment_id, user["id"], user["role"] == "admin"))
    return jsonify({"ok": True})
