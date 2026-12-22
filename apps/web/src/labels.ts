import type { Day, Role } from "@pillbox/schema";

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
