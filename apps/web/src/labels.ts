import type { Absence, Day, Holiday, Objective, Role, Rule } from "@pillbox/schema";

export const DAY_LABELS: Record<Day, string> = {
  monday: "Lundi",
  tuesday: "Mardi",
  wednesday: "Mercredi",
  thursday: "Jeudi",
  friday: "Vendredi",
  saturday: "Samedi",
};

export const HOLIDAY_LABELS: Record<Holiday, string> = {
  new_year: "Jour de l'an",
  easter_monday: "Lundi de Pâques",
  labour_day: "Fête du Travail",
  victory_day: "Victoire de 1945",
  ascension: "Ascension",
  whit_monday: "Lundi de Pentecôte",
  bastille_day: "Fête nationale",
  assumption: "Assomption",
  all_saints: "Toussaint",
  armistice: "Armistice de 1918",
  christmas: "Noël",
};

export const ROLE_LABELS: Record<Role, string> = {
  pharmacist: "Pharmacien·ne",
  technician: "Préparateur·rice",
  student: "Étudiant·e",
  packer: "Conditionneur·euse",
};

export const ABSENCE_LABELS: Record<Absence["type"], string> = {
  vacation: "Congés",
  sick: "Maladie",
  parental: "Congé parental",
  other: "Autre",
};

export const OBJECTIVE_LABELS: Record<Objective, string> = {
  fewest_changes: "Le moins de changements",
  shared_changes: "Changements répartis",
  even_days: "Journées moins longues",
};

/** What each option favours, and at what price. */
export const OBJECTIVE_HINTS: Record<Objective, string> = {
  fewest_changes: "Modifie le moins de journées possible, quitte à écarter des préférences.",
  shared_changes: "Limite les heures modifiées par personne, quitte à toucher plus de journées.",
  even_days: "Raccourcit les plus longues journées, au prix de plus de changements.",
};

export const RULE_LABELS: Record<Rule["type"], string> = {
  unavailable: "Indisponible",
  not_after: "Pas après une heure",
  not_before: "Pas avant une heure",
  day_off: "Jour de repos",
  max_daily_hours: "Maximum d'heures par jour",
  must_be_present: "Doit être là",
};

export const PRIORITY_LABELS: Record<Rule["priority"], string> = {
  mandatory: "Obligatoire",
  high: "Très important",
  medium: "Important",
  low: "Si possible",
};

type Moment = Extract<Rule, { type: "unavailable" }>["moment"];

export const MOMENT_LABELS: Record<Moment, string> = {
  all_day: "Toute la journée",
  morning: "Le matin",
  afternoon: "L'après-midi",
};
