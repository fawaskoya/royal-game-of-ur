"use client";
import { useFreeMonth } from "@/lib/cosmetics/useFreeMonth";
import { OFFER } from "@/lib/cosmetics/promotion";
import { useEffect, useState } from "react";
import { useSettings } from "@/lib/settings";
import { startScore } from "@/lib/sound";
import { fetchEntitlements, ALL_PAID_SKUS } from "@/lib/cosmetics";
import { trackTable } from "@/lib/analytics";
import { Modal } from "./ui/Modal";
export const exhibits = [
  ["treasury", "Royal Treasury", "Lapis and shell", "Free"],
  ["classic", "Classic Remastered", "Walnut and ivory", "Free"],
  ["moon", "Moon Garden", "Moonstone and turquoise", "Premium"],
  ["lion", "Lion Gate", "Bronze and carnelian", "Premium"],
  ["kingdom", "Kingdom of Ur", "Blue hour on the Euphrates", "Signature"],
] as const;
const dev = process.env.NODE_ENV === "development";
const key = "ur:exhibit:1";
export function useExhibit(playing: boolean) {
  const [current, setCurrent] = useState("treasury");
  const [preview, setPreview] = useState<string>();
  const [audio, setAudio] = useState({ music: false, ambience: false });
  const { settings, update } = useSettings();
  const promo = useFreeMonth();
  const [owned, setUnlocked] = useState(dev);
  const unlocked = owned || promo;
  useEffect(() => {
    if (dev) return;
    let generation = 0;
    function refresh() {
      const token = ++generation;
      void fetchEntitlements().then((ids) => {
        if (token === generation)
          setUnlocked(ALL_PAID_SKUS.length > 0 && ALL_PAID_SKUS.every((id) => ids.includes(id)));
      });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      generation++;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const equipped =
    unlocked || exhibits.some(([id, , , tier]) => id === current && tier === "Free") ? current : "treasury";
  const scene = playing ? equipped : (preview ?? equipped);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved && exhibits.some(([id]) => id === saved)) setCurrent(saved);
      const a = JSON.parse(localStorage.getItem(key + ":audio") ?? "{}");
      setAudio({ music: a.music === true, ambience: a.ambience === true });
    } catch {}
  }, []);
  useEffect(() => {
    if (playing) setPreview(undefined);
    try {
      sessionStorage.setItem("ur:reading-theme", equipped);
    } catch {
      // Reading pages fall back to the default palette when storage is disabled.
    }
    document.documentElement.dataset.exhibit = scene;
    document.documentElement.dataset.quiet = String(settings.motion === "reduced");
  }, [scene, equipped, playing, settings.motion]);
  useEffect(() => startScore(scene, audio), [scene, audio]);
  function select(id: string) {
    const entry = exhibits.find((e) => e[0] === id);
    if (!entry) return;
    trackTable(entry[0], entry[3] !== "Free" && !unlocked);
    if (entry[3] !== "Free" && !unlocked) {
      setPreview(id === preview ? undefined : id);
      return;
    }
    setPreview(undefined);
    setCurrent(id);
    try {
      localStorage.setItem(key, id);
    } catch {}
  }
  function toggle(k: keyof typeof audio) {
    const next = { ...audio, [k]: !audio[k] };
    setAudio(next);
    try {
      localStorage.setItem(key + ":audio", JSON.stringify(next));
    } catch {}
  }
  return { promo, unlocked, scene, select, preview, audio, toggle, settings, update };
}
export function ExhibitPicker({ gallery }: { gallery: ReturnType<typeof useExhibit> }) {
  const [open, setOpen] = useState(false);
  const { scene, select, preview, audio, toggle, settings, update } = gallery;
  return (
    <section className="collections" aria-label="Board collection">
      <div className="collection-title">
        <span>Board collection</span>
        <button onClick={() => setOpen(true)}>Sound & motion</button>
      </div>
      <div className="swatches">
        {exhibits.map(([id, name, material, tier]) => (
          <button key={id} title={material} aria-pressed={scene === id} onClick={() => select(id)}>
            <i data-finish={id} />
            <span>
              {name}
              <small>
                {tier}
                {tier !== "Free" && (gallery.promo ? " · Free" : dev ? " · Test" : gallery.unlocked ? " · Owned" : " · Preview")}
              </small>
            </span>
          </button>
        ))}
      </div>
      {gallery.promo && <p className="mt-2 text-sm text-[var(--ink-dim)]">{OFFER}</p>}
      {preview && (
        <p role="status">
          Preview only. Your equipped board will be used for play.{" "}
          <button onClick={() => select(preview)}>Close preview</button>
        </p>
      )}
      <Modal
        open={open}
        title="Sound & motion"
        scrollBody
        onClose={() => setOpen(false)}
        actions={
          <button className="btn btn-primary rounded-lg px-5 py-2" onClick={() => setOpen(false)}>
            Done
          </button>
        }
      >
        <div className="mix">
          {(
            [
              ["Effects", settings.sound, () => update({ sound: !settings.sound })],
              ["Music", audio.music, () => toggle("music")],
              ["Ambience", audio.ambience, () => toggle("ambience")],
              [
                "Reduce motion",
                settings.motion === "reduced",
                () => update({ motion: settings.motion === "reduced" ? "system" : "reduced" }),
              ],
            ] as const
          ).map(([label, enabled, fn]) => (
            <button key={label} onClick={fn} aria-pressed={enabled}>
              {label}
              <span>{enabled ? "On" : "Off"}</span>
            </button>
          ))}
        </div>
      </Modal>
    </section>
  );
}
