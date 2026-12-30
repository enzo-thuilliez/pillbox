import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Toaster } from "./Toaster";
import { toast } from "./toast";

beforeEach(() => {
  vi.useFakeTimers();
  render(<Toaster />);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

test("a message leaves by itself, but waits while it is read", () => {
  act(() => toast.done("C'est enregistré."));
  const card = screen.getByText("C'est enregistré.");
  pass(4000);
  fireEvent.pointerEnter(card);
  pass(60_000);
  expect(screen.queryByText("C'est enregistré.")).not.toBeNull();
  fireEvent.pointerLeave(card);
  pass(900);
  expect(screen.queryByText("C'est enregistré.")).not.toBeNull();
  pass(200);
  expect(screen.queryByText("C'est enregistré.")).toBeNull();
});

test("a failure stays until it is dismissed, and shows once", () => {
  act(() => toast.failure({ title: "Raté.", detail: "Réessayez." }));
  act(() => toast.failure({ title: "Raté.", detail: "Réessayez." }));
  pass(600_000);
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Fermer le message" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the action of a message runs once", () => {
  const run = vi.fn();
  act(() => toast.done({ title: "Supprimé.", action: { label: "Annuler", run } }));
  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  expect(run).toHaveBeenCalledOnce();
  expect(screen.queryByText("Supprimé.")).toBeNull();
});
