import { useEffect, useState } from "react";
import App from "./App.jsx";

export default function Gate() {
  const [me, setMe] = useState(null);
  const [mode, setMode] = useState("login");
  const [error, setError] = useState("");

  const load = () =>
    fetch("/api/me").then((r) => r.json()).then(setMe)
      .catch(() => setError("Can't reach the server. Is Gunicorn running?"));

  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    setError("");
    const res = await fetch(`/api/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
    });
    if (res.ok) return load();
    const data = await res.json().catch(() => ({}));
    setError(data.error || "Something went wrong");
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    load();
  }

  if (!me) return <p className="auth">{error || "Loading…"}</p>;

  if (me.user) {
    return (
      <>
        <button className="account" onClick={logout}>Log out {me.user.username}</button>
        <App />
      </>
    );
  }

  const title = mode === "login" ? "Log in" : "Create account";
  return (
    <form className="auth" onSubmit={submit}>
      <h1>Media Lab</h1>
      <input name="username" placeholder="Username" autoComplete="username" required />
      <input name="password" type="password" placeholder="Password" required
        autoComplete={mode === "login" ? "current-password" : "new-password"} />
      {error && <p role="alert">{error}</p>}
      <button>{title}</button>
      {me.can_register && (
        <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
          {mode === "login" ? "New here? Register" : "Have an account? Log in"}
        </button>
      )}
    </form>
  );
}
