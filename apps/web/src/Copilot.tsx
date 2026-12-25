import type { Draft, Event } from "@pillbox/schema";
import { type FormEvent, useState } from "react";
import { ApiError, addAbsence, addPeak, addSwap, askCopilot, getEmployees } from "./api";
import { addDays, currentMonday, formatLongDate, mondayOf } from "./dates";
import { describeEvent } from "./events";

interface Message {
  from: "user" | "copilot";
  text: string;
}

interface Props {
  /** Called with the Monday of the week to plan, once the request is saved. */
  onSaved: (monday: string) => void;
}

const CONFIRM = {
  absence: "Confirmer l'absence",
  peak: "Confirmer le renfort",
  swap: "Confirmer l'échange",
};

function save(event: Event) {
  switch (event.type) {
    case "absence":
      return addAbsence(event.data);
    case "peak":
      return addPeak(event.data);
    case "swap":
      return addSwap(event.data);
  }
}

/** The first and last days a request changes. */
function daysOf({ type, data }: Event): [first: string, last: string] {
  switch (type) {
    case "absence":
      return [data.start_date, data.end_date];
    case "peak":
      return [data.date, data.date];
    case "swap":
      return data.date < data.other_date
        ? [data.date, data.other_date]
        : [data.other_date, data.date];
  }
}

/** What is left to plan after the first week. */
function reminder(event: Event, monday: string): string {
  const [, last] = daysOf(event);
  if (last <= addDays(monday, 6)) return "";
  return event.type === "swap"
    ? ` L'échange touche aussi la semaine du ${formatLongDate(mondayOf(last))} : pensez à la replanifier.`
    : " L'absence continue après : pensez aux semaines suivantes.";
}

/** The first week still to plan: an absence may have started in a past one. */
function weekToPlan(event: Event): string {
  const [first, last] = daysOf(event);
  const current = currentMonday();
  return mondayOf(first) < current && last >= current ? current : mondayOf(first);
}

/** Turns a sentence into an event. Nothing is saved until the user confirms it. */
export function Copilot({ onSaved }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  /** What is understood so far. It goes with the next message, which may complete or correct it. */
  const [draft, setDraft] = useState<Draft>();
  const [event, setEvent] = useState<Event>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const say = (from: Message["from"], message: string) =>
    setMessages((current) => [...current, { from, text: message }]);

  function forget() {
    setDraft(undefined);
    setEvent(undefined);
  }

  async function send(submitted: FormEvent) {
    submitted.preventDefault();
    if (!text.trim()) return;
    setError(undefined);
    setBusy(true);
    try {
      const reply = await askCopilot({ text, ...(draft && { draft }) });
      if ("event" in reply) {
        const employees = await getEmployees();
        const nameOf = (id: string) => employees.find((employee) => employee.id === id)?.name;
        say("user", text);
        say("copilot", describeEvent(reply.event, nameOf));
        setDraft(reply.event);
        setEvent(reply.event);
      } else {
        say("user", text);
        say("copilot", reply.question);
        setDraft(reply.draft);
        setEvent(undefined);
      }
      setText("");
    } catch {
      setError("Le copilote ne répond pas. Réessayez, ou ajoutez l'absence à la main.");
    }
    setBusy(false);
  }

  async function confirm(request: Event) {
    setError(undefined);
    setBusy(true);
    try {
      await save(request);
      const monday = weekToPlan(request);
      say(
        "copilot",
        `C'est enregistré. Voici des propositions pour la semaine du ${formatLongDate(monday)}.${reminder(request, monday)}`,
      );
      forget();
      onSaved(monday);
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.code === "fixed_hours"
          ? "Un·e conditionneur·euse a des horaires fixes : cet échange n'est pas possible."
          : "L'enregistrement a échoué. Réessayez.",
      );
    }
    setBusy(false);
  }

  return (
    <section className="panel" aria-label="Copilote">
      {messages.length > 0 && (
        <div className="messages" role="log">
          {messages.map((message, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: messages are only ever appended
            <p key={index} className={message.from}>
              {message.text}
            </p>
          ))}
        </div>
      )}
      {draft && (
        <div className="row confirm">
          {event && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => confirm(event)}
            >
              {CONFIRM[event.type]}
            </button>
          )}
          <button type="button" disabled={busy} onClick={forget}>
            Abandonner cette demande
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <form onSubmit={send} className="ask">
        <label className="field">
          {event ? "Une correction ?" : draft ? "Votre réponse" : "Que se passe-t-il ?"}
          <input
            value={text}
            onChange={(change) => setText(change.target.value)}
            placeholder={draft ? undefined : "Exemple : Sam est malade jusqu'à jeudi"}
            maxLength={500}
          />
        </label>
        <button type="submit" disabled={busy || !text.trim()}>
          {busy ? "Un instant…" : "Envoyer"}
        </button>
      </form>
    </section>
  );
}
