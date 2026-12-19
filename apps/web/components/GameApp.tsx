"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { DIFFICULTIES, type DifficultyId } from "@ur/ai";
import { importReplay, UrEngineError, type PlayerId, type Replay } from "@ur/engine";
import type { GameMode } from "@/lib/useGame";
import { clearGame, loadGame } from "@/lib/persistence/gameStorage";
import type { SavedGame } from "@/lib/persistence/saveSchema";
import { MotionConfig } from "framer-motion";
import { decodeShare } from "@/lib/share";
import { dateKeyUTC, loadDaily } from "@/lib/daily";
import { loadTutorialProgress } from "@/lib/useTutorial";
import { loadResults } from "@/lib/stats/matchResults";
import { isOnlineConfigured } from "@/lib/multiplayer/supabaseClient";
import { prewarmAuth } from "@/lib/multiplayer/auth";
import { prewarmGameServer } from "@/lib/multiplayer/supabaseTransport";
import { isDonateEnabled } from "@/lib/donate";
import { trackStoreOpen } from "@/lib/analytics";
import { Modal } from "./ui/Modal";
import { ExhibitPicker, useExhibit } from "./Exhibit";
import { SiteHeader } from "./site/SiteHeader";
import { MenuVignette } from "./MenuVignette";

/*
 * Only the menu itself is in the first-load bundle. Everything behind a tap
 * loads on demand: the play screens are prefetched while the browser is idle
 * (see prefetchScreens) so Begin still feels instant; panels load when the
 * menu mounts them.
 */
const loadGameView = () => import("./GameView").then((m) => m.GameView);
const loadTutorialView = () => import("./TutorialView").then((m) => m.TutorialView);
const loadReplayViewer = () => import("./ReplayViewer").then((m) => m.ReplayViewer);
const loadOnlineRoomView = () => import("./OnlineRoomView").then((m) => m.OnlineRoomView);
const loadMatchmakingView = () => import("./MatchmakingView").then((m) => m.MatchmakingView);

/** Same backdrop as the screens, so a not-yet-loaded screen is a blank page, not a flash. */
const ScreenFallback = () => <div className="h-dvh bg-[var(--bg)]" aria-busy="true" />;

const GameView = dynamic(loadGameView, { ssr: false, loading: ScreenFallback });
const TutorialView = dynamic(loadTutorialView, { ssr: false, loading: ScreenFallback });
const ReplayViewer = dynamic(loadReplayViewer, { ssr: false, loading: ScreenFallback });
const OnlineRoomView = dynamic(loadOnlineRoomView, { ssr: false, loading: ScreenFallback });
const MatchmakingView = dynamic(loadMatchmakingView, { ssr: false, loading: ScreenFallback });
const HowToPlay = dynamic(() => import("./HowToPlay").then((m) => m.HowToPlay), { ssr: false });
const SettingsPanel = dynamic(() => import("./SettingsPanel").then((m) => m.SettingsPanel), { ssr: false });
const AtelierPanel = dynamic(() => import("./AtelierPanel").then((m) => m.AtelierPanel), { ssr: false });
const StatsPanel = dynamic(() => import("./StatsPanel").then((m) => m.StatsPanel), { ssr: false });
const LeaderboardPanel = dynamic(() => import("./LeaderboardPanel").then((m) => m.LeaderboardPanel), { ssr: false });
const SupportPanel = dynamic(() => import("./SupportPanel").then((m) => m.SupportPanel), { ssr: false });
const ArchivePanel = dynamic(() => import("./ArchivePanel").then((m) => m.ArchivePanel), { ssr: false });
const DailyChallenge = dynamic(() => import("./DailyChallenge").then((m) => m.DailyChallenge), { ssr: false });
const AchievementsPanel = dynamic(() => import("./AchievementsPanel").then((m) => m.AchievementsPanel), { ssr: false });

let screensPrefetched = false;
/** Warm the play screens' chunks once the page is idle — after first paint, never competing with it. */
function prefetchScreens(): void {
  if (screensPrefetched) return;
  screensPrefetched = true;
  const run = () => {
    void loadGameView();
    void loadTutorialView();
    if (isOnlineConfigured()) {
      void loadMatchmakingView();
      void loadOnlineRoomView();
    }
  };
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1500);
}

type MenuChoice = "ai" | "pvp" | "watch" | "room" | "tutorial" | "match";

