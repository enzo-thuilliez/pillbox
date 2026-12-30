import { ApiError } from "./api";
import { toast } from "./ui/toast";

/** What each refusal of the API means for the user, and what to do about it. */
const DETAILS: Record<string, string> = {
  offline: "Vous n'êtes plus connecté·e à Internet. Vérifiez la connexion, puis réessayez.",
  unreachable:
    "Le serveur ne répond pas. Réessayez dans un instant. Si cela dure, rechargez la page : votre connexion a peut-être expiré.",
  unauthorized: "Votre connexion a expiré. Rechargez la page pour vous reconnecter.",
  not_found:
    "Cet élément n'existe plus : quelqu'un l'a peut-être déjà supprimé. Rechargez la page.",
  unknown_employee: "Cette personne n'existe plus dans l'équipe. Rechargez la page.",
  bad_request: "Une information n'est pas acceptée. Vérifiez ce que vous avez saisi.",
  invalid: "Une information n'est pas acceptée. Vérifiez ce que vous avez saisi.",
  internal: "Le serveur a rencontré un problème. Réessayez dans une minute.",
  option_outdated:
    "Les absences, les renforts, les échanges, les heures ou les jours fermés ont changé depuis cette proposition. Relancez le calcul.",
  weekly_limit: "Quelqu'un dépasserait 48 h dans la semaine, la limite légale.",
  solver_unavailable: "Le service de calcul ne répond pas. Réessayez dans une minute.",
  llm_unavailable: "Le copilote ne répond pas. Réessayez, ou passez par les formulaires.",
  fixed_hours: "Un·e conditionneur·euse a des horaires fixes : cet échange n'est pas possible.",
};

export const failureDetail = (cause: unknown) =>
  (cause instanceof ApiError && DETAILS[cause.code]) || "Réessayez dans un instant.";

/** Says that an action failed. `title` names it: "L'absence n'a pas été supprimée." */
export const reportFailure = (title: string, cause: unknown) =>
  toast.failure({ title, detail: failureDetail(cause) });
