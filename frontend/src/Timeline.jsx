import { useEffect, useRef } from "react";

const STEPS = [
  ["Your phone", "You pick a file and the browser sends it."],
  ["Nginx", "The front door. It checks your password and passes uploads on."],
  ["Gunicorn and Flask", "They check the file type and give it a safe name."],
  ["Disk", "The file is saved, and Nginx serves it back to the gallery."],
];

export default function Timeline() {
  const list = useRef(null);

  useEffect(() => {
    const update = () => {
      const anchor = window.innerHeight * 0.7;
      const box = list.current.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (anchor - box.top) / box.height));
      list.current.style.setProperty("--p", p);
      // light up each step as the line reaches it
      for (const step of list.current.children) {
        step.classList.toggle("reached", step.getBoundingClientRect().top < anchor);
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <section className="path">
      <h2>Where an upload goes on the server</h2>
      <ol ref={list}>
        {STEPS.map(([title, text]) => (
          <li key={title}><h3>{title}</h3><p>{text}</p></li>
        ))}
      </ol>
    </section>
  );
}