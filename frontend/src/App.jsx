import { useEffect, useRef, useState } from "react";
import Reveal from "./Reveal.jsx";
import Hero from "./Hero.jsx";

const MAX_MB = 95;
const isVideo = (name) => /\.(mp4|webm|mov)$/i.test(name);
const isGif = (name) => /\.gif$/i.test(name);
const mediaUrl = (name) => `/media/${encodeURIComponent(name)}`;
const GROUPS = [
  ["Videos", isVideo],
  ["Photos", (name) => !isVideo(name) && !isGif(name)],
  ["GIFs", isGif],
];
const STEPS = [
  ["Your phone", "You pick a file and the browser sends it."],
  ["Nginx", "The front door. It checks your password and passes uploads on."],
  ["Gunicorn and Flask", "They check the file type and give it a safe name."],
  ["Disk", "The file is saved, and Nginx serves it back to the gallery."],
];

function Thumb({ name }) {
  return isVideo(name) ? (
    <video src={`${mediaUrl(name)}#t=1`} preload="metadata" muted playsInline />
  ) : (
    <img src={mediaUrl(name)} alt="" loading="lazy" />
  );
}

// Writes scroll progress (0 to 1) into the CSS variable --p
function useScrollProgress(measure) {
  const ref = useRef(null);
  useEffect(() => {
    const update = () => {
      const p = measure(ref.current.getBoundingClientRect(), window.innerHeight);
      ref.current.style.setProperty("--p", Math.min(1, Math.max(0, p)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return ref;
}

export default function App() {
  const [files, setFiles] = useState(null); // null = still loading
  const [canUpload, setCanUpload] = useState(false);
  const [progress, setProgress] = useState(null); // null = not uploading
  const [notice, setNotice] = useState(null);
  const [selected, setSelected] = useState(null);
  const [newest, setNewest] = useState(null);
  const input = useRef(null);
  const viewer = useRef(null);
  const path = useScrollProgress((box, screen) => (screen * 0.7 - box.top) / box.height);

  async function load() {
    try {
      const [health, media] = await Promise.all(
        ["/api/health", "/api/media"].map(async (url) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(res.status);
          return res.json();
        })
      );
      setCanUpload(health.can_upload);
      setFiles(media.files);
    } catch {
      setNotice({ text: "Can't reach the server. Reload to try again.", error: true });
    }
  }

  useEffect(() => {
    load();
  }, []);

  // success messages stay 2.5s, then animate out; errors stay
  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = setTimeout(
      () => setNotice(notice.leaving ? null : { ...notice, leaving: true }),
      notice.leaving ? 200 : 2500
    );
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (selected) viewer.current.showModal();
  }, [selected]);

  // jump to the file that was just uploaded
  useEffect(() => {
    if (newest) document.querySelector(".tile.new")?.scrollIntoView({ block: "center" });
  }, [newest]);

  // wait for the closing animation before really closing
  function closeViewer() {
    viewer.current.classList.add("closing");
    setTimeout(() => viewer.current?.close(), 200);
  }

  function upload(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const fail = (text) => setNotice({ text, error: true });
    if (file.size > MAX_MB * 1024 * 1024) return fail(`That file is over ${MAX_MB} MB.`);

    const form = new FormData();
    form.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = async () => {
      if (xhr.status !== 201) return fail(`Upload failed (${xhr.status}).`);
      const { saved } = JSON.parse(xhr.responseText);
      setNotice({ text: "Uploaded" });
      await load();
      setNewest(saved);
    };
    xhr.onerror = () => fail("Upload failed. Check your connection.");
    xhr.onloadend = () => setProgress(null);
    setNotice(null);
    setProgress(0);
    xhr.send(form);
  }

  return (
    <>
      <header className="bar top">
        <a href="#home">Media Lab</a>
        <a href="#gallery">{files ? `${files.length} items` : "Gallery"}</a>
      </header>

      <Hero files={files} />

      <main id="gallery">
        {files?.length === 0 && <p className="empty">Nothing here yet. Upload a photo or video.</p>}
        {GROUPS.map(([title, belongs]) => {
          const group = files?.filter(belongs) ?? [];
          if (group.length === 0) return null;
          return (
            <section key={title}>
              <h2>{title} <span>{group.length}</span></h2>
              <ul className="grid">
                {group.map((name, i) => (
                  <Reveal key={name} delay={(i % 3) * 60}>
                    <button
                      className={name === newest ? "tile new" : "tile"}
                      onClick={() => setSelected(name)}
                      aria-label={`Open ${name}`}
                    >
                      <Thumb name={name} />
                      {isVideo(name) && <span className="badge">▶</span>}
                    </button>
                  </Reveal>
                ))}
              </ul>
            </section>
          );
        })}
      </main>

      <section className="path" ref={path}>
        <h2>Where an upload goes on the server</h2>
        <ol>
          {STEPS.map(([title, text]) => (
            <li key={title}><h3>{title}</h3><p>{text}</p></li>
          ))}
        </ol>
      </section>

      {notice && (
        <p className={`notice${notice.error ? " error" : ""}${notice.leaving ? " leaving" : ""}`} role="status">
          {notice.text}
        </p>
      )}

      {canUpload && (
        <footer className="bar bottom">
          <button className="upload" onClick={() => input.current.click()} disabled={progress !== null}>
            <span className="fill" style={{ transform: `scaleX(${(progress ?? 0) / 100})` }} />
            <span className="label">{progress === null ? "Upload" : `Uploading ${progress}%`}</span>
          </button>
          <input ref={input} type="file" accept="image/*,video/*" onChange={upload} hidden />
        </footer>
      )}

      {selected && (
        <dialog
          ref={viewer}
          className="viewer"
          onClose={() => setSelected(null)}
          onCancel={(e) => { e.preventDefault(); closeViewer(); }}
        >
          <div className="viewer-head">
            <span>{selected}</span>
            <button onClick={closeViewer}>Close</button>
          </div>
          {isVideo(selected) ? (
            <video src={mediaUrl(selected)} controls autoPlay playsInline />
          ) : (
            <img src={mediaUrl(selected)} alt={selected} />
          )}
        </dialog>
      )}
    </>
  );
}