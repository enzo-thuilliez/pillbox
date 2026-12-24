import { expect, test } from "vitest";
import { cutShifts, eventSchema, eventTools, readDraft } from "../src/index";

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

test("an absence of a few hours is on a single day, from one time to another", () => {
  const day = { employee_id: "E1", type: "other", start_date: "2026-03-03" };
  const hours = { start_time: "14:00", end_time: "16:00" };
  // The last day goes without saying, and null means unknown.
  const event = { type: "absence", data: { ...day, end_date: day.start_date, ...hours } };
  expect(readDraft("absence", { ...day, end_date: null, ...hours })).toEqual({ event });
  expect(readDraft("absence", { ...day, start_time: "14:00" })).toMatchObject({
    missing: ["end_time"],
  });
  expect(readDraft("absence", { ...day, ...hours, start_time: "14:20" })).toMatchObject({
    missing: ["start_time"],
  });
  const absence = event.data;
  expect(valid("absence", { ...absence, end_time: "14:00" })).toBe(false);
  expect(valid("absence", { ...absence, end_date: "2026-03-04" })).toBe(false);
});

test("hours away come out of the shifts", () => {
  const shifts = [
    { start: "08:30", end: "12:30" },
    { start: "14:00", end: "18:00" },
  ];
  expect(cutShifts(shifts, { start: "09:00", end: "10:00" })).toEqual([
    { start: "08:30", end: "09:00" },
    { start: "10:00", end: "12:30" },
    { start: "14:00", end: "18:00" },
  ]);
  expect(cutShifts(shifts, { start: "12:00", end: "18:00" })).toEqual([
    { start: "08:30", end: "12:00" },
  ]);
  expect(cutShifts(shifts, { start: "12:30", end: "14:00" })).toEqual(shifts);
});
