import { useEffect, useState } from "react";

const send = (url, method, body) =>
  fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function FilePanel({ name }) {
  const base = `/api/files/${encodeURIComponent(name)}`;
  const [info, setInfo] = useState(null);
  const [text, setText] = useState("");

  const load = () => fetch(base).then((r) => (r.ok ? r.json() : null)).then(setInfo);
  useEffect(() => { load(); }, [name]);
  if (!info) return null;

  const picked = info.people.filter((p) => p.picked).map((p) => p.id);

  async function save(mode, users) {
    setInfo({ ...info, mode, people: info.people.map((p) => ({ ...p, picked: users.includes(p.id) })) });
    await send(`${base}/access`, "POST", { mode, users });
  }

  async function comment(e) {
    e.preventDefault();
    const res = await send(`${base}/comments`, "POST", { body: text });
    if (res.ok) { setText(""); load(); }
  }

  return (
    <div className="panel">
      {info.can_change && (
        <>
          <label>Who can see this{" "}
            <select value={info.mode} onChange={(e) => save(e.target.value, picked)}>
              <option value="private">Only me</option>
              <option value="people">Chosen people</option>
              <option value="shared">Everyone</option>
            </select>
          </label>
          {info.mode === "people" && info.people.map((p) => (
            <label key={p.id}>
              <input type="checkbox" checked={!!p.picked}
                onChange={() => save("people", p.picked ? picked.filter((id) => id !== p.id) : [...picked, p.id])} />
              {" "}{p.username}
            </label>
          ))}
        </>
      )}
      {info.comments.map((c) => (
        <p key={c.id}>
          <b>{c.username}</b> {c.body}
          {c.can_delete && (
            <button onClick={() => send(`/api/comments/${c.id}`, "DELETE").then(load)}>Delete</button>
          )}
        </p>
      ))}
      {info.can_comment && (
        <form onSubmit={comment}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500}
            placeholder="Add a comment" required />
          <button>Post</button>
        </form>
      )}
    </div>
  );
}
