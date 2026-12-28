import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// how far each card travels, in screen heights: bigger = nearer
const DEPTHS = [0.9, 0.55, 0.3, 0.45, 0.8, 0.25];

export default function Hero({ files }) {
  const root = useRef(null);
  const shown = files?.slice(0, 6) ?? [];
  const key = shown.join("|");

  useEffect(() => {
    const mm = gsap.matchMedia(root);
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const timeline = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: root.current, start: "top top", end: "bottom bottom",
          scrub: 0.6, invalidateOnRefresh: true,
        },
      });
      gsap.utils.toArray(".px-card").forEach((card, i) => {
        timeline.to(card, { y: () => -window.innerHeight * DEPTHS[i] }, 0);
      });
      timeline.to(".px-title", { y: () => window.innerHeight * 0.15, opacity: 0 }, 0);
    });
    return () => mm.revert();
  }, [key]);

  return (
    <section className="px" id="home" ref={root}>
      <div className="px-stage">
        {shown.map((name) => {
          const url = `/media/${encodeURIComponent(name)}`;
          return (
            <div className="px-card" key={name} aria-hidden="true">
              {/\.(mp4|webm|mov)$/i.test(name) ? (
                <video src={`${url}#t=1`} preload="metadata" muted playsInline />
              ) : (
                <img src={url} alt="" />
              )}
            </div>
          );
        })}
        <div className="px-title">
          <h1>Your clips, on your own server.</h1>
          <a className="cta" href="#gallery">See your files</a>
        </div>
      </div>
    </section>
  );
}