"use client";

/**
 * The homepage's living exhibit: a real engine session playing itself in slow
 * motion on a display-tilted board. Not a video, not a mock — every move is
 * `legalMoves` + `applyMove`, so the attract loop can never show an illegal
 * position.
 *
 * It must look ALIVE the instant the page paints — no empty board sitting for
 * a beat before the first move. So the initial state is pre-advanced by a
 * fixed opening: seeded session + seeded move picks make it deterministic, so
 * server and client render the identical mid-game tableau (no hydration
 * mismatch), and the very first frame already shows a game in progress. Live
 * play then continues from there; finished games restart from a fresh random
 * one.
 *
 * Reduced motion: the pre-advanced opening is enough — it holds that tableau
 * still.
 */
import { useEffect, useRef, useState } from "react";
import { GameSession, createRng, type GameState } from "@ur/engine";
import { Die, DieGradients } from "./DiceTray";
import { Board } from "./Board";

const STEP_MS = 1500;
const OPENING_STEPS = 22; // rolls + moves — enough pieces on the board to read as a live game

/** One attract step: roll if awaiting, else play a picked legal move. `pick`
 *  returns [0,1) — seeded for the deterministic opening, Math.random live. */
function step(session: GameSession, pick: () => number): void {
  if (session.state.winner !== null) return;
  if (session.phase === "awaiting-roll") {
    session.roll();
    return;
  }
  const moves = session.legalMoves();
  if (moves.length > 0) session.move(moves[Math.floor(pick() * moves.length)]!);
}

function openingSession(): GameSession {
  const session = new GameSession({ seed: 0x5eed });
  const rng = createRng(1337);
  for (let i = 0; i < OPENING_STEPS; i++) step(session, () => rng.next());
  return session;
}

export function MenuVignette({ reduced }: { reduced: boolean }) {
  const sessionRef = useRef<GameSession | null>(null);
  if (sessionRef.current === null) sessionRef.current = openingSession();
  const [state, setState] = useState<GameState>(() => sessionRef.current!.state);

  const [paused, pause] = useState(false);
  const [systemQuiet, setQuiet] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setQuiet(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  function advance() {
    const game = sessionRef.current!;
    if (game.state.winner !== null) sessionRef.current = openingSession();
    else step(game, Math.random);
    setState(sessionRef.current!.state);
  }
  const quiet = systemQuiet || reduced;
  const manual = paused || quiet;
  useEffect(() => {
    if (manual) return;
    const timer = setInterval(() => {
      if (!document.hidden) advance();
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [manual]);
  const roll = [...state.history].reverse().find((e) => e.type === "roll");
  const session = sessionRef.current;
  const legal = manual && session.phase !== "awaiting-roll" ? session.legalMoves() : [];
  const entry = legal.find((m) => m.from === 0);
  return (
    <figure className="demo">
      <div className="vignette-board">
        <Board
          state={state}
          legal={legal}
          canAct={manual}
          onMove={(m) => {
            session.move(m);
            setState(session.state);
          }}
          orientation="horizontal"
        />
      </div>
      <figcaption>
        <DieGradients />
        <span className="roll-demo" aria-label={`Rolled ${roll?.total}`}>
          {roll?.values.map((v, i) => (
            <Die
              key={state.rollCount + "-" + i}
              value={v}
              dim={false}
              index={i}
              speed={quiet ? "instant" : "physics"}
            />
          ))}{" "}
          {roll?.total}
        </span>
        {manual && <span className="demo-side">{state.current === 0 ? "Light" : "Dark"}</span>}
        {!quiet && <button onClick={() => pause(!paused)}>{paused ? "Resume demo" : "Pause demo"}</button>}
        {manual &&
          (legal.length === 0 ? (
            <button onClick={advance}>{state.winner !== null ? "Reset" : "Roll"}</button>
          ) : entry ? (
            <button
              onClick={() => {
                session.move(entry);
                setState(session.state);
              }}
            >
              Enter piece
            </button>
          ) : (
            <span>Tap a piece</span>
          ))}
      </figcaption>
    </figure>
  );
}
