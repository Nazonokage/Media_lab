import { useEffect, useRef, useState } from "react";
import Reveal from "./Reveal.jsx";
import Hero from "./Hero.jsx";
import Timeline from "./Timeline.jsx";
import FilePanel from "./FilePanel.jsx";

const MAX_MB = 95;
const isVideo = (name) => /\.(mp4|webm|mov)$/i.test(name);
const isGif = (name) => /\.gif$/i.test(name);
const mediaUrl = (name) => `/media/${encodeURIComponent(name)}`;
const GROUPS = [
  ["Videos", isVideo],
  ["Photos", (name) => !isVideo(name) && !isGif(name)],
  ["GIFs", isGif],
];

export default function App() {
  const [files, setFiles] = useState(null);
  const [canUpload, setCanUpload] = useState(false);
  const [progress, setProgress] = useState(null);
  const [notice, setNotice] = useState(null);
  const [selected, setSelected] = useState(null);
  const [newest, setNewest] = useState(null);
  const input = useRef(null);
  const viewer = useRef(null);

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

  useEffect(() => {
    if (newest) document.querySelector(".tile.new")?.scrollIntoView({ block: "center" });
  }, [newest]);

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
              <Reveal as="h2">{title} <span>{group.length}</span></Reveal>
              <ul className="grid">
                {group.map((name, i) => (
                  <Reveal key={name} delay={(i % 3) * 60}>
                    <button
                      className={name === newest ? "tile new" : "tile"}
                      onClick={() => setSelected(name)}
                      aria-label={`Open ${name}`}
                    >
                      {isVideo(name) ? (
                        <>
                          <video src={`${mediaUrl(name)}#t=1`} preload="metadata" muted playsInline />
                          <span className="badge">▶</span>
                        </>
                      ) : (
                        <img src={mediaUrl(name)} alt="" loading="lazy" />
                      )}
                    </button>
                  </Reveal>
                ))}
              </ul>
            </section>
          );
        })}
      </main>

      <Timeline />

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
          <FilePanel key={selected} name={selected} />
        </dialog>
      )}
    </>
  );
}