import type { Day, Employee, Schedule, Shift, Week } from "@pillbox/schema";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init);
  if (!response.ok) throw new Error(`${init?.method ?? "GET"} ${path}: ${response.status}`);
  return response.json();
}

export const getEmployees = () => request<Employee[]>("/employees");

export const getSchedule = () => request<Schedule>("/schedule");

export const putDay = (week: Week, employeeId: string, day: Day, shifts: Shift[]) =>
  request<Shift[]>(`/schedule/${week}/${employeeId}/${day}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(shifts),
  });
