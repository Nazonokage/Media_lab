import { useEffect, useRef, useState } from "react";

// Fades and rises the first time it scrolls into view
export default function Reveal({ as: Tag = "li", delay = 0, children }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShown(true);
        observer.disconnect();
      }
    }, { threshold: 0.1 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag ref={ref} className={shown ? "reveal shown" : "reveal"} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </Tag>
  );
}