import re
from functools import wraps

import pymysql
from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

import db

bp = Blueprint("auth", __name__)


def view_only():
    return request.headers.get("X-View-Only") == "1"


def query(sql, args):
    with db.connect() as connection, connection.cursor() as cursor:
        cursor.execute(sql, args)
        return cursor.fetchone()


def current_user():
    if "user_id" not in session:
        return None
    return query("SELECT id, username, role FROM users WHERE id = %s", (session["user_id"],))


def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        if not current_user():
            return jsonify({"error": "Log in first"}), 401
        return view(*args, **kwargs)
    return wrapper


def credentials():
    data = request.get_json(silent=True) or {}
    return str(data.get("username", "")).strip(), str(data.get("password", ""))


def check_login(username, password):
    user = query("SELECT id, password_hash FROM users WHERE username = %s", (username,))
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Wrong username or password"}), 401
    session.clear()
    session["user_id"] = user["id"]
    return jsonify({"ok": True})


@bp.post("/api/register")
def register():
    if view_only():
        return jsonify({"error": "Sign up is only available on the home network"}), 403
    username, password = credentials()
    if not re.fullmatch(r"[A-Za-z0-9_]{3,30}", username):
        return jsonify({"error": "Username: 3-30 letters, numbers or _"}), 400
    if len(password) < 8:
        return jsonify({"error": "Password needs at least 8 characters"}), 400
    try:
        query("INSERT INTO users (username, password_hash) VALUES (%s, %s)",
              (username, generate_password_hash(password)))
    except pymysql.err.IntegrityError:
        return jsonify({"error": "That username is taken"}), 409
    return check_login(username, password)


@bp.post("/api/login")
def login():
    return check_login(*credentials())


@bp.post("/api/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})


@bp.get("/api/me")
def me():
    return jsonify({"user": current_user(), "can_register": not view_only()})