import { useEffect, useRef, useState } from "react";

// Shows its children with a fade-and-rise the first time they scroll into view
export default function Reveal({ delay = 0, children }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect(); // animate only once
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <li ref={ref} className={shown ? "reveal shown" : "reveal"} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </li>
  );
}