import type { Draft, Event } from "@pillbox/schema";
import { type FormEvent, useState } from "react";
import { addAbsence, addPeak, askCopilot, getEmployees } from "./api";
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

/** What can be saved: swaps are understood, but nothing applies them yet. */
type Request = Exclude<Event, { type: "swap" }>;

const save = (request: Request) =>
  request.type === "absence" ? addAbsence(request.data) : addPeak(request.data);

const lastDay = ({ type, data }: Request) => (type === "absence" ? data.end_date : data.date);

/** The first week still to plan: an absence may have started in a past one. */
function weekToPlan(request: Request): string {
  if (request.type === "peak") return mondayOf(request.data.date);
  const { start_date, end_date } = request.data;
  const first = mondayOf(start_date);
  const current = currentMonday();
  return first < current && end_date >= current ? current : first;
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

  async function confirm(request: Request) {
    setError(undefined);
    setBusy(true);
    try {
      await save(request);
      const monday = weekToPlan(request);
      const continues = lastDay(request) > addDays(monday, 6);
      say(
        "copilot",
        `C'est enregistré. Voici des propositions pour la semaine du ${formatLongDate(monday)}.${
          continues ? " L'absence continue après : pensez aux semaines suivantes." : ""
        }`,
      );
      forget();
      onSaved(monday);
    } catch {
      setError("L'enregistrement a échoué. Réessayez.");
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
      {event?.type === "swap" && (
        <p>Les échanges ne sont pas encore pris en compte dans les plannings.</p>
      )}
      {draft && (
        <div className="row confirm">
          {event && event.type !== "swap" && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => confirm(event)}
            >
              {event.type === "absence" ? "Confirmer l'absence" : "Confirmer le renfort"}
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
