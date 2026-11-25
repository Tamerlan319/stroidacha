import { useEffect, useState, type RefObject } from "react";

export function useNearViewport(
  ref: RefObject<Element | null>,
  initiallyVisible = false,
) {
  const [hasApproached, setHasApproached] = useState(false);
  const ready = initiallyVisible || hasApproached;

  useEffect(() => {
    if (ready || !ref.current) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setHasApproached(true);
        observer.disconnect();
      }
    }, { rootMargin: "120px 0px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ready, ref]);

  return ready;
}
