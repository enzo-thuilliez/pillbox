import { expect, test } from "vitest";
import { eventSchema, eventTools, readDraft } from "../src/index";

const valid = (type: string, data: unknown) => eventSchema.safeParse({ type, data }).success;

test("each event type requires its own fields", () => {
  const absence = {
    employee_id: "E1",
    type: "sick",
    start_date: "2026-03-02",
    end_date: "2026-03-05",
  };
  const peak = { date: "2026-03-02", start: "17:00", end: "19:00", staff: 4 };
  const swap = {
    employee_id: "E1",
    date: "2026-03-02",
    other_employee_id: "E2",
    other_date: "2026-03-03",
  };
  expect(valid("absence", absence)).toBe(true);
  expect(valid("peak", peak)).toBe(true);
  expect(valid("swap", swap)).toBe(true);
  expect(valid("swap", peak)).toBe(false);
  expect(valid("peak", { ...peak, end: "17:00" })).toBe(false);
  expect(valid("swap", { ...swap, other_employee_id: "E1" })).toBe(false);
  expect(valid("swap", { ...swap, other_date: swap.date })).toBe(false);
});

test("an event names employees by ID only (ADR-007)", () => {
  const swap = { date: "2026-03-02", other_employee_id: "E2", other_date: "2026-03-03" };
  expect(valid("swap", { ...swap, employee_id: "Sam" })).toBe(false);
});

test("a draft keeps its valid fields and lists the ones to ask for", () => {
  const known = { employee_id: "E1", start_date: "2026-03-02" };
  expect(readDraft("absence", { ...known, end_date: "jeudi", mood: "bad" })).toEqual({
    data: known,
    missing: ["type", "end_date"],
  });
  expect(readDraft("peak", {})).toEqual({ data: {}, missing: ["date", "start", "end", "staff"] });
});

test("a complete draft is an event, unless its fields contradict each other", () => {
  const data = { employee_id: "E1", type: "sick", start_date: "2026-03-02" };
  expect(readDraft("absence", { ...data, end_date: "2026-03-05" })).toEqual({
    event: { type: "absence", data: { ...data, end_date: "2026-03-05" } },
  });
  expect(readDraft("absence", { ...data, end_date: "2026-03-01" })).toEqual({
    data,
    missing: ["end_date"],
  });
});

test("there is one tool per event type, and none forces the model to guess", () => {
  expect(eventTools.map((tool) => tool.name)).toEqual(
    eventSchema.options.map((option) => option.shape.type.value),
  );
  for (const { parameters } of eventTools) {
    expect(parameters).toMatchObject({ type: "object", additionalProperties: false });
    expect(parameters).not.toHaveProperty("required");
  }
});
