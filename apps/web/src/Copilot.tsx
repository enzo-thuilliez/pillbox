import type { Draft, Employee, Event } from "@pillbox/schema";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { addAbsence, addPeak, addSwap, askCopilot, getEmployees } from "./api";
import { addDays, currentMonday, formatLongDate, mondayOf } from "./dates";
import { daysOf, describeEvent } from "./events";
import { exampleRequests } from "./examples";
import { failureDetail } from "./failures";
import { RequestCard } from "./RequestCard";
import { Cross } from "./ui/Cross";
import { Icon } from "./ui/Icon";
import { toast } from "./ui/toast";
import { wakeWall } from "./ui/wall";

type Outcome = "saved" | "corrected" | "dropped";

interface Message {
  from: "user" | "copilot";
  text: string;
  /** Only for a request the copilot understood: `open` while it waits for the user. */
  request?: "open" | Outcome;
}

interface Props {
  /** Called with the Monday of the week to plan, once the request is saved. */
  onSaved: (monday: string) => void;
}

const OUTCOMES: Record<Outcome, string> = {
  saved: "Enregistré",
  corrected: "Corrigé ensuite",
  dropped: "Abandonné",
};

const SAVED = {
  absence: "L'absence est enregistrée.",
  peak: "Le renfort est enregistré.",
  swap: "L'échange est enregistré.",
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

/** Enter sends; Shift+Enter starts a line, and an accent being composed is left alone. */
function sendOnEnter(pressed: KeyboardEvent<HTMLTextAreaElement>) {
  if (pressed.key !== "Enter" || pressed.shiftKey || pressed.nativeEvent.isComposing) return;
  pressed.preventDefault();
  pressed.currentTarget.form?.requestSubmit();
}

const reveal = (element: HTMLElement | null) => element?.scrollIntoView?.({ block: "nearest" });

/** Turns a sentence into an event. Nothing is saved until the user confirms it. */
export function Copilot({ onSaved }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  /** What is understood so far. It goes with the next message, which may complete or correct it. */
  const [draft, setDraft] = useState<Draft>();
  const [event, setEvent] = useState<Event>();
  const [busy, setBusy] = useState<"thinking" | "saving">();
  const [error, setError] = useState<{ title: string; detail: string }>();
  const [employees, setEmployees] = useState<Employee[]>();
  const log = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const thinking = busy === "thinking";

  useEffect(() => {
    // Only for the examples, which do without names.
    getEmployees().then(setEmployees, () => setEmployees([]));
  }, []);

  useEffect(() => (thinking ? wakeWall() : undefined), [thinking]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new message is what scrolls
  useEffect(() => {
    const thread = log.current;
    const last = thread?.lastElementChild;
    if (!thread || !(last instanceof HTMLElement)) return;
    // The end of the thread, but a long message is read from its start.
    thread.scrollTop =
      last.offsetHeight > thread.clientHeight ? last.offsetTop : thread.scrollHeight;
    reveal(event && !thinking ? card.current : form.current);
  }, [messages, thinking, event]);

  const focusField = () => field.current?.focus({ preventScroll: true });

  const say = (message: Message) => setMessages((current) => [...current, message]);

  const settle = (outcome: Outcome) =>
    setMessages((current) =>
      current.map((message) =>
        message.request === "open" ? { ...message, request: outcome } : message,
      ),
    );

  function forget() {
    setDraft(undefined);
    setEvent(undefined);
  }

  async function send(submitted: FormEvent) {
    submitted.preventDefault();
    const sentence = text.trim();
    if (!sentence || busy) return;
    setError(undefined);
    setBusy("thinking");
    setText("");
    say({ from: "user", text: sentence });
    focusField();
    try {
      const reply = await askCopilot({ text: sentence, ...(draft && { draft }) });
      if ("event" in reply) {
        // Asked again: someone may have joined the team since this screen opened.
        const team = await getEmployees();
        const nameOf = (id: string) => team.find((employee) => employee.id === id)?.name;
        setEmployees(team);
        settle("corrected");
        say({ from: "copilot", text: describeEvent(reply.event, nameOf), request: "open" });
        setDraft(reply.event);
        setEvent(reply.event);
      } else {
        settle("corrected");
        say({ from: "copilot", text: reply.question });
        setDraft(reply.draft);
        setEvent(undefined);
      }
    } catch (cause) {
      // The sentence goes back where it can be sent again.
      setMessages((current) => current.slice(0, -1));
      setText(sentence);
      setError({
        title: "Pas de réponse, mais votre phrase est gardée.",
        detail: failureDetail(cause),
      });
    }
    setBusy(undefined);
  }

  async function confirm(request: Event) {
    if (busy) return;
    setError(undefined);
    setBusy("saving");
    try {
      await save(request);
      const monday = weekToPlan(request);
      settle("saved");
      say({
        from: "copilot",
        text: `C'est enregistré. Voici des propositions pour la semaine du ${formatLongDate(monday)}.${reminder(request, monday)}`,
      });
      toast.done(SAVED[request.type]);
      forget();
      // On a phone, the keyboard would open over the proposals.
      if (window.matchMedia?.("(pointer: coarse)").matches) log.current?.focus();
      else focusField();
      onSaved(monday);
    } catch (cause) {
      setError({ title: "L'enregistrement a échoué.", detail: failureDetail(cause) });
    }
    setBusy(undefined);
  }

  function drop() {
    if (busy) return;
    settle("dropped");
    setError(undefined);
    forget();
    focusField();
  }

  function clear() {
    setMessages([]);
    setError(undefined);
    focusField();
  }

  const talking = messages.length > 0;
  return (
    <section className={talking ? "copilot talking" : "copilot"} aria-label="Copilote">
      {talking ? (
        <div className="talk">
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so the keyboard must reach it */}
          <div ref={log} className="messages" role="log" aria-label="Conversation" tabIndex={0}>
            {messages.map((message, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: messages keep their position
              <Bubble key={index} {...message} />
            ))}
            {thinking && (
              <p className="copilot thinking">
                <span aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                Je vous lis…
              </p>
            )}
          </div>
          {!busy && !draft && (
            <button
              type="button"
              className="quiet icon-only talk-clear"
              aria-label="Effacer la conversation"
              onClick={clear}
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
      ) : (
        <p className="copilot-promise">
          <strong>Un imprévu ?</strong> Dites-le-moi : je prépare, vous validez.
        </p>
      )}
      {event && !thinking && (
        <RequestCard
          ref={card}
          event={event}
          employees={employees ?? []}
          busy={busy !== undefined}
          onConfirm={() => confirm(event)}
          onCorrect={() => field.current?.focus()}
          onDrop={drop}
        />
      )}
      {error && (
        <p ref={reveal} role="alert" className="copilot-error">
          <Icon name="alert" />
          <span>
            <strong>{error.title}</strong> {error.detail}
          </span>
        </p>
      )}
      <form ref={form} onSubmit={send} className="ask">
        <span className="ask-cap">
          <Cross size={38} live={busy !== undefined} />
        </span>
        <label>
          <span>
            {event ? "Une correction ?" : draft ? "Votre réponse" : "Que se passe-t-il ?"}
          </span>
          <textarea
            ref={field}
            rows={1}
            value={text}
            // Not `disabled`, which would lose the focus.
            readOnly={thinking}
            onChange={(change) => setText(change.target.value)}
            onKeyDown={sendOnEnter}
            placeholder={event ? "Ce qui change…" : draft ? "Répondez ici…" : "Absence, renfort…"}
            maxLength={500}
            enterKeyHint="send"
          />
        </label>
        <button
          type="submit"
          className="primary icon-only"
          aria-label="Envoyer"
          disabled={busy !== undefined || !text.trim()}
        >
          <Icon name="send" size={22} />
        </button>
      </form>
      {draft && !event && !thinking && (
        <button type="button" className="quiet small copilot-drop" onClick={drop}>
          Abandonner cette demande
        </button>
      )}
      {!talking && (
        <ul className="examples" aria-label="Exemples de demandes">
          {employees &&
            exampleRequests(employees).map((example) => (
              <li key={example}>
                <button
                  type="button"
                  onClick={() => {
                    setText(example);
                    focusField();
                  }}
                >
                  {example}
                </button>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

function Bubble({ from, text, request }: Message) {
  if (!request) return <p className={from}>{text}</p>;
  if (request === "open")
    return (
      <p className={from}>
        Voici ce que j'ai compris. C'est bien ça ?
        {/* The card shows it: here it is only read aloud. */}
        <span className="visually-hidden">{text}</span>
      </p>
    );
  return (
    <p className={`${from} settled ${request}`}>
      <span>{text}</span>
      <span className="badge">{OUTCOMES[request]}</span>
    </p>
  );
}
