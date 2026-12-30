import type { Employee } from "@pillbox/schema";

/** Without the team, each one still leads to a question from the copilot: "Qui ?" */
const ANYONE = {
  sick: "Quelqu'un est malade jusqu'à vendredi",
  away: "Quelqu'un est en congé la semaine prochaine",
  swap: "Deux personnes échangent un jour de travail",
};

const firstName = ({ name }: Employee) => name.trim().split(/\s+/)[0];

/** Requests to start from, with people of the team when it is known. */
export function exampleRequests(employees: Employee[]): string[] {
  const active = employees.filter((employee) => employee.active);
  // Same role, and no fixed hours: a swap the API accepts.
  const [giver, taker] =
    (["technician", "pharmacist", "student"] as const)
      .map((role) => active.filter((employee) => employee.role === role))
      .find((people) => people.length > 1) ?? [];
  const others = active.filter((employee) => employee !== giver && employee !== taker);
  const [sick, away] = others.length > 1 ? others : active;
  return [
    sick ? `${firstName(sick)} est malade jusqu'à vendredi` : ANYONE.sick,
    away ? `${firstName(away)} est en congé la semaine prochaine` : ANYONE.away,
    "Il faut 4 personnes mardi de 9h à 12h",
    giver && taker
      ? `${firstName(giver)} donne son lundi à ${firstName(taker)} contre son mardi`
      : ANYONE.swap,
  ];
}
