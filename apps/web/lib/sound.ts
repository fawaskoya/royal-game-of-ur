"use client";

/**
 * Short synthesized sound effects — no audio assets, generated on the fly
 * with WebAudio so there is nothing to source, license, or download. Gated
 * by `settings.sound`, checked fresh on every call (no subscription needed).
 * Every entry point is wrapped: a missing/blocked AudioContext (autoplay
 * policy, unsupported browser) degrades to silence, never an error.
 */
import { loadSettings } from "./settings";

let ctx: AudioContext | null | undefined;

function getContext(): AudioContext | null {
  if (ctx !== undefined) return ctx;
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    ctx = Ctor ? new Ctor() : null;
  } catch {
    ctx = null;
  }
  return ctx;
}

/** A single tone with a short attack/decay envelope so it reads as a "note", not a buzz. */
function tone(
  audio: AudioContext,
  {
    freq,
    start,
    duration,
    type = "sine",
    peak = 0.2,
  }: { freq: number; start: number; duration: number; type?: OscillatorType; peak?: number },
): void {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** A short burst of filtered noise — reads as a physical rattle/knock rather than a synth tone. */
function noiseBurst(
  audio: AudioContext,
  { start, duration, peak = 0.18, freq = 1200 }: { start: number; duration: number; peak?: number; freq?: number },
): void {
  const frames = Math.max(1, Math.floor(audio.sampleRate * duration));
  const buffer = audio.createBuffer(1, frames, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 0.9;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(peak, start);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(start);
  source.stop(start + duration + 0.02);
}

function play(build: (audio: AudioContext, now: number) => void): void {
  if (!loadSettings().sound) return;
  try {
    const audio = getContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume();
    build(audio, audio.currentTime);
  } catch {
    /* never let a sound glitch interrupt play */
  }
}

export const sfx = {
  /** Dice rattle: three quick filtered-noise knocks. */
  roll(): void {
    play((audio, now) => {
      noiseBurst(audio, { start: now, duration: 0.07, freq: 1400 });
      noiseBurst(audio, { start: now + 0.06, duration: 0.07, freq: 1100 });
      noiseBurst(audio, { start: now + 0.12, duration: 0.09, freq: 900, peak: 0.22 });
    });
  },
  /** A soft, low tap — a piece settling on a square. */
  move(): void {
    play((audio, now) => {
      const table = document.documentElement.dataset.exhibit ?? "treasury";
      const pitch: Record<string, number> = { treasury: 315, classic: 220, lion: 173, moon: 480, kingdom: 370 };
      const freq = pitch[table] ?? 260;
      tone(audio, { freq, start: now, duration: 0.105, type: "sine", peak: 0.14 });
      tone(audio, {
        freq: freq * 2.6,
        start: now + 0.005,
        duration: table === "moon" ? 0.23 : 0.06,
        type: "triangle",
        peak: 0.045,
      });
    });
  },
  /** A sharper tone with a quick downward pitch bend — a piece is sent home. */
  capture(): void {
    play((audio, now) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
      osc.connect(gain).connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    });
  },
  /** Bright ascending two-note chime — landed on a rosette, roll again. */
  rosette(): void {
    play((audio, now) => {
      tone(audio, { freq: 523.25, start: now, duration: 0.14, type: "sine", peak: 0.18 });
      tone(audio, { freq: 783.99, start: now + 0.1, duration: 0.18, type: "sine", peak: 0.2 });
    });
  },
  /** Three-note ascending arpeggio — game won. */
  win(): void {
    play((audio, now) => {
      tone(audio, { freq: 523.25, start: now, duration: 0.16, type: "triangle", peak: 0.2 });
      tone(audio, { freq: 659.25, start: now + 0.12, duration: 0.16, type: "triangle", peak: 0.2 });
      tone(audio, { freq: 783.99, start: now + 0.24, duration: 0.3, type: "triangle", peak: 0.22 });
    });
  },
};

// Original plucked sequence with a slowly changing filtered wind bed.
export function startScore(scene: string, mix: { music: boolean; ambience: boolean }) {
  if (!mix.music && !mix.ambience) return;
  const audio = getContext();
  if (!audio) return;
  const bus = audio.createGain();
  bus.connect(audio.destination);
  let step = 0;
  const root = { moon: 146.83, kingdom: 110, lion: 98, classic: 130.81 }[scene] ?? 123.47;
  const scale = [0, 7, 12, 15, 14, 7, 5, 3, 0, 7, 17, 15, 12, 10, 7, 5];
  const wake = () => {
    if (audio.state === "suspended") void audio.resume().catch(() => {});
  };
  const volume = () => bus.gain.setTargetAtTime(document.hidden ? 0 : 1, audio.currentTime, 0.08);
  volume();
  document.addEventListener("visibilitychange", volume);
  window.addEventListener("pointerdown", wake);
  window.addEventListener("keydown", wake);
  let wind: AudioBufferSourceNode | undefined;
  if (mix.ambience) {
    wind = audio.createBufferSource();
    wind.buffer = audio.createBuffer(1, audio.sampleRate * 5, audio.sampleRate);
    const data = wind.buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() - 0.5) * 0.14;
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = root * 4;
    wind.loop = true;
    wind.connect(filter).connect(bus);
    wind.start();
  }
  function beat() {
    if (!audio || document.hidden || audio.state !== "running" || !mix.music) return;
    const now = audio.currentTime;
    const f = root * 2 ** (scale[step % scale.length]! / 12);
    for (const [freq, amp] of [
      [f, 0.046],
      [f * 2, 0.018],
      [f * 3, 0.007],
    ] as const) {
      const osc = audio.createOscillator(),
        gain = audio.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
      osc.connect(gain).connect(bus);
      osc.start();
      osc.stop(now + 3);
    }
    step++;
  }
  wake();
  beat();
  const timer = window.setInterval(beat, scene === "moon" ? 1350 : 1050);
  return () => {
    clearInterval(timer);
    wind?.stop();
    bus.disconnect();
    window.removeEventListener("pointerdown", wake);
    window.removeEventListener("keydown", wake);
    document.removeEventListener("visibilitychange", volume);
  };
}
