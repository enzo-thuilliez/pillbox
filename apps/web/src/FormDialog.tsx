import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { failureDetail } from "./failures";
import { Cross } from "./ui/Cross";
import { Icon } from "./ui/Icon";

interface Props {
  title: string;
  /** Next to the title: an icon, or the avatar of the person concerned. */
  icon: ReactNode;
  /** What this form is for, in one line. */
  detail: string;
  /** Saves; returns what to correct, if anything. Throwing means the save failed. */
  onSubmit: (fields: FormData) => Promise<string | undefined>;
  onClose: () => void;
  children: ReactNode;
  /** What the form amounts to, in sight whatever is scrolled. */
  summary?: ReactNode;
}

/** Where typing starts: the first field, or the choice already made in a list. */
const FIRST = ".sheet-body :is(select, textarea, button, input:not([type=radio]), input:checked)";

/** A modal form with its error message and its Cancel and Save buttons, always in sight. */
export function FormDialog({ title, icon, detail, onSubmit, onClose, children, summary }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [opener] = useState(() => document.activeElement);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    // Left to itself, the browser may choose the part that scrolls.
    dialog.current?.querySelector<HTMLElement>(FIRST)?.focus();
  }, []);
  // A dialog that is removed, not closed, leaves the focus nowhere.
  useEffect(
    () => () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    },
    [opener],
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError(undefined);
    setSaving(true);
    try {
      setError(await onSubmit(fields));
    } catch (cause) {
      setError(`Ce n'est pas enregistré. ${failureDetail(cause)}`);
    }
    setSaving(false);
  }

  return (
    <dialog
      ref={dialog}
      className="sheet"
      onClose={onClose}
      aria-labelledby={`${id}title`}
      aria-describedby={`${id}detail`}
    >
      <form onSubmit={submit}>
        <header className="sheet-head">
          <span className="sheet-icon" aria-hidden="true">
            {icon}
          </span>
          <div>
            <h2 id={`${id}title`}>{title}</h2>
            <p id={`${id}detail`}>{detail}</p>
          </div>
        </header>
        <div className="sheet-body">{children}</div>
        <footer className="sheet-foot">
          {summary}
          {error && (
            <p role="alert" className="sheet-error">
              <Icon name="alert" />
              <span>{error}</span>
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" className="primary" disabled={saving}>
              {saving && <Cross size={18} live />}
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
