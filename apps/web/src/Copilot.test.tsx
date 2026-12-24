import type { CopilotReply, CopilotRequest } from "@pillbox/schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Copilot } from "./Copilot";
import { addDays, currentMonday } from "./dates";

const monday = currentMonday();
const absence = {
  employee_id: "E1",
  type: "sick",
  start_date: addDays(monday, 7),
  end_date: addDays(monday, 9),
} as const;
const { end_date: _end, ...unfinished } = absence;

let replies: (CopilotReply | number)[];
const asked: CopilotRequest[] = [];
const saved: unknown[] = [];
const onSaved = vi.fn();

beforeEach(() => {
  asked.length = 0;
  saved.length = 0;
  onSaved.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (url, init) => {
      if (url === "/api/employees")
        return Response.json([
          { id: "E1", name: "Sam" },
          { id: "E2", name: "Lou" },
        ]);
      const body = JSON.parse(String(init?.body));
      if (url !== "/api/copilot") {
        saved.push(body);
        return Response.json({ id: "A1", ...body });
      }
      asked.push(body);
      const reply = replies.shift();
      return typeof reply === "number"
        ? new Response(null, { status: reply })
        : Response.json(reply);
    }),
  );
});

afterEach(() => {
  cleanup();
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
  await screen.findByText(/^Sam : maladie, du lun\./);
  expect(asked[1]).toEqual({ text: "mercredi", draft });
  expect(saved).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Confirmer l'absence" }));
  await screen.findByText(/^C'est enregistré/);
  expect(saved).toEqual([absence]);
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
});

test("keeps the message when the copilot does not answer", async () => {
  replies = [503];
  render(<Copilot onSaved={onSaved} />);
  send("Sam est malade");
  expect((await screen.findByRole("alert")).textContent).toMatch(/ne répond pas/);
  expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("Sam est malade");
});
