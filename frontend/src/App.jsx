import { useEffect, useState } from "react";

const VIDEO_EXTS = [".mp4", ".webm", ".mov"];
const MAX_MB = 95;

export default function App() {
  const [files, setFiles] = useState([]);
  const [canUpload, setCanUpload] = useState(false);
  const [progress, setProgress] = useState(null); // null = not uploading
  const [status, setStatus] = useState("");

  async function load() {
    try {
      const health = await (await fetch("/api/health")).json();
      const media = await (await fetch("/api/media")).json();
      setCanUpload(health.can_upload);
      setFiles(media.files);
    } catch {
      setStatus("Cannot reach the server");
    }
  }

  useEffect(() => {
    load();
  }, []);

  function upload(e) {
    const file = e.target.files[0];
    e.target.value = ""; // lets you pick the same file again
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) {
      setStatus(`File is over ${MAX_MB} MB`);
      return;
    }

    const form = new FormData();
    form.append("file", file);

    // XMLHttpRequest instead of fetch, because it reports upload progress
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      setProgress(null);
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // error pages from a proxy are not JSON
      }
      if (xhr.status === 201) {
        setStatus(`Uploaded ${data.saved}`);
        load();
      } else {
        setStatus(data.error || `Upload failed (${xhr.status})`);
      }
    };
    xhr.onerror = () => {
      setProgress(null);
      setStatus("Upload failed: network error");
    };
    setStatus("");
    setProgress(0);
    xhr.send(form);
  }

  return (
    <main>
      <h1>Media Lab</h1>

      {canUpload && (
        <label className="upload">
          {progress === null ? "Upload photo or video" : `Uploading ${progress}%`}
          <input type="file" accept="image/*,video/*" onChange={upload} disabled={progress !== null} hidden />
        </label>
      )}
      {progress !== null && <progress value={progress} max="100" />}
      {status && <p>{status}</p>}

      <section className="grid">
        {files.map((name) => {
          const isVideo = VIDEO_EXTS.some((ext) => name.toLowerCase().endsWith(ext));
          const url = `/media/${encodeURIComponent(name)}`;
          return (
            <article key={name}>
              {isVideo ? (
                <video src={`${url}#t=0.1`} controls playsInline preload="metadata" />
              ) : (
                <img src={url} alt={name} loading="lazy" />
              )}
              <small>{name}</small>
            </article>
          );
        })}
      </section>
    </main>
  );
}