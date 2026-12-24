import type { Absence, Day, Objective, Role } from "@pillbox/schema";

export const DAY_LABELS: Record<Day, string> = {
  monday: "Lundi",
  tuesday: "Mardi",
  wednesday: "Mercredi",
  thursday: "Jeudi",
  friday: "Vendredi",
  saturday: "Samedi",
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
