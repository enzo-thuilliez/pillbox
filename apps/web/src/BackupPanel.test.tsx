import type { Backup } from "@pillbox/schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BackupPanel } from "./BackupPanel";
import { Toaster } from "./ui/Toaster";

const backup: Backup = {
  version: 1,
  exported_at: "2026-03-09T08:00:00.000Z",
  employees: {
    E1: { name: "Sam", role: "student", hours_a: 8, hours_b: 8, active: true, notes: "" },
  },
  rules: {},
  absences: {},
  peaks: {},
  swaps: {},
  schedule: { A: {}, B: {} },
  cycle: null,
  extra_hours: [],
  special_days: [],
  week_versions: [],
};
const server = vi.fn<typeof fetch>();
const saved = vi.fn();
const onRestored = vi.fn();

beforeEach(() => {
  server.mockImplementation(async (_, init) =>
    init?.method === "GET" ? Response.json(backup) : new Response(null, { status: 204 }),
  );
  vi.stubGlobal("fetch", server);
  URL.createObjectURL = () => "blob:backup";
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved(this.download);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  for (const mock of [server, saved, onRestored]) mock.mockReset();
});

const choose = (content: string) =>
  fireEvent.change(screen.getByLabelText("Restaurer une sauvegarde"), {
    target: { files: [new File([content], "backup.json")] },
  });

test("restoring asks first, and keeps a copy of the current data", async () => {
  render(
    <>
      <BackupPanel onRestored={onRestored} />
      <Toaster />
    </>,
  );
  choose(JSON.stringify(backup));
  await screen.findByRole("button", { name: "Remplacer toutes les données" });
  expect(screen.getByRole("alert").textContent).toMatch(/9 mars 2026 \(1 personne, 0 règle/);
  expect(server).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(document.activeElement).toBe(screen.getByLabelText("Restaurer une sauvegarde"));

  choose(JSON.stringify(backup));

  fireEvent.click(await screen.findByRole("button", { name: "Remplacer toutes les données" }));
  await screen.findByText("La sauvegarde est restaurée.");
  expect(server.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "PUT"]);
  expect(JSON.parse(String(server.mock.lastCall?.[1]?.body))).toEqual(backup);
  // git ignores files with this ending (ADR-008).
  expect(saved).toHaveBeenCalledWith("pillbox-2026-03-09T08h00.real.json");
  expect(onRestored).toHaveBeenCalledOnce();
});

test("nothing is replaced when the copy fails or the file is not a backup", async () => {
  render(<BackupPanel onRestored={onRestored} />);
  choose('{"version": 1}');
  await screen.findByText(/pas une sauvegarde valide/);

  choose(JSON.stringify(backup));
  server.mockResolvedValue(new Response(null, { status: 500 }));
  fireEvent.click(await screen.findByRole("button", { name: "Remplacer toutes les données" }));
  await screen.findByText(/La restauration a échoué/);
  expect(server).toHaveBeenCalledOnce();
  expect(onRestored).not.toHaveBeenCalled();
});
