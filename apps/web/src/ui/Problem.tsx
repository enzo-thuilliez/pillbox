import { Cross } from "./Cross";
import { Icon } from "./Icon";

interface Props {
  title: string;
  detail: string;
  onRetry?: () => void;
}

/** In place of what could not be shown: what happened, what to do, and a button to do it. */
export function Problem({ title, detail, onRetry }: Props) {
  return (
    <section className="problem" role="alert">
      <Cross out size={84} />
      <h2>{title}</h2>
      <p>{detail}</p>
      {onRetry && (
        <button type="button" className="primary" onClick={onRetry}>
          <Icon name="retry" />
          Réessayer
        </button>
      )}
    </section>
  );
}
