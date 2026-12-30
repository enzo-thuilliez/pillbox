import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./Icon";
import { dismiss, dismissAll, getToasts, onToasts, type Toast } from "./toast";

const ICONS = { done: "check", info: "info", failure: "alert" } as const;

/** Long enough to read, and longer when there is something to click. */
const lifetime = ({ detail, action }: Toast) => (action ? 12_000 : detail ? 8000 : 5000);

export function Toaster() {
  const toasts = useSyncExternalStore(onToasts, getToasts);
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => dismissAll, []);
  useEffect(() => {
    const element = area.current;
    // A popover shows over an open dialog. Opened again, it goes back on top.
    if (!element?.showPopover) return;
    if (element.matches(":popover-open")) element.hidePopover();
    if (toasts.length > 0) element.showPopover();
  }, [toasts]);
  return (
    // Always there: screen readers only announce what changes in a region they know.
    <div
      ref={area}
      className="toaster"
      popover={"showPopover" in HTMLElement.prototype ? "manual" : undefined}
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function ToastCard({ toast }: { toast: Toast }) {
  const { id, tone, title, detail, action } = toast;
  const [held, setHeld] = useState(false);
  const life = lifetime(toast);
  const left = useRef(life);
  useEffect(() => {
    if (tone === "failure" || held) return;
    const start = Date.now();
    const timer = setTimeout(() => dismiss(id), left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - start;
    };
  }, [id, tone, held]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: pointing at it only gives more time to read
    <div
      className={`toast ${tone}`}
      role={tone === "failure" ? "alert" : undefined}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className="toast-capsule" aria-hidden="true">
        {tone !== "failure" && (
          <i
            style={{
              animationDuration: `${life}ms`,
              animationPlayState: held ? "paused" : "running",
            }}
          />
        )}
        <Icon name={ICONS[tone]} size={18} />
      </span>
      <div className="toast-text">
        <strong>{title}</strong>
        {detail && <span>{detail}</span>}
        {action && (
          <button
            type="button"
            className="small"
            onClick={() => {
              dismiss(id);
              action.run();
            }}
          >
            {action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        className="quiet icon-only"
        aria-label="Fermer le message"
        onClick={() => dismiss(id)}
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
