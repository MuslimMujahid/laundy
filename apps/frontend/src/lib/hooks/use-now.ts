import { useEffect, useState } from "react";
import { readMoment, type Moment } from "@/lib/utils/moment";

const TICK_MS = 5000;

/** The current moment. Also catches up as soon as the page is seen again. */
export function useNow(): Moment {
  const [now, setNow] = useState(readMoment);

  useEffect(() => {
    const tick = () => setNow(readMoment());
    const timer = window.setInterval(tick, TICK_MS);

    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, []);

  return now;
}
