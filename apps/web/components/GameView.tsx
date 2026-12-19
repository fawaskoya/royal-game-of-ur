"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "framer-motion";
import { exportReplay, type GameEvent } from "@ur/engine";
import { hintFor, type HintTag, type MoveAnalysis } from "@ur/ai";
import { controllerOf, useGame, type GameMode } from "@/lib/useGame";
import { useGameLayout } from "@/lib/useGameLayout";
import { useSettings } from "@/lib/settings";
import { describeEvent } from "@/lib/describeEvent";
import { sfx } from "@/lib/sound";
import { loadResults } from "@/lib/stats/matchResults";
import { trainingRating, type TrainingRating } from "@/lib/rating/training";
import type { SavedGame } from "@/lib/persistence/saveSchema";
import { Board } from "./Board";
import { PlayerPanel } from "./PlayerPanel";
import { DiceTray } from "./DiceTray";
import { Modal } from "./ui/Modal";
import { ReplayViewer } from "./ReplayViewer";
import { useCoach } from "@/lib/useCoach";
import { ShareButton } from "./ShareButton";
import { ACHIEVEMENTS, loadAchievementState, markSeen, newlyUnlocked } from "@/lib/achievements";
import { loadDaily } from "@/lib/daily";
import { loadTutorialProgress } from "@/lib/useTutorial";

const HINT_COPY: Record<HintTag, string> = {
  capture: "captures an opponent piece",
  rosette: "lands on a rosette — roll again",
  finish: "bears the piece off",
  enter: "brings a new piece into the race",
  "to-safety": "reaches the safe central rosette",
  "escapes-danger": "steps out of capture range",
  risky: "worth the risk",
};

function hintText(hint: MoveAnalysis): string {
  const phrases = hint.tags
    .filter((t) => t !== "risky")
    .slice(0, 2)
    .map((t) => HINT_COPY[t]);
  return phrases.length > 0 ? `Hint: ${phrases.join(", ")}` : "Hint: best move by search";
}

interface HistoryTurn {
  n: number;
  player: 0 | 1;
  total: number;
  note: string;
}

function buildHistory(events: readonly GameEvent[]): HistoryTurn[] {
  const turns: HistoryTurn[] = [];
  for (const event of events) {
    if (event.type === "roll") {
      turns.push({ n: turns.length + 1, player: event.player, total: event.total, note: "" });
      continue;
    }
    const turn = turns[turns.length - 1];
    if (!turn) continue;
    if (event.type === "pass") {
      turn.note = event.reason === "rolled-zero" ? "passes (zero)" : "passes (no moves)";
    } else {
      const parts = [
        event.from === 0
          ? `enters → ${event.to}`
          : event.finished
            ? `${event.from} → home`
            : `${event.from} → ${event.to}`,
      ];
      if (event.capture) parts.push("⚔ capture");
      if (event.extraTurn && !event.finished) parts.push("✿ again");
      turn.note = parts.join(" · ");
    }
  }
  return turns;
}

