import type {
  Absence,
  AbsenceInput,
  AcceptHours,
  Backup,
  CopilotReply,
  CopilotRequest,
  Cycle,
  Day,
  Employee,
  EmployeeInput,
  Explanation,
  Objective,
  Option,
  Peak,
  PeakInput,
  Rule,
  RuleInput,
  Schedule,
  Shift,
  Swap,
  SwapInput,
  Week,
  WeekPlan,
} from "@pillbox/schema";

/**
 * The API refused or failed; `code` is its `error` field, e.g. `cycle_not_set`. Without an answer,
 * it is `offline` or `unreachable`.
 */
export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    ...(body !== undefined && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  }).catch(() => {
    throw new ApiError(navigator.onLine ? "unreachable" : "offline");
  });
  if (!response.ok) {
    const answer: { error?: string } = await response.json().catch(() => ({}));
    throw new ApiError(answer.error ?? "unknown");
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const getEmployees = () => request<Employee[]>("/employees");
export const addEmployee = (employee: EmployeeInput) =>
  request<Employee>("/employees", "POST", employee);
export const putEmployee = (id: string, employee: EmployeeInput) =>
  request<Employee>(`/employees/${id}`, "PUT", employee);

export const getRules = () => request<Rule[]>("/rules");
export const addRule = (rule: RuleInput) => request<Rule>("/rules", "POST", rule);
export const putRule = (id: string, rule: RuleInput) => request<Rule>(`/rules/${id}`, "PUT", rule);
export const deleteRule = (id: string) => request<void>(`/rules/${id}`, "DELETE");

export const getSchedule = () => request<Schedule>("/schedule");
export const putDay = (week: Week, employeeId: string, day: Day, shifts: Shift[]) =>
  request<Shift[]>(`/schedule/${week}/${employeeId}/${day}`, "PUT", shifts);

export const getAbsences = () => request<Absence[]>("/absences");
export const addAbsence = (absence: AbsenceInput) => request<Absence>("/absences", "POST", absence);
export const deleteAbsence = (id: string) => request<void>(`/absences/${id}`, "DELETE");

export const getPeaks = () => request<Peak[]>("/peaks");
export const addPeak = (peak: PeakInput) => request<Peak>("/peaks", "POST", peak);
export const deletePeak = (id: string) => request<void>(`/peaks/${id}`, "DELETE");

export const getSwaps = () => request<Swap[]>("/swaps");
export const addSwap = (swap: SwapInput) => request<Swap>("/swaps", "POST", swap);
export const deleteSwap = (id: string) => request<void>(`/swaps/${id}`, "DELETE");

export const getBackup = () => request<Backup>("/backup");
export const putBackup = (backup: Backup) => request<void>("/backup", "PUT", backup);

export const askCopilot = (message: CopilotRequest) =>
  request<CopilotReply>("/copilot", "POST", message);

export const getSolver = () => request<{ ready: boolean }>("/solver");

export const putCycle = (cycle: Cycle) => request<Cycle>("/cycle", "PUT", cycle);
export const getWeek = (monday: string) => request<WeekPlan>(`/weeks/${monday}`);
export const askOption = (monday: string, objective: Objective) =>
  request<Option>(`/weeks/${monday}/options/${objective}`, "POST");
export const explainWeek = (monday: string) =>
  request<Explanation>(`/weeks/${monday}/explain`, "POST");
export const putDayStatus = (monday: string, day: Day, closed: boolean) =>
  request<void>(`/weeks/${monday}/days/${day}`, "PUT", { closed });
export const acceptHours = (monday: string, hours: AcceptHours) =>
  request<WeekPlan>(`/weeks/${monday}/extra-hours`, "POST", hours);
export const deleteHours = (monday: string, employeeId: string) =>
  request<void>(`/weeks/${monday}/extra-hours/${employeeId}`, "DELETE");
export const applyOption = (monday: string, objective: Objective) =>
  request<WeekPlan>(`/weeks/${monday}/options/${objective}/apply`, "POST");
export const undoWeek = (monday: string) => request<WeekPlan>(`/weeks/${monday}/undo`, "POST");
