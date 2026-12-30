import { type Backup, backupSchema } from "@pillbox/schema";
import { type ChangeEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { getBackup, putBackup } from "./api";
import { formatLongDate } from "./dates";
import { Cross } from "./ui/Cross";
import { Icon } from "./ui/Icon";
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
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const question = useRef<HTMLDivElement>(null);
  // The question shows up below the button that was used: go there. At once: a later effect would
  // take the focus back from someone who cancels quickly.
  useLayoutEffect(() => {
    if (chosen) question.current?.focus();
  }, [chosen]);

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

  const copy = () =>
    run(async () => {
      await download();
      toast.done({
        title: "La sauvegarde est téléchargée.",
        detail: "Elle contient les vrais noms : gardez-la en lieu sûr.",
      });
    }, "Le téléchargement a échoué. Réessayez.");

  function cancel() {
    setChosen(undefined);
    input.current?.focus();
  }

  return (
    <section className="backup" aria-label="Sauvegarde">
      <h2>Sauvegarde</h2>
      <p className="hint">
        Un fichier avec toute l'équipe, les règles, les absences et les plannings. Il contient les
        vrais noms : gardez-le en lieu sûr.
      </p>
      <div className="backup-ways">
        <div className="backup-way">
          <h3>Mettre à l'abri</h3>
          <p id={`${id}save`}>Enregistre tout dans un fichier, sur cet appareil.</p>
          <button type="button" disabled={busy} aria-describedby={`${id}save`} onClick={copy}>
            <Icon name="download" />
            Télécharger une sauvegarde
          </button>
        </div>
        <div className="backup-way">
          <h3>Revenir en arrière</h3>
          <p id={`${id}restore`}>
            Choisissez un fichier de sauvegarde, ou déposez-le ici. On vous demandera de confirmer.
          </p>
          {/* The field covers the zone: a click opens the files, and one can be dropped on it. */}
          <div className="dropzone">
            <Icon name="upload" />
            <label htmlFor={`${id}file`}>Restaurer une sauvegarde</label>
            <input
              ref={input}
              id={`${id}file`}
              type="file"
              accept=".json,application/json"
              aria-describedby={`${id}restore`}
              disabled={busy}
              onChange={choose}
            />
          </div>
        </div>
      </div>
      {message && (
        <p role={message.role} className="backup-message">
          <Icon name="alert" />
          <span>{message.text}</span>
        </p>
      )}
      {chosen && (
        <div ref={question} className="backup-confirm" tabIndex={-1}>
          <h3>Tout remplacer ?</h3>
          <p role="alert">
            Remplacer <strong>toutes</strong> les données actuelles par la sauvegarde du{" "}
            {formatLongDate(chosen.exported_at.slice(0, 10))} (
            {count(chosen.employees, "personne", "personnes")},{" "}
            {count(chosen.rules, "règle", "règles")},{" "}
            {count(chosen.absences, "absence", "absences")}) ?
          </p>
          <ol>
            <li>Une copie des données actuelles est d'abord téléchargée.</li>
            <li>
              L'équipe, les règles, les absences et les plannings d'aujourd'hui sont effacés, puis
              remplacés par ceux du fichier.
            </li>
            <li>Pour revenir en arrière, restaurez la copie de l'étape 1.</li>
          </ol>
          <div className="row">
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() => restore(chosen)}
            >
              {busy && <Cross size={18} live />}
              Remplacer toutes les données
            </button>
            <button type="button" disabled={busy} onClick={cancel}>
              Annuler
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