function formatDuration(fromIso: string): string {
  const ms = Date.now() - new Date(fromIso).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

export function GameView({
  mode,
  resume,
  onExit,
  edition,
}: {
  edition: string;
  mode: GameMode;
  resume?: SavedGame;
  onExit(): void;
}) {
  const game = useGame(mode, resume);
  const { state, legal, tail } = game;
  const { layout, isTouch, toggle: toggleLayout } = useGameLayout(edition === "treasury");
  const wideTable = layout === "horizontal" && edition === "treasury";
  const rails = layout === "vertical" || wideTable;
  const { settings } = useSettings();
  const [confirmNew, setConfirmNew] = useState(false);
  const [showRestored, setShowRestored] = useState(game.restored);
  const [more, setMore] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [replayOpen, setReplayOpen] = useState(false);
  const [replayAnalyze, setReplayAnalyze] = useState(false);
  const [rating, setRating] = useState<TrainingRating | null>(null);
  const [hint, setHint] = useState<MoveAnalysis | null>(null);
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const hintsEnabled = settings.hints && mode.kind !== "watch";
  const coachSeat = mode.kind === "ai" ? mode.human : mode.kind === "pvp" ? state.current : null;
  const coach = useCoach(state, coachSeat, settings.coach && game.humanCanMove);

  // Training rating updates once the finished game's result lands in the
  // store (the recording effect runs in the same commit; the small delay
  // orders us safely after it).
  useEffect(() => {
    if (state.winner === null || mode.kind !== "ai") {
      setRating(null);
      return;
    }
    const timer = setTimeout(() => {
      const results = loadResults();
      if (results[results.length - 1]?.gameId === game.gameId) {
        setRating(trainingRating(results));
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [state.winner, mode.kind, game.gameId]);

  // Achievements that this win just earned — announced once, then remembered.
  useEffect(() => {
    if (state.winner === null || mode.kind !== "ai") {
      setUnlocked([]);
      return;
    }
    const timer = setTimeout(() => {
      const ids = newlyUnlocked({
        results: loadResults(),
        tutorialCompleted: loadTutorialProgress().completed,
        daily: loadDaily(),
        sharedGame: loadAchievementState().shared,
      });
      markSeen(ids);
      setUnlocked(ids);
    }, 120);
    return () => clearTimeout(timer);
  }, [state.winner, mode.kind, game.gameId]);

  useEffect(() => {
    if (!showRestored) return;
    const timer = setTimeout(() => setShowRestored(false), 2600);
    return () => clearTimeout(timer);
  }, [showRestored]);

  // Sound effects follow the same event tail everything else narrates from —
  // one event, one sound, most-significant-first (a capturing rosette plays
  // as a capture, not both).
  useEffect(() => {
    if (state.winner !== null && tail.some((e) => e.type === "move")) {
      sfx.win();
      return;
    }
    const move = tail.find((e) => e.type === "move");
    if (move) {
      if (move.capture) sfx.capture();
      else if (move.extraTurn) sfx.rosette();
      else sfx.move();
      return;
    }
    if (tail.some((e) => e.type === "roll")) sfx.roll();
  }, [tail, state.winner]);

  // A hint describes one exact position — any state change invalidates it.
  useEffect(() => setHint(null), [state]);

  const requestNewGame = useCallback(() => {
    if (settings.confirmNew && state.history.length > 0 && state.winner === null) setConfirmNew(true);
    else game.newGame();
  }, [settings.confirmNew, state.history.length, state.winner, game]);

  const requestHint = useCallback(() => {
    if (!hintsEnabled || !game.humanCanMove) return;
    setHint(hintFor(state, { depth: 2 }));
  }, [hintsEnabled, game.humanCanMove, state]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "r" && game.humanCanRoll) game.roll();
      else if (key === "h") requestHint();
      else if (key === "u" && game.canUndo) game.undo();
      else if (key === "n") requestNewGame();
      else if (key === "escape") setHistoryOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [game, requestHint, requestNewGame]);

  const entryMoves = useMemo(
    () => ({
      0: legal.find((m) => m.player === 0 && m.from === 0) ?? null,
      1: legal.find((m) => m.player === 1 && m.from === 0) ?? null,
    }),
    [legal],
  );

  const passToast = tail.find((e) => e.type === "pass");
  const history = useMemo(() => buildHistory(state.history), [state.history]);
  const winStats = useMemo(() => {
    if (state.winner === null) return null;
    const count = (player: 0 | 1, flag: "capture" | "extraTurn") =>
      state.history.filter((e) => e.type === "move" && e.player === player && e[flag]).length;
    return {
      turns: state.rollCount,
      captures: [count(0, "capture"), count(1, "capture")] as const,
      rosettes: [count(0, "extraTurn"), count(1, "extraTurn")] as const,
      duration: formatDuration(game.startedAt),
    };
  }, [state.winner, state.history, state.rollCount, game.startedAt]);

  return (
    <MotionConfig reducedMotion={settings.motion === "reduced" ? "always" : "user"}>
      <div className="game-screen match-table mx-auto w-full max-w-3xl gap-2 px-2 py-2 sm:gap-3 sm:px-3 sm:py-4 lg:max-w-6xl lg:gap-4 lg:py-6">
        <header className="game-header match-header flex shrink-0 items-center justify-between">
          <button
            aria-label="Menu"
            title="Menu"
            className="btn rounded-lg px-3 py-1.5 text-sm"
            onClick={() => {
              // Walking out on a live game is an abandonment; a decided one
              // has already reported its result, and the guard inside makes
              // this a no-op there (the win overlay's Menu button included).
              game.reportAbandoned();
              onExit();
            }}
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 4-8 8 8 8" />
            </svg>
          </button>
          <h1 className={game.humanCanMove && (hint || coach.tip) ? "turn-guide" : ""}>
            {game.humanCanMove && (hint || coach.tip)
              ? hint
                ? hintText(hint)
                : coach.tip
              : showRestored
                ? "Game restored"
                : "Royal Game of Ur"}
          </h1>
          <div className="flex gap-2">
            {mode.kind !== "watch" && (
              <button className="btn" title="Undo" aria-label="Undo" disabled={!game.canUndo} onClick={game.undo}>
                <svg
                  width="55%"
                  height="65%"
                  className="mx-auto"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M8 4 3 9l5 5M4 9h10a6 6 0 1 1 0 12H9" />
                </svg>
              </button>
            )}
            <button className="btn" title="Game options" aria-label="Game options" onClick={() => setMore(true)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" width="23" height="23" fill="currentColor">
                <circle cx="4" cy="12" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="20" cy="12" r="2" />
              </svg>
            </button>
          </div>
        </header>
        <Modal
          actions={
            <button className="btn rounded-lg px-4 py-2" onClick={() => setMore(false)}>
              Close
            </button>
          }
          open={more}
          title="Game options"
          onClose={() => setMore(false)}
        >
          <div className="grid gap-3">
            <button
              className="btn rounded-lg p-3"
              onClick={() => {
                setMore(false);
                setHistoryOpen(true);
              }}
            >
              Move history
            </button>
            {!isTouch && (
              <button
                className="btn rounded-lg p-3"
                onClick={() => {
                  setMore(false);
                  toggleLayout();
                }}
              >
                Switch to {layout === "vertical" ? "horizontal" : "vertical"} layout
              </button>
            )}
            <button
              className="btn rounded-lg p-3"
              onClick={() => {
                setMore(false);
                requestNewGame();
              }}
            >
              New game
            </button>
          </div>
        </Modal>
        <LayoutGroup>
          <div className="game-grid min-h-0 flex-1" data-wide={wideTable} data-layout={rails ? "vertical" : layout}>
            <div className="ga-dark">
              <PlayerPanel
                state={state}
                player={1}
                controller={controllerOf(mode, 1)}
                seatLabel={mode.kind === "ai" && mode.human === 1 ? "You" : "Dark"}
                active={state.winner === null && state.current === 1}
                entryMove={state.current === 1 ? entryMoves[1] : null}
                canAct={game.humanCanMove && state.current === 1}
                onMove={game.movePiece}
                variant={rails ? "rail" : "default"}
              />
            </div>

            <div className="ga-board relative">
              <Board
                state={state}
                legal={legal}
                canAct={game.humanCanMove}
                onMove={game.movePiece}
                orientation={layout}
                hintMove={hint?.move ?? coach.move}
                routeFor={settings.route ? (mode.kind === "ai" ? mode.human : state.current) : null}
              />
              <AnimatePresence>
                {passToast ? (
                  <motion.div
                    key={state.history.length}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center"
                  >
                    <div className="rounded-full border border-[var(--frame-edge)] bg-[var(--bg-raised)]/95 px-4 py-2 text-sm">
                      {passToast.reason === "rolled-zero" ? "Zero — turn passes" : "No legal moves — turn passes"}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="ga-light">
              <PlayerPanel
                state={state}
                player={0}
                controller={controllerOf(mode, 0)}
                seatLabel={mode.kind === "ai" && mode.human === 0 ? "You" : "Light"}
                active={state.winner === null && state.current === 0}
                entryMove={state.current === 0 ? entryMoves[0] : null}
                canAct={game.humanCanMove && state.current === 0}
                onMove={game.movePiece}
                variant={rails ? "rail" : "default"}
              />
            </div>

            <div className="ga-dice">
              <DiceTray
                state={state}
                tail={tail}
                aiTurn={game.aiTurn}
                humanCanRoll={game.humanCanRoll}
                humanCanMove={game.humanCanMove}
                hintText={hint ? hintText(hint) : coach.tip}
                onHint={hintsEnabled ? requestHint : undefined}
                diceSpeed={settings.diceSpeed}
                onRoll={game.roll}
                compact={isTouch || layout === "horizontal"}
              />
            </div>
          </div>
        </LayoutGroup>

        {/* Screen-reader narration of every action. */}
        <div aria-live="polite" className="sr-only">
          {tail.map(describeEvent).join(" ")}
        </div>

        {/* Move history drawer */}
        <AnimatePresence>
          {historyOpen ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/50"
              onClick={() => setHistoryOpen(false)}
            >
              <motion.aside
                role="dialog"
                aria-label="Move history"
                initial={{ x: 40, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 40, opacity: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 34 }}
                className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col border-l border-[var(--frame-edge)] bg-[var(--bg-raised)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[var(--frame-edge)] px-4 py-3">
                  <span className="font-display text-[var(--gold)]">Move history</span>
                  <button className="btn rounded-lg px-2.5 py-1 text-xs" onClick={() => setHistoryOpen(false)}>
                    Close
                  </button>
                </div>
                <ol className="flex-1 overflow-y-auto px-4 py-3 text-sm" aria-label={`${history.length} turns`}>
                  {history.length === 0 ? (
                    <li className="text-[var(--ink-dim)]">No rolls yet.</li>
                  ) : (
                    [...history].reverse().map((turn) => (
                      <li key={turn.n} className="flex gap-2 border-b border-white/5 py-1.5">
                        <span className="w-8 shrink-0 text-right text-[var(--ink-dim)]">{turn.n}.</span>
                        <span className={turn.player === 0 ? "text-[var(--ink)]" : "text-[var(--gold)]"}>
                          {turn.player === 0 ? "Light" : "Dark"}
                        </span>
                        <span className="text-[var(--ink-dim)]">
                          rolled {turn.total}
                          {turn.note ? ` — ${turn.note}` : ""}
                        </span>
                      </li>
                    ))
                  )}
                </ol>
              </motion.aside>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {state.winner !== null && winStats ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            >
              <motion.div
                initial={{ scale: 0.92, y: 10 }}
                animate={{ scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 26 }}
                className="board-frame victory max-h-full overflow-y-auto w-full max-w-sm rounded-2xl p-7 text-center"
              >
                <div className="font-display gold-text text-3xl">{state.winner === 0 ? "Light" : "Dark"} wins</div>
                <div className="ornament-rule mx-auto mt-3 max-w-[220px] text-[10px]">✦</div>
                <div className="mt-3 text-sm text-[var(--ink-dim)]">
                  {controllerOf(mode, state.winner) === "human"
                    ? "A worthy victory."
                    : "The machine prevails — this time."}
                </div>

                <div className="mx-auto mt-5 grid max-w-[260px] grid-cols-2 gap-x-6 gap-y-2 text-left text-sm">
                  <span className="text-[var(--ink-dim)]">Turns</span>
                  <span className="text-right">{winStats.turns}</span>
                  <span className="text-[var(--ink-dim)]">Duration</span>
                  <span className="text-right">{winStats.duration}</span>
                  <span className="text-[var(--ink-dim)]">Captures</span>
                  <span className="text-right">
                    ☀ {winStats.captures[0]} · ☾ {winStats.captures[1]}
                  </span>
                  <span className="text-[var(--ink-dim)]">Rosettes</span>
                  <span className="text-right">
                    ☀ {winStats.rosettes[0]} · ☾ {winStats.rosettes[1]}
                  </span>
                  {rating && rating.lastDelta !== null ? (
                    <>
                      <span className="text-[var(--ink-dim)]">Training rating</span>
                      <span className="text-right">
                        {rating.current}{" "}
                        <span className={rating.lastDelta >= 0 ? "text-[var(--gold)]" : "text-[var(--danger)]"}>
                          ({rating.lastDelta >= 0 ? "+" : ""}
                          {rating.lastDelta})
                        </span>
                      </span>
                    </>
                  ) : null}
                </div>

                {unlocked.length > 0 ? (
                  <div className="mx-auto mt-4 max-w-[260px] rounded-lg border border-[var(--gold-soft)] bg-[var(--gold-faint)] px-3 py-2 text-left text-sm">
                    <div className="text-[10px] uppercase tracking-widest text-[var(--gold)]">
                      {unlocked.length === 1 ? "Achievement unlocked" : "Achievements unlocked"}
                    </div>
                    {unlocked.map((id) => {
                      const a = ACHIEVEMENTS.find((x) => x.id === id);
                      return a ? (
                        <div key={id} className="mt-1 text-[var(--ink)]">
                          <span aria-hidden className="mr-1.5 text-[var(--gold)]">
                            {a.glyph}
                          </span>
                          {a.title}
                        </div>
                      ) : null;
                    })}
                  </div>
                ) : null}

                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button className="btn btn-primary rounded-lg px-5 py-2 text-sm" onClick={game.newGame}>
                    Play again
                  </button>
                  <button
                    className="btn rounded-lg px-5 py-2 text-sm"
                    onClick={() => {
                      setReplayAnalyze(true);
                      setReplayOpen(true);
                    }}
                  >
                    Analyze
                  </button>
                  <button
                    className="btn rounded-lg px-5 py-2 text-sm"
                    onClick={() => {
                      setReplayAnalyze(false);
                      setReplayOpen(true);
                    }}
                  >
                    Replay
                  </button>
                  <ShareButton replay={exportReplay(state, { mode })} className="btn rounded-lg px-5 py-2 text-sm" />
                  <button className="btn rounded-lg px-5 py-2 text-sm" onClick={onExit}>
                    Menu
                  </button>
                </div>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Modal
          open={confirmNew}
          title="Start a new game?"
          onClose={() => setConfirmNew(false)}
          actions={
            <>
              <button className="btn rounded-lg px-4 py-2 text-sm" onClick={() => setConfirmNew(false)}>
                Cancel
              </button>
              <button
                className="btn btn-primary rounded-lg px-4 py-2 text-sm"
                onClick={() => {
                  setConfirmNew(false);
                  game.newGame();
                }}
              >
                Start new game
              </button>
            </>
          }
        >
          Your current game will be replaced. This can&apos;t be undone.
        </Modal>

        <AnimatePresence>
          {replayOpen && state.winner !== null ? (
            <ReplayViewer
              replay={exportReplay(state, { mode })}
              autoAnalyze={replayAnalyze}
              onClose={() => setReplayOpen(false)}
            />
          ) : null}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