function difficultyLabel(id: DifficultyId): string {
  return DIFFICULTIES.find((d) => d.id === id)?.label ?? id;
}

function modeLabel(mode: GameMode): string {
  switch (mode.kind) {
    case "pvp":
      return "Two players";
    case "ai":
      return `You (${mode.human === 0 ? "Light" : "Dark"}) vs ${difficultyLabel(mode.difficulty)}`;
    case "watch":
      return `Watching ${difficultyLabel(mode.light)} vs ${difficultyLabel(mode.dark)}`;
    case "online":
      return `Online vs ${mode.opponent ?? "guest"}`;
  }
}

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "just now";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/* Engraved line icons for the mode cards — stroke-only, brand gold. */
const iconClass = "h-[1.35rem] w-[1.35rem] shrink-0 lg:h-6 lg:w-6";

function IconDie() {
  return (
    <svg
      viewBox="0 0 24 24"
      className={iconClass}
      fill="none"
      stroke="var(--gold)"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 3 L21 20 L3 20 Z" />
      <path d="M12 3 L12 20" opacity="0.5" />
      <circle cx="12" cy="15.5" r="1.4" fill="var(--gold)" stroke="none" />
    </svg>
  );
}

function IconTwoPieces() {
  return (
    <svg viewBox="0 0 24 24" className={iconClass} fill="none" stroke="var(--gold)" strokeWidth="1.5" aria-hidden>
      <circle cx="9" cy="12" r="5.5" />
      <circle cx="16.5" cy="12" r="5.5" opacity="0.55" />
      <circle cx="9" cy="12" r="1.3" fill="var(--gold)" stroke="none" />
    </svg>
  );
}

function IconEye() {
  return (
    <svg
      viewBox="0 0 24 24"
      className={iconClass}
      fill="none"
      stroke="var(--gold)"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2.5 12 C6 6.5 18 6.5 21.5 12 C18 17.5 6 17.5 2.5 12 Z" />
      <circle cx="12" cy="12" r="2.6" />
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg viewBox="0 0 24 24" className={iconClass} fill="none" stroke="var(--gold)" strokeWidth="1.5" aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12 h17 M12 3.5 c3.2 2.6 3.2 14.4 0 17 M12 3.5 c-3.2 2.6 -3.2 14.4 0 17" opacity="0.6" />
    </svg>
  );
}

function IconScroll() {
  return (
    <svg
      viewBox="0 0 24 24"
      className={iconClass}
      fill="none"
      stroke="var(--gold)"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 4.5 h9 a2 2 0 0 1 2 2 v11 a1.5 1.5 0 0 1 -1.5 1.5 H8.5 A1.5 1.5 0 0 1 7 17.5 V4.5 Z" />
      <path d="M7 4.5 A2 2 0 0 0 5 6.5 V18" opacity="0.55" />
      <path d="M10 9 h6 M10 12.5 h6 M10 16 h4" opacity="0.7" />
    </svg>
  );
}

function IconMatch() {
  return (
    <svg viewBox="0 0 24 24" className={iconClass} fill="none" stroke="var(--gold)" strokeWidth="1.5" aria-hidden>
      <circle cx="8" cy="10" r="3.2" />
      <circle cx="16" cy="10" r="3.2" />
      <path d="M4.5 18 c1.2 -2.5 3 -3.5 3.5 -3.5 s2.3 1 3.5 3.5" opacity="0.75" />
      <path d="M12.5 18 c1.2 -2.5 3 -3.5 3.5 -3.5 s2.3 1 3.5 3.5" opacity="0.75" />
      <path d="M11 10 h2" opacity="0.5" />
    </svg>
  );
}

const MODE_CARDS: { id: MenuChoice; title: string; blurb: string; icon: () => React.ReactNode }[] = [
  { id: "tutorial", title: "Learn to play", blurb: "Interactive first game on a live board.", icon: IconScroll },
  { id: "ai", title: "Play the machine", blurb: "Six honest tiers, none of them cheat.", icon: IconDie },
  { id: "pvp", title: "Two players", blurb: "Pass and play at one screen.", icon: IconTwoPieces },
  { id: "match", title: "Find a match", blurb: "Play someone online — casual Elo ladder.", icon: IconMatch },
  { id: "room", title: "Private room", blurb: "A 4-letter code, any two devices.", icon: IconGlobe },
  { id: "watch", title: "Watch AI vs AI", blurb: "Set two engines against each other.", icon: IconEye },
];

