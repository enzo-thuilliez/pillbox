import type { CopilotReply, CopilotRequest } from "@pillbox/schema";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Copilot } from "./Copilot";
import { addDays, currentMonday } from "./dates";
import { dismissAll, getToasts } from "./ui/toast";

const monday = currentMonday();
const absence = {
  employee_id: "E1",
  type: "sick",
  start_date: addDays(monday, 7),
  end_date: addDays(monday, 9),
} as const;
const { end_date: _end, ...unfinished } = absence;

const team = [
  { id: "E1", name: "Sam", role: "student", active: true },
  { id: "E2", name: "Lou", role: "packer", active: true },
  { id: "E3", name: "Noa", role: "technician", active: true },
  { id: "E4", name: "Kim Fictif", role: "technician", active: true },
  { id: "E5", name: "Ada", role: "pharmacist", active: false },
];

let replies: (CopilotReply | number)[];
let teamStatus: number;
let saveStatus: number;
const asked: CopilotRequest[] = [];
const saved: unknown[] = [];
const onSaved = vi.fn();

beforeEach(() => {
  asked.length = 0;
  teamStatus = 200;
  saveStatus = 200;
  saved.length = 0;
  onSaved.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (url, init) => {
      if (url === "/api/employees")
        return Response.json(teamStatus === 200 ? team : {}, { status: teamStatus });
      const body = JSON.parse(String(init?.body));
      if (url !== "/api/copilot") {
        if (saveStatus !== 200)
          return Response.json({ error: "fixed_hours" }, { status: saveStatus });
        saved.push(body);
        return Response.json({ id: "A1", ...body });
      }
      asked.push(body);
      const reply = replies.shift();
      return typeof reply === "number"
        ? Response.json({ error: "llm_unavailable" }, { status: reply })
        : Response.json(reply);
    }),
  );
});

afterEach(() => {
  cleanup();
  dismissAll();
  vi.unstubAllGlobals();
});

function send(text: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
}

