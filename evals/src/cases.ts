import type { Draft, Event } from "@pillbox/schema";

/** An invented team (ADR-008). Two people share a first name, and one person has left. */
export const TEAM = [
  { id: "E1", name: "Alix Moreau", active: true },
  { id: "E2", name: "Bastien Leroy", active: true },
  { id: "E3", name: "Chloé Garnier", active: true },
  { id: "E4", name: "Dorian Faure", active: true },
  { id: "E5", name: "Elsa Petit", active: true },
  { id: "E6", name: "Elsa Roux", active: true },
  { id: "E7", name: "Hugo Blanc", active: false },
];

/** Every case is read on this day: Wednesday 4 March 2026, in the morning. */
export const NOW = new Date("2026-03-04T09:00:00+01:00");

/** What the copilot should answer. A `draft` holds what it knows before asking for the rest. */
export type Expected =
  { event: Event } | { draft: Draft } | { question: "not_understood" | "one_at_a_time" };

export interface Case {
  text: string;
  /** What the previous messages gave. */
  draft?: Draft;
  /** Any of these answers is right. */
  accept: [Expected, ...Expected[]];
}

type Data<Type extends Event["type"]> = Extract<Event, { type: Type }>["data"];

const absence = (
  employee_id: string,
  type: Data<"absence">["type"],
  start_date: string,
  end_date = start_date,
): Expected => ({ event: { type: "absence", data: { employee_id, type, start_date, end_date } } });
const hoursAway = (
  employee_id: string,
  type: Data<"absence">["type"],
  date: string,
  start_time: string,
  end_time: string,
): Expected => ({
  event: {
    type: "absence",
    data: { employee_id, type, start_date: date, end_date: date, start_time, end_time },
  },
});
const peak = (date: string, start: string, end: string, staff: number): Expected => ({
  event: { type: "peak", data: { date, start, end, staff } },
});
const swap = (
  employee_id: string,
  date: string,
  other_employee_id: string,
  other_date: string,
): Expected => ({
  event: { type: "swap", data: { employee_id, date, other_employee_id, other_date } },
});
const known = <Type extends Event["type"]>(type: Type, data: Partial<Data<Type>>) => ({
  draft: { type, data },
});