function DifficultySelect({
  id,
  label,
  value,
  onChange,
  compact,
}: {
  id: string;
  label: string;
  value: DifficultyId;
  onChange(v: DifficultyId): void;
  compact?: boolean;
}) {
  return (
    <label
      className={["flex items-center justify-between gap-3", compact ? "text-sm" : "text-sm"].join(" ")}
      htmlFor={id}
    >
      <span className="text-[var(--ink-dim)]">{label}</span>
      <select
        id={id}
        className={["btn rounded-lg text-sm", compact ? "min-h-9 px-2 py-1" : "px-3 py-1.5"].join(" ")}
        value={value}
        onChange={(e) => onChange(e.target.value as DifficultyId)}
      >
        {DIFFICULTIES.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Donate is on when a public payment link is available (default short link baked in). */
const donationsEnabled = isDonateEnabled();

export function GameApp() {
  const [mode, setMode] = useState<GameMode | null>(null);
  const [choice, setChoice] = useState<MenuChoice>("ai");
  const [difficulty, setDifficulty] = useState<DifficultyId>("medium");
  const [seat, setSeat] = useState<PlayerId>(0);
  const [lightAi, setLightAi] = useState<DifficultyId>("expert");
  const [darkAi, setDarkAi] = useState<DifficultyId>("medium");
  const [gameId, setGameId] = useState(0);
  const [saved, setSaved] = useState<SavedGame | null>(null);
  const [resume, setResume] = useState<SavedGame | undefined>(undefined);
  const [confirmBegin, setConfirmBegin] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [atelierOpen, setAtelierOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [tutorialActive, setTutorialActive] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [roomActive, setRoomActive] = useState(false);
  const [matchActive, setMatchActive] = useState(false);
  const [firstRun, setFirstRun] = useState(false);
  const [importedReplay, setImportedReplay] = useState<Replay | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [donateThanks, setDonateThanks] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [dailyDone, setDailyDone] = useState(true);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === null && !tutorialActive && !matchActive && !roomActive) {
      prefetchScreens();
      setSaved(loadGame());
      setDailyDone(Boolean(loadDaily()[dateKeyUTC()]));
      const isFirst = !loadTutorialProgress().completed && loadResults().length === 0;
      setFirstRun(isFirst);
    }
  }, [mode, tutorialActive, matchActive, roomActive]);

  useEffect(() => {
    if (!importError) return;
    const timer = setTimeout(() => setImportError(null), 4000);
    return () => clearTimeout(timer);
  }, [importError]);

  // The homepage's below-the-fold content belongs to the menu only; during
  // play the screen owns the viewport (CSS hides .home-content).
  const playing = mode !== null || tutorialActive || matchActive || roomActive || importedReplay !== null;
  const gallery = useExhibit(playing || dailyOpen);
  const [setup, setSetup] = useState(false);
  useEffect(() => {
    if (/^#room=[A-Z]{4}$/i.test(location.hash)) setRoomActive(true);
    if (location.hash === "#learn") setTutorialActive(true);
    if (location.hash === "#pair") {
      setChoice("pvp");
      setSetup(true);
    }
    if (["#learn", "#pair"].includes(location.hash))
      history.replaceState(null, "", location.pathname + location.search);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.screen = playing || dailyOpen ? "play" : "menu";
    if (playing) window.scrollTo(0, 0);
  }, [playing, dailyOpen]);

  // A shared-game link (?g=…) opens straight into the replay.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("g");
    if (code === null) return;
    const replay = decodeShare(code);
    if (replay) setImportedReplay(replay);
    else setImportError("That shared game link is incomplete or invalid.");
    params.delete("g");
    const q = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${q ? `?${q}` : ""}${window.location.hash}`);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("donated") !== "1") return;
    setDonateThanks(true);
    params.delete("donated");
    const q = params.toString();
    const next = `${window.location.pathname}${q ? `?${q}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", next);
    const timer = setTimeout(() => setDonateThanks(false), 6000);
    return () => clearTimeout(timer);
  }, []);

  const handleReplayFile = async (file: File) => {
    setImportError(null);
    try {
      const text = await file.text();
      setImportedReplay(importReplay(text));
    } catch (err) {
      setImportError(err instanceof UrEngineError ? err.message : "Couldn't read that file as a replay.");
    }
  };

  if (tutorialActive) {
    return <TutorialView onExit={() => setTutorialActive(false)} />;
  }

  if (matchActive) {
    return <MatchmakingView onExit={() => setMatchActive(false)} />;
  }

  if (roomActive) {
    return <OnlineRoomView onExit={() => setRoomActive(false)} />;
  }

  if (importedReplay) {
    return <ReplayViewer replay={importedReplay} onClose={() => setImportedReplay(null)} />;
  }

  if (mode) {
    return (
      <GameView
        edition={gallery.scene}
        key={gameId}
        mode={mode}
        resume={resume}
        onExit={() => {
          setResume(undefined);
          setMode(null);
        }}
      />
    );
  }

  const begin = (kind: MenuChoice = choice) => {
    setGameId((n) => n + 1);
    setResume(undefined);
    clearGame();
    if (kind === "pvp") setMode({ kind: "pvp" });
    else if (kind === "ai") setMode({ kind: "ai", human: seat, difficulty });
    else setMode({ kind: "watch", light: lightAi, dark: darkAi });
  };

  const start = () => {
    if (choice === "tutorial") {
      setTutorialActive(true);
      return;
    }
    if (choice === "match") {
      setMatchActive(true);
      return;
    }
    if (choice === "room") {
      prewarmAuth();
      prewarmGameServer();
      setRoomActive(true);
      return;
    }
    if (saved) setConfirmBegin(true);
    else begin();
  };

  const continueGame = () => {
    if (!saved) return;
    setGameId((n) => n + 1);
    setResume(saved);
    setMode(saved.mode);
  };

  const selectedInfo = DIFFICULTIES.find((d) => d.id === difficulty);
  const primaryLabel =
    choice === "room"
      ? "Enter lobby"
      : choice === "tutorial"
        ? "Start tutorial"
        : choice === "match"
          ? "Find match"
          : "Begin";

  const modeOptions = (compact: boolean) => (
    <>
      {choice === "ai" ? (
        <>
          <DifficultySelect
            id={compact ? "m-difficulty" : "difficulty"}
            label="Opponent"
            value={difficulty}
            onChange={setDifficulty}
            compact={compact}
          />
          {selectedInfo && !compact ? (
            <p className="text-xs text-[var(--ink-dim)]">{selectedInfo.description}</p>
          ) : null}
          <label className="flex items-center justify-between gap-3 text-sm" htmlFor={compact ? "m-seat" : "seat"}>
            <span className="text-[var(--ink-dim)]">You play</span>
            <select
              id={compact ? "m-seat" : "seat"}
              className={["btn rounded-lg text-sm", compact ? "min-h-9 px-2 py-1" : "px-3 py-1.5"].join(" ")}
              value={seat}
              onChange={(e) => setSeat(Number(e.target.value) as PlayerId)}
            >
              <option value={0}>Light (first)</option>
              <option value={1}>Dark (second)</option>
            </select>
          </label>
        </>
      ) : null}
      {choice === "watch" ? (
        <>
          <DifficultySelect
            id={compact ? "m-light-ai" : "light-ai"}
            label="Light engine"
            value={lightAi}
            onChange={setLightAi}
            compact={compact}
          />
          <DifficultySelect
            id={compact ? "m-dark-ai" : "dark-ai"}
            label="Dark engine"
            value={darkAi}
            onChange={setDarkAi}
            compact={compact}
          />
        </>
      ) : null}
      {choice === "pvp" ? (
        <p className={["text-[var(--ink-dim)] leading-snug", compact ? "text-xs" : "text-xs"].join(" ")}>
          Light first. Rosettes grant another throw; central rosette is safe.
        </p>
      ) : null}
      {choice === "room" ? (
        <p className={["text-[var(--ink-dim)] leading-snug", compact ? "text-xs" : "text-xs"].join(" ")}>
          {isOnlineConfigured()
            ? "Share a 4-letter code. Server throws the dice."
            : "Two browser windows — create in one, join with the code in the other."}
        </p>
      ) : null}
      {choice === "tutorial" ? (
        <p className={["text-[var(--ink-dim)] leading-snug", compact ? "text-xs" : "text-xs"].join(" ")}>
          Live board: captures, rosettes, bear-off. ~2 min.
        </p>
      ) : null}
      {choice === "match" ? (
        <p className={["text-[var(--ink-dim)] leading-snug", compact ? "text-xs" : "text-xs"].join(" ")}>
          {isOnlineConfigured()
            ? "Casual Elo online. Guests welcome; sign up to keep rating."
            : "Needs Supabase env. Private rooms still work locally."}
        </p>
      ) : null}
    </>
  );

  const donateNudge = (compact: boolean) =>
    donationsEnabled ? (
      <div
        className={[
          "support-row flex items-center gap-2 rounded-lg border border-[var(--gold-faint)] bg-[var(--bg-raised)]/60",
          compact ? "px-2.5 py-1.5" : "px-3 py-2",
        ].join(" ")}
      >
        <p
          className={["min-w-0 flex-1 leading-snug text-[var(--ink-dim)]", compact ? "text-[11px]" : "text-xs"].join(
            " ",
          )}
        >
          {donateThanks
            ? "Thank you — your kindness keeps this ancient race alive."
            : "Enjoying the game? Help keep it free."}
        </p>
        <button
          type="button"
          className={[
            "btn shrink-0 rounded-lg text-[var(--gold)] ring-1 ring-[var(--gold-soft)]",
            compact ? "min-h-8 px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
          ].join(" ")}
          onClick={() => setSupportOpen(true)}
        >
          Donate
        </button>
      </div>
    ) : null;

  const secondaryLinks = (compact: boolean) => (
    <>
      <button
        className={[
          "btn rounded-lg text-sm",
          compact ? "min-h-8 px-2.5 py-1" : "px-4 py-1.5",
          firstRun ? "pulse-gold ring-1 ring-[var(--gold)]" : "",
        ].join(" ")}
        onClick={() => setGuideOpen(true)}
      >
        How to play
      </button>
      <button
        className={["btn rounded-lg text-sm", compact ? "min-h-8 px-2.5 py-1" : "px-4 py-1.5"].join(" ")}
        onClick={() => setArchiveOpen(true)}
      >
        Replays
      </button>
      <button
        className={["btn rounded-lg text-sm", compact ? "min-h-8 px-2.5 py-1" : "px-4 py-1.5"].join(" ")}
        onClick={() => setStatsOpen(true)}
      >
        Stats
      </button>
      {isOnlineConfigured() ? (
        <button
          className={["btn rounded-lg text-sm", compact ? "min-h-8 px-2.5 py-1" : "px-4 py-1.5"].join(" ")}
          onClick={() => setBoardOpen(true)}
        >
          Ladder
        </button>
      ) : null}

      <button
        className={["btn rounded-lg text-sm", compact ? "min-h-8 px-2.5 py-1" : "px-4 py-1.5"].join(" ")}
        onClick={() => {
          // The menu footer is the only way into the Store today; `source`
          // is here so a second entry point becomes measurable for free.
          trackStoreOpen("menu");
          setAtelierOpen(true);
        }}
      >
        Store
      </button>
      <button
        className={["btn rounded-lg text-sm", compact ? "min-h-8 px-2.5 py-1" : "px-4 py-1.5"].join(" ")}
        onClick={() => fileInputRef.current?.click()}
      >
        Import
      </button>
    </>
  );

  const panels = (
    <>
      <StatsPanel
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        onAchievements={() => {
          setStatsOpen(false);
          setAchievementsOpen(true);
        }}
      />
      {achievementsOpen ? <AchievementsPanel open onClose={() => setAchievementsOpen(false)} /> : null}
      {dailyOpen ? (
        <DailyChallenge
          onClose={() => {
            setDailyOpen(false);
            setDailyDone(Boolean(loadDaily()[dateKeyUTC()]));
          }}
        />
      ) : null}
      <LeaderboardPanel open={boardOpen} onClose={() => setBoardOpen(false)} />
      <SupportPanel open={supportOpen} onClose={() => setSupportOpen(false)} />
      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <AtelierPanel open={atelierOpen} onClose={() => setAtelierOpen(false)} />
      <ArchivePanel open={archiveOpen} onClose={() => setArchiveOpen(false)} />
      <HowToPlay open={guideOpen} onClose={() => setGuideOpen(false)} onStartTutorial={() => setTutorialActive(true)} />
      <Modal
        open={confirmBegin}
        title="Start a new game?"
        onClose={() => setConfirmBegin(false)}
        actions={
          <>
            <button className="btn rounded-lg px-4 py-2 text-sm" onClick={() => setConfirmBegin(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary rounded-lg px-4 py-2 text-sm"
              onClick={() => {
                setConfirmBegin(false);
                begin();
              }}
            >
              Start new game
            </button>
          </>
        }
      >
        {saved ? (
          <>
            Your saved game ({modeLabel(saved.mode)}) will be replaced. Choose <em>Continue game</em> instead to pick it
            back up.
          </>
        ) : null}
      </Modal>
    </>
  );

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="application/json,.json"
      className="sr-only"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void handleReplayFile(file);
      }}
    />
  );

  return (
    <>
      {fileInput}

      <main hidden={dailyOpen} className="museum">
        <SiteHeader onSettings={() => setSettingsOpen(true)} />
        <section className="showcase">
          <div className="introduction">
            <h1 className="font-display gold-text">Royal Game of Ur</h1>
            <p>Race seven pieces home in this ancient Mesopotamian board game.</p>
          </div>
          {!dailyOpen && (
            <MotionConfig reducedMotion={gallery.settings.motion === "reduced" ? "always" : "user"}>
              <MenuVignette reduced={gallery.settings.motion === "reduced"} />
            </MotionConfig>
          )}
          <div className="quick">
            {saved && (
              <button className="continue" onClick={continueGame}>
                Resume · {modeLabel(saved.mode)} · {timeAgo(saved.savedAt)}
              </button>
            )}
            <button
              aria-label="Play now"
              className="launch btn btn-primary"
              onClick={() => {
                setChoice("ai");
                if (saved) setConfirmBegin(true);
                else begin("ai");
              }}
            >
              Play now <span>→</span>
            </button>
            <div>
              Computer · {selectedInfo?.label ?? difficulty}{" "}
              <button
                onClick={() => {
                  setChoice("ai");
                  setSetup(true);
                }}
              >
                Change
              </button>
            </div>
            <button className="learn" onClick={() => setTutorialActive(true)}>
              Learn in 2 minutes
            </button>
          </div>
        </section>
        <div className="routes">
          <button
            onClick={() => {
              prewarmAuth();
              prewarmGameServer();
              setMatchActive(true);
            }}
          >
            <IconMatch />
            <span>
              Play online<small>Find a match</small>
            </span>
          </button>
          <button
            onClick={() => {
              setChoice("room");
              setSetup(true);
            }}
          >
            <IconTwoPieces />
            <span>
              Play a friend<small>Invite or share a screen</small>
            </span>
          </button>
          <button onClick={() => setDailyOpen(true)}>
            <IconDie />
            <span>
              Daily challenge<small>{dailyDone ? "Review today’s puzzle" : "Solve today’s puzzle"}</small>
            </span>
          </button>
        </div>
        <ExhibitPicker gallery={gallery} />
        <div className="utilities">
          <button
            className="btn rounded-lg px-3 text-sm"
            onClick={() => {
              setChoice("watch");
              setSetup(true);
            }}
          >
            Watch AI
          </button>
          {secondaryLinks(true)}
        </div>
        {importError && <p role="alert">{importError}</p>}
        {donateNudge(true)}
        {process.env.NODE_ENV === "development" && (
          <details>
            <summary>Local test events</summary>
            <button
              onClick={(e) => {
                e.currentTarget.textContent =
                  Object.keys(sessionStorage)
                    .filter((k) => k.startsWith("ur:events:"))
                    .map((k) => k.slice(10) + " " + sessionStorage.getItem(k))
                    .join(" · ") || "No events yet";
              }}
            >
              Show session counts
            </button>
          </details>
        )}
      </main>
      <Modal
        open={setup}
        title="Choose a game"
        scrollBody
        onClose={() => setSetup(false)}
        actions={
          <button
            className="btn btn-primary rounded-lg px-6 py-2"
            onClick={() => {
              setSetup(false);
              start();
            }}
          >
            {primaryLabel}
          </button>
        }
      >
        <div className="mix">
          {MODE_CARDS.map((card) => (
            <button key={card.id} aria-pressed={choice === card.id} onClick={() => setChoice(card.id)}>
              <card.icon />
              {card.title}
            </button>
          ))}
        </div>
        <div className="mt-5 grid gap-3">{modeOptions(false)}</div>
      </Modal>
      {panels}
    </>
  );
}