test("asks for what is missing, then saves only once confirmed", async () => {
  const draft = { type: "absence", data: unfinished } as const;
  replies = [
    { question: "Quel est le dernier jour d'absence ?", draft },
    { event: { type: "absence", data: absence } },
  ];
  render(<Copilot onSaved={onSaved} />);
  send("Sam est malade lundi prochain");
  await screen.findByText("Quel est le dernier jour d'absence ?");
  expect(screen.queryByRole("button", { name: "Confirmer l'absence" })).toBeNull();

  send("mercredi");
  const card = within(await screen.findByRole("region", { name: "Demande à confirmer" }));
  expect(card.getAllByRole("definition").map((field) => field.textContent)).toEqual([
    "Sam",
    "Maladie",
    expect.stringMatching(/^du lun\. .+ au mer\./),
  ]);
  card.getByText("Rien n'est enregistré tant que vous n'avez pas confirmé.");
  expect(asked[1]).toEqual({ text: "mercredi", draft });
  expect(saved).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Confirmer l'absence" }));
  await screen.findByText(/^C'est enregistré/);
  expect(saved).toEqual([absence]);
  expect(getToasts().map(({ title }) => title)).toEqual(["L'absence est enregistrée."]);
  expect(screen.queryByRole("region", { name: "Demande à confirmer" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("textbox"));
  expect(onSaved).toHaveBeenCalledWith(addDays(monday, 7));
});

test("an absence that began earlier opens the current week and mentions the next ones", async () => {
  const data = { ...absence, start_date: addDays(monday, -10), end_date: addDays(monday, 20) };
  replies = [{ event: { type: "absence", data } }];
  render(<Copilot onSaved={onSaved} />);
  send("Sam est malade depuis dix jours");
  fireEvent.click(await screen.findByRole("button", { name: "Confirmer l'absence" }));
  await screen.findByText(/semaines suivantes/);
  expect(onSaved).toHaveBeenCalledWith(monday);
});

test("a peak is saved once confirmed", async () => {
  const data = { date: addDays(monday, 8), start: "14:00", end: "18:00", staff: 4 };
  replies = [{ event: { type: "peak", data } }];
  render(<Copilot onSaved={onSaved} />);
  send("Il faut quatre personnes mardi prochain après-midi");
  await screen.findByText(/de 14h à 18h, 4 personnes présentes/);
  fireEvent.click(screen.getByRole("button", { name: "Confirmer le renfort" }));
  await screen.findByText(/^C'est enregistré/);
  expect(saved).toEqual([data]);
  expect(onSaved).toHaveBeenCalledWith(addDays(monday, 7));
});

test("a swap over two weeks opens the first one and mentions the other", async () => {
  const data = {
    employee_id: "E1",
    date: addDays(monday, 15),
    other_employee_id: "E2",
    other_date: addDays(monday, 8),
  };
  replies = [{ event: { type: "swap", data } }];
  render(<Copilot onSaved={onSaved} />);
  send("Sam échange avec Lou");
  fireEvent.click(await screen.findByRole("button", { name: "Confirmer l'échange" }));
  await screen.findByText(/L'échange touche aussi la semaine du/);
  expect(saved).toEqual([data]);
  expect(onSaved).toHaveBeenCalledWith(addDays(monday, 7));
});

test("a request can be dropped before it is confirmed", async () => {
  replies = [{ event: { type: "absence", data: absence } }];
  render(<Copilot onSaved={onSaved} />);
  send("Sam est malade");
  await screen.findByRole("button", { name: "Confirmer l'absence" });

  fireEvent.click(screen.getByRole("button", { name: "Abandonner cette demande" }));
  replies = [{ question: "Qui est absent ?" }];
  send("une absence");
  await screen.findByText("Qui est absent ?");
  expect(asked[1]).toEqual({ text: "une absence" });
  screen.getByText("Abandonné");
  expect(saved).toEqual([]);
});

test("keeps the message when the copilot does not answer", async () => {
  replies = [503];
  render(<Copilot onSaved={onSaved} />);
  send("Sam est malade");
  expect((await screen.findByRole("alert")).textContent).toMatch(/ne répond pas/);
  expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("Sam est malade");
});

test("shows the sentence at once, and one that failed only in the field", async () => {
  replies = [503, { question: "Qui est absent ?" }];
  render(<Copilot onSaved={onSaved} />);
  const field = screen.getByRole<HTMLTextAreaElement>("textbox");
  send("Sam est malade");
  const log = within(screen.getByRole("log"));
  log.getByText("Sam est malade");
  log.getByText("Je vous lis…");
  expect(field.value).toBe("");

  await screen.findByRole("alert");
  expect(screen.queryByRole("log")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
  await screen.findByText("Qui est absent ?");
  expect(screen.getAllByText("Sam est malade")).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("Enter sends, Shift+Enter does not", async () => {
  replies = [{ question: "Qui est absent ?" }];
  render(<Copilot onSaved={onSaved} />);
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: "une absence" } });
  fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
  expect(asked).toEqual([]);
  fireEvent.keyDown(field, { key: "Enter" });
  await screen.findByText("Qui est absent ?");
  expect(document.activeElement).toBe(field);
});

test("a correction replaces the request, and goes with what was understood", async () => {
  const longer = { ...absence, end_date: addDays(monday, 11) };
  replies = [
    { event: { type: "absence", data: absence } },
    { event: { type: "absence", data: longer } },
  ];
  render(<Copilot onSaved={onSaved} />);
  send("Sam est malade");
  fireEvent.click(await screen.findByRole("button", { name: "Corriger" }));
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Une correction ?" }));
  send("plutôt jusqu'à vendredi");
  await screen.findByText("Corrigé ensuite");
  expect(asked[1]?.draft).toEqual({ type: "absence", data: absence });
  fireEvent.click(screen.getByRole("button", { name: "Confirmer l'absence" }));
  await screen.findByText(/^C'est enregistré/);
  expect(saved).toEqual([longer]);
});

test("a request that could not be saved is still there to confirm", async () => {
  saveStatus = 422;
  replies = [{ event: { type: "absence", data: absence } }];
  render(<Copilot onSaved={onSaved} />);
  send("Sam est malade");
  fireEvent.click(await screen.findByRole("button", { name: "Confirmer l'absence" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/échoué.*horaires fixes/);
  screen.getByRole("button", { name: "Confirmer l'absence" });
  expect(onSaved).not.toHaveBeenCalled();
  expect(getToasts()).toEqual([]);
});

test("examples name people of the team and only fill the field", async () => {
  render(<Copilot onSaved={onSaved} />);
  await screen.findByRole("button", { name: "Noa donne son lundi à Kim contre son mardi" });
  fireEvent.click(screen.getByRole("button", { name: "Sam est malade jusqu'à vendredi" }));
  expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe(
    "Sam est malade jusqu'à vendredi",
  );
  expect(asked).toEqual([]);
});

test("examples do without names when the team does not load", async () => {
  teamStatus = 500;
  render(<Copilot onSaved={onSaved} />);
  await screen.findByRole("button", { name: "Quelqu'un est malade jusqu'à vendredi" });
});
