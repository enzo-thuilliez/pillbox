import type { Draft } from "@pillbox/schema";

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });
const weekday = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long" });

/** One line per day from last week to five weeks ahead: models are poor at date arithmetic. */
function calendar(now: Date): string {
  // From noon, so that a change to or from summer time cannot skip a day.
  const noon = Date.parse(`${isoDate.format(now)}T12:00:00Z`);
  return Array.from({ length: 43 }, (_, index) => {
    const day = new Date(noon + (index - 7) * DAY_MS);
    const today = index === 7 ? " (aujourd'hui)" : "";
    return `${weekday.format(day)} ${isoDate.format(day)}${today}`;
  }).join("\n");
}

/** The system prompt. It receives employee IDs, never names (ADR-007). */
export const systemPrompt = (now: Date, draft?: Draft) =>
  `Tu aides une pharmacie à gérer le planning de son équipe. Tu transformes le message de l'utilisateur en un appel d'outil. Tu ne proposes jamais de planning.

Règles :
- Les employés sont désignés par un identifiant, par exemple E3. Recopie-le tel quel.
- Ne remplis que ce que le message dit clairement. N'invente rien : laisse de côté tout champ absent ou douteux, il sera demandé ensuite.
- « quelqu'un » n'est pas un identifiant : laisse alors le champ de côté.
- Une absence d'un seul jour commence et finit le même jour. « Jusqu'à jeudi » inclut jeudi.
- start_time et end_time ne servent qu'à une absence de quelques heures, un seul jour : « mardi de 14h à 16h ». « Le matin » va de 08:30 à 13:00, « l'après-midi » de 13:00 à 19:30, « à partir de 16h » finit à 19:30.
- Un jour de la semaine sans date désigne le prochain à venir, aujourd'hui compris.
- Les heures sont au format HH:MM, à l'heure pile ou à la demie.
- Si le message ne correspond à aucun outil, n'appelle aucun outil.

Calendrier :
${calendar(now)}${
  draft
    ? `

Demande en cours (${draft.type}), que ce message complète ou corrige : ${JSON.stringify(draft.data)}
Appelle l'outil avec les seuls champs que ce message apporte ou change.`
    : ""
}`;
