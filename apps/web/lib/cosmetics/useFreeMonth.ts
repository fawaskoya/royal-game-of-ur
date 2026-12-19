"use client";
import { useEffect, useState } from "react";
import { freeMonth, START, END } from "./promotion";

export function useFreeMonth() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    function sync() {
      clearTimeout(timer);
      const now = Date.now();
      setActive(freeMonth(now));
      const next = now < START ? START : END;
      // The campaign is longer than a browser's maximum timeout.
      if (now < next) timer = window.setTimeout(sync, Math.min(next - now, 86400000));
    }
    sync();
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return active;
}
