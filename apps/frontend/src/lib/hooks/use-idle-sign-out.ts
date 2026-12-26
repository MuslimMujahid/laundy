import { useEffect, useRef, useState } from "react";
import { useReportActivity } from "@/lib/services/api/shop/shop.queries";

/** Shared by every tab, because using one of them counts for all. */
const STORAGE_KEY = "laundy:last-input";
const MINUTE_MS = 60_000;
const CHECK_EVERY_MS = 1000;
const INPUT_EVENTS = ["keydown", "pointerdown", "wheel"] as const;

/** When someone last used a tab, as far as the server was told. */
function readLastReport(): number {
  const stored = Number(localStorage.getItem(STORAGE_KEY));

  // Later than now means that the computer's clock was changed.
  return stored <= Date.now() ? stored : 0;
}

/**
 * Leaves the shop once nobody has used the computer for some time, and warns a
 * minute before. The server ends the session by itself. This tells it about
 * input, and takes the shop's data off the screen in time.
 */
export function useIdleSignOut(
  /** Null where a session doesn't end like this. */
  idleMinutes: number | null,
  onIdle: () => void,
) {
  const { mutate: reportActivity } = useReportActivity();
  const [isWarning, setIsWarning] = useState(false);
  const onIdleRef = useRef(onIdle);

  useEffect(() => {
    onIdleRef.current = onIdle;
  });

  useEffect(() => {
    if (idleMinutes === null) {
      return undefined;
    }

    const idleMs = idleMinutes * MINUTE_MS;
    let lastReport = readLastReport();
    /** Input that the server hasn't been told about. */
    let isUnreported = false;
    /** From then on nothing counts any more. */
    let isOver = false;

    function report() {
      isUnreported = false;
      lastReport = Date.now();
      localStorage.setItem(STORAGE_KEY, String(lastReport));
      reportActivity();
    }

    function check() {
      if (isOver) {
        return;
      }

      lastReport = Math.max(lastReport, readLastReport());

      // The clock was set back, so nobody knows how long ago the report was.
      // The server does, and it can take one more.
      if (lastReport > Date.now()) {
        report();
      }

      const idleFor = Date.now() - lastReport;

      if (isUnreported && idleFor >= MINUTE_MS && idleFor < idleMs) {
        report();
        setIsWarning(false);
      } else if (idleFor >= idleMs) {
        isOver = true;
        onIdleRef.current();
      } else {
        setIsWarning(idleFor >= idleMs - MINUTE_MS);
      }
    }

    // At most once a minute, but the last input is always reported in the end.
    function handleInput() {
      isUnreported = true;
      check();
    }

    // Opening a page is input too.
    if (Date.now() - lastReport >= MINUTE_MS) {
      report();
    } else {
      isUnreported = true;
    }

    const timer = window.setInterval(check, CHECK_EVERY_MS);

    INPUT_EVENTS.forEach((name) =>
      window.addEventListener(name, handleInput, { passive: true }),
    );

    return () => {
      window.clearInterval(timer);

      INPUT_EVENTS.forEach((name) =>
        window.removeEventListener(name, handleInput),
      );
    };
  }, [idleMinutes, reportActivity]);

  return { isWarning };
}
