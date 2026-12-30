

@bp.get("/api/posts")
@login_required
def posts():
    from app import UPLOAD_DIR
    user, tab = current_user(), request.args.get("tab", "feed")
    admin = user["role"] == "admin"
    if tab == "all" and not admin:
        abort(403)
    visible = visible_names(user)
    rows = sql("SELECT f.filename, f.caption, f.owner_id, u.username, "
               "(f.visibility = 'shared' OR EXISTS "
               "(SELECT 1 FROM file_shares s WHERE s.file_id = f.id)) AS posted "
               "FROM files f JOIN users u ON u.id = f.owner_id ORDER BY f.created_at DESC, f.id DESC")

    def wanted(r):
        if tab == "mine":
            return r["owner_id"] == user["id"]
        if tab == "all":
            return True
        return r["posted"] and (admin or r["filename"] in visible)

    return jsonify({"admin": admin, "posts": [
        r for r in rows if wanted(r) and (UPLOAD_DIR / r["filename"]).is_file()]})


@bp.post("/api/files/<name>/caption")
@login_required
def caption(name):
    row, _, can_change = file_row(name)
    if not can_change:
        abort(403)
    text = str((request.get_json(silent=True) or {}).get("caption", "")).strip()[:500]
    sql("UPDATE files SET caption = %s WHERE id = %s", (text, row["id"]))
    return jsonify({"ok": True})
