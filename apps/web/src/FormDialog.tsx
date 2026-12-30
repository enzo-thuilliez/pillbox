import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { failureDetail } from "./failures";

interface Props {
  title: string;
  /** Saves; returns what to correct, if anything. Throwing means the save failed. */
  onSubmit: (fields: FormData) => Promise<string | undefined>;
  onClose: () => void;
  children: ReactNode;
}

/** A modal form with its error message and its Cancel and Save buttons. */
export function FormDialog({ title, onSubmit, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => dialog.current?.showModal(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      setError(await onSubmit(new FormData(event.currentTarget)));
    } catch (cause) {
      setError(`Ce n'est pas enregistré. ${failureDetail(cause)}`);
    }
    setSaving(false);
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby={titleId}>
      <form onSubmit={submit} className="stacked">
        <h2 id={titleId}>{title}</h2>
        {children}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
