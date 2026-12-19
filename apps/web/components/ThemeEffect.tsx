"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useSettings } from "@/lib/settings";

/** Applies the persisted theme to <html data-theme> — a leaf component so its
 * re-renders (on settings change) never touch the rest of the app's tree. */
export function ThemeEffect() {
  const path = usePathname();
  const { settings } = useSettings();
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);
  useEffect(() => {
    if (path !== "/") {
      try {
        const edition = sessionStorage.getItem("ur:reading-theme");
        document.documentElement.dataset.exhibit = edition || "treasury";
      } catch {
        document.documentElement.dataset.exhibit = "treasury";
      }
    }
  }, [path]);
  return null;
}
