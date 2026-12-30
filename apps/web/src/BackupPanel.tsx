import { type Backup, backupSchema } from "@pillbox/schema";
import { type ChangeEvent, useState } from "react";
import { getBackup, putBackup } from "./api";
import { formatLongDate } from "./dates";
import { toast } from "./ui/toast";

/** `.real.json` files are ignored by git: this one holds names (ADR-008). */
async function download() {
  const backup = await getBackup();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
  );
  link.download = `pillbox-${backup.exported_at.slice(0, 16).replace(":", "h")}.real.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

const count = (items: object, one: string, many: string) => {
  const { length } = Object.keys(items);
  return `${length} ${length > 1 ? many : one}`;
};

/** Saves everything in a file, and brings it back. */
export function BackupPanel({ onRestored }: { onRestored: () => void }) {
  /** The chosen file, until the user confirms. */
  const [chosen, setChosen] = useState<Backup>();
  const [message, setMessage] = useState<{ role: "alert" | "status"; text: string }>();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>, failure: string) {
    setMessage(undefined);
    setBusy(true);
    try {
      await action();
    } catch {
      setMessage({ role: "alert", text: failure });
    }
    setBusy(false);
  }

  const choose = ({ target }: ChangeEvent<HTMLInputElement>) =>
    run(async () => {
      const file = target.files?.[0];
      // So that choosing the same file again still counts as a change.
      target.value = "";
      setChosen(undefined);
      if (file) setChosen(backupSchema.parse(JSON.parse(await file.text())));
    }, "Ce fichier n'est pas une sauvegarde valide. Rien n'a changé.");

  const restore = (backup: Backup) =>
    run(async () => {
      await download();
      await putBackup(backup);
      setChosen(undefined);
      toast.done("La sauvegarde est restaurée.");
      onRestored();
    }, "La restauration a échoué. Vérifiez l'équipe ci-dessus avant de réessayer.");

  return (
    <section className="panel backup" aria-label="Sauvegarde">
      <h2>Sauvegarde</h2>
      <p>
        Un fichier avec toute l'équipe, les règles, les absences et les plannings. Il contient les
        vrais noms : gardez-le en lieu sûr.
      </p>
      {message && <p role={message.role}>{message.text}</p>}
      {chosen ? (
        <>
          <p role="alert">
            Remplacer <strong>toutes</strong> les données actuelles par la sauvegarde du{" "}
            {formatLongDate(chosen.exported_at.slice(0, 10))} (
            {count(chosen.employees, "personne", "personnes")},{" "}
            {count(chosen.rules, "règle", "règles")},{" "}
            {count(chosen.absences, "absence", "absences")}) ? Une copie des données actuelles est
            d'abord téléchargée.
          </p>
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => restore(chosen)}
            >
              Remplacer toutes les données
            </button>
            <button type="button" disabled={busy} onClick={() => setChosen(undefined)}>
              Annuler
            </button>
          </div>
        </>
      ) : (
        <div className="row">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await download();
                toast.done({
                  title: "La sauvegarde est téléchargée.",
                  detail: "Elle contient les vrais noms : gardez-la en lieu sûr.",
                });
              }, "Le téléchargement a échoué. Réessayez.")
            }
          >
            Télécharger une sauvegarde
          </button>
          <label className="field">
            Restaurer une sauvegarde
            <input type="file" accept=".json,application/json" disabled={busy} onChange={choose} />
          </label>
        </div>
      )}
    </section>
  );
}
