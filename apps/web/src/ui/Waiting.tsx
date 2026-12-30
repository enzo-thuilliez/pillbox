import { useEffect, useRef, useState } from "react";
import { Cross } from "./Cross";
import { wakeWall } from "./wall";

/** A pill box that fills up, in place of a schedule or a list still on its way. */
export function Loading({ label, rows = 6 }: { label: string; rows?: number }) {
  return (
    <div className="loading" role="status">
      <p>
        <Cross size={30} live />
        {label}
      </p>
      <div className="loading-box" aria-hidden="true">
        {Array.from({ length: rows * 6 }, (_, position) => position).map((position) => (
          <i
            key={position}
            style={{ "--at": (position % 6) + Math.floor(position / 6) } as React.CSSProperties}
          />
        ))}
      </div>
    </div>
  );
}

export interface Step {
  label: string;
  state: "waiting" | "running" | "done" | "failed";
}

interface Props {
  title: string;
  detail: string;
  steps: Step[];
  /** Read one after the other while waiting. All must be true. */
  facts: string[];
}

const STATES = {
  waiting: "en attente",
  running: "en calcul",
  done: "terminé",
  failed: "sans réponse",
};

/** The sign of the pharmacy, lit while the solver works: what it does, and since when. */
export function Sign({ title, detail, steps, facts }: Props) {
  const [seconds, setSeconds] = useState(0);
  const sign = useRef<HTMLElement>(null);
  useEffect(wakeWall, []);
  // It may start below the screen. Not in every test browser.
  useEffect(() => {
    sign.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 250);
    return () => clearInterval(timer);
  }, []);
  const fact = facts[Math.floor(seconds / 6) % facts.length];
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <section ref={sign} className="sign" aria-label={title}>
      <Cross size={148} live />
      <div className="sign-text">
        <h2 role="status">{title}</h2>
        <p>{detail}</p>
        <ul>
          {steps.map(({ label, state }) => (
            <li key={label} className={state}>
              <i aria-hidden="true" />
              {label}
              <span>{STATES[state]}</span>
            </li>
          ))}
        </ul>
        {fact && (
          <p key={fact} className="sign-fact" aria-hidden="true">
            {fact}
          </p>
        )}
      </div>
      <time className="sign-clock" aria-hidden="true">
        {clock}
      </time>
    </section>
  );
}