export const CASES: Record<string, Case[]> = {
  "complete absences": [
    {
      text: "Alix est malade du 9 au 11 mars",
      accept: [absence("E1", "sick", "2026-03-09", "2026-03-11")],
    },
    {
      text: "Bastien Leroy est en congés du lundi 16 au samedi 21 mars",
      accept: [absence("E2", "vacation", "2026-03-16", "2026-03-21")],
    },
    { text: "chloe est en arrêt maladie demain", accept: [absence("E3", "sick", "2026-03-05")] },
    {
      text: "Dorian est malade aujourd'hui et demain",
      accept: [absence("E4", "sick", "2026-03-04", "2026-03-05")],
    },
    {
      text: "Vacances pour Chloé la semaine prochaine, du lundi au vendredi",
      accept: [absence("E3", "vacation", "2026-03-09", "2026-03-13")],
    },
    {
      text: "Elsa Roux part en congé parental du 16 mars au 3 avril",
      accept: [absence("E6", "parental", "2026-03-16", "2026-04-03")],
    },
    {
      text: "Bastien a la grippe, il est arrêté de jeudi à samedi",
      accept: [absence("E2", "sick", "2026-03-05", "2026-03-07")],
    },
    {
      text: "Alix ne sera pas là mardi 10 mars, c'est pour une formation",
      accept: [absence("E1", "other", "2026-03-10")],
    },
    {
      text: "Dorian était malade lundi et mardi de cette semaine",
      accept: [absence("E4", "sick", "2026-03-02", "2026-03-03")],
    },
    {
      text: "Alix a un rendez-vous mardi 10 mars de 14h à 16h",
      accept: [hoursAway("E1", "other", "2026-03-10", "14:00", "16:00")],
    },
    {
      text: "Dorian est malade demain à partir de 16h",
      accept: [hoursAway("E4", "sick", "2026-03-05", "16:00", "19:30")],
    },
    {
      text: "Bastein est malade demain",
      accept: [absence("E2", "sick", "2026-03-05")],
    },
  ],
  "incomplete absences": [
    {
      // Saying "is sick" may or may not give the first day.
      text: "Alix est malade jusqu'à vendredi",
      accept: [
        absence("E1", "sick", "2026-03-04", "2026-03-06"),
        known("absence", { employee_id: "E1", type: "sick", end_date: "2026-03-06" }),
      ],
    },
    {
      text: "Bastien sera absent du 9 au 11 mars",
      accept: [
        known("absence", { employee_id: "E2", start_date: "2026-03-09", end_date: "2026-03-11" }),
      ],
    },
    {
      text: "Chloé part en vacances à partir du 16 mars",
      accept: [known("absence", { employee_id: "E3", type: "vacation", start_date: "2026-03-16" })],
    },
    {
      text: "Quelqu'un est malade vendredi",
      accept: [
        known("absence", { type: "sick", start_date: "2026-03-06", end_date: "2026-03-06" }),
      ],
    },
    {
      // Two people are called Elsa.
      text: "Elsa est malade du 9 au 10 mars",
      accept: [
        known("absence", { type: "sick", start_date: "2026-03-09", end_date: "2026-03-10" }),
      ],
    },
    {
      // Hugo has left the team.
      text: "Hugo est en congés le 12 mars",
      accept: [
        known("absence", { type: "vacation", start_date: "2026-03-12", end_date: "2026-03-12" }),
      ],
    },
  ],
  peaks: [
    {
      text: "Il faut 4 personnes mardi 10 mars de 14h à 18h",
      accept: [peak("2026-03-10", "14:00", "18:00", 4)],
    },
    {
      text: "Demain on doit être cinq en même temps entre 16h30 et 19h",
      accept: [peak("2026-03-05", "16:30", "19:00", 5)],
    },
    {
      text: "Grosse livraison lundi, prévois 3 personnes présentes de 8h30 à 10h",
      accept: [peak("2026-03-09", "08:30", "10:00", 3)],
    },
    {
      text: "Il nous faut du monde vendredi de 17h à 19h",
      accept: [known("peak", { date: "2026-03-06", start: "17:00", end: "19:00" })],
    },
    {
      text: "Je veux 4 personnes le samedi 14 mars",
      accept: [known("peak", { date: "2026-03-14", staff: 4 })],
    },
  ],
  swaps: [
    {
      text: "Alix échange son lundi 9 mars contre le mardi 10 mars de Bastien",
      accept: [swap("E1", "2026-03-09", "E2", "2026-03-10")],
    },
    {
      text: "Dorian donne son jeudi 12 à Chloé et prend son vendredi 13 en échange",
      accept: [swap("E4", "2026-03-12", "E3", "2026-03-13")],
    },
    {
      text: "Bastien voudrait échanger son samedi 7 mars avec Dorian",
      accept: [known("swap", { employee_id: "E2", date: "2026-03-07", other_employee_id: "E4" })],
    },
  ],
  "follow-ups": [
    {
      text: "congés",
      draft: known("absence", {
        employee_id: "E2",
        start_date: "2026-03-09",
        end_date: "2026-03-11",
      }).draft,
      accept: [absence("E2", "vacation", "2026-03-09", "2026-03-11")],
    },
    {
      text: "jusqu'au 20",
      draft: known("absence", { employee_id: "E3", type: "vacation", start_date: "2026-03-16" })
        .draft,
      accept: [absence("E3", "vacation", "2026-03-16", "2026-03-20")],
    },
    {
      text: "Elsa Petit",
      draft: known("absence", {
        type: "sick",
        start_date: "2026-03-09",
        end_date: "2026-03-10",
      }).draft,
      accept: [absence("E5", "sick", "2026-03-09", "2026-03-10")],
    },
    {
      text: "quatre",
      draft: known("peak", { date: "2026-03-06", start: "17:00", end: "19:00" }).draft,
      accept: [peak("2026-03-06", "17:00", "19:00", 4)],
    },
    {
      // A correction of a field that was already known, with one still missing.
      text: "non, c'est Dorian",
      draft: known("absence", { employee_id: "E1", type: "sick", start_date: "2026-03-09" }).draft,
      accept: [known("absence", { employee_id: "E4", type: "sick", start_date: "2026-03-09" })],
    },
  ],
  "nothing to extract": [
    { text: "Bonjour, comment ça va ?", accept: [{ question: "not_understood" }] },
    { text: "Quel temps fera-t-il demain ?", accept: [{ question: "not_understood" }] },
    { text: "Merci beaucoup !", accept: [{ question: "not_understood" }] },
    {
      text: "Alix est malade lundi 9 mars et Bastien est en congés mardi 10 mars",
      accept: [{ question: "one_at_a_time" }],
    },
  ],
};
