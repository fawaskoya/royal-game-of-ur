"use client";
import { useState } from "react";
import { captureOdds } from "@/lib/odds";
export function CaptureLab() {
  const [target, setTarget] = useState(9);
  const [threats, setThreats] = useState([2]);
  const risk = captureOdds(
    target,
    threats.map((d) => target - d),
  );
  return (
    <section id="odds" className="card rounded-xl p-5">
      <h2 className="font-display text-xl text-[var(--gold)]">Can they capture me next roll?</h2>
      <p className="my-3">
        Choose your square on the shared track. Mark each distance with an opposing piece behind you, counting along
        their route.
      </p>
      <label>
        Your square
        <select
          className="ml-3 rounded-lg bg-[var(--bg)] p-2"
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
        >
          {[5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
            <option key={n} value={n}>
              {n}
              {n === 8 ? " · rosette" : ""}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="my-3 flex flex-wrap gap-2">
        <legend>Opponent distances</legend>
        {[1, 2, 3, 4].map((d) => (
          <label key={d} className="btn rounded-lg p-3">
            <input
              type="checkbox"
              checked={threats.includes(d)}
              onChange={() => setThreats(threats.includes(d) ? threats.filter((x) => x !== d) : [...threats, d])}
            />{" "}
            {d} {d === 1 ? "step" : "steps"}
          </label>
        ))}
      </fieldset>
      <output aria-live="polite" className="font-display text-2xl text-[var(--gold)]">
        {100 * risk}% · {16 * risk} of 16 outcomes
      </output>
      <p>
        {target === 8
          ? "The central rosette protects your piece."
          : risk
            ? "This is the chance of a legal capture on their next roll. They may choose a different move."
            : "No opponent is within reach on one roll."}
      </p>
    </section>
  );
}
