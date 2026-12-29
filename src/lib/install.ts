import { useEffect, useState } from "react";

/** Chrome's own offer to put a page on the home screen. It fires once, soon after the page opens. */
type Offer = Event & { prompt: () => Promise<unknown> };

/** "ask": the browser can do it on a tap. "apple": on an iPhone or iPad the owner does it from the Share menu. */
export type Install = { how: "" | "ask" | "apple"; ask: () => void };

const isApple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** Whether Shutter can still go on this device's home screen, and how. */
export function useInstall(): Install {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [apple, setApple] = useState(false);

  useEffect(() => {
    setApple(isApple() && !isInstalled());
    const keep = (e: Event) => {
      // Kept for the button under My week, so no banner covers the shop.
      e.preventDefault();
      setOffer(e as Offer);
    };
    const done = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  return {
    how: offer ? "ask" : apple ? "apple" : "",
    ask: () => {
      // An offer can be used once, whatever the owner answers.
      void offer?.prompt().catch(() => undefined);
      setOffer(null);
    },
  };
}
