import { useEffect, useRef } from "react";

/**
 * Back closes what is open instead of leaving Shutter. While something is open, one extra step waits in the
 * browser's history; Back uses it up, and it is put back if there is still something to close.
 */
export function useBack(open: boolean, back: () => void) {
  const waiting = useRef(false);
  const now = useRef({ open, back });

  useEffect(() => {
    now.current = { open, back };
    if (!open || waiting.current) return;
    waiting.current = true;
    window.history.pushState(null, "");
  });

  useEffect(() => {
    const pop = () => {
      waiting.current = false;
      if (now.current.open) now.current.back();
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
}
