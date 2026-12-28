import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export default function useHeroFan(cardNames) {
  const ref = useRef(null);
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const cards = ref.current.querySelectorAll(".card");
      if (!cards.length) return;
      const moves = [
        [{ scale: 1 }, { scale: 1.15 }],
        [{ xPercent: 0, rotation: -4 }, { xPercent: -65, rotation: -14 }],
        [{ xPercent: 0, rotation: 4 }, { xPercent: 65, rotation: 14 }],
      ];
      const timeline = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: ref.current, start: "top top", end: "bottom bottom", scrub: 0.8 },
      });
      cards.forEach((card, i) => timeline.fromTo(card, ...moves[i], 0));
    });
    return () => mm.revert();
  }, [cardNames]);
  return ref;
}