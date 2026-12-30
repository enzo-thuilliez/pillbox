import type { Role } from "@pillbox/schema";

/** The mark of the app: a capsule in two halves, morning and afternoon. */
export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg className="mark" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <g transform="rotate(-45 24 24)">
        <path className="mark-morning" d="M24 13H13a11 11 0 0 0 0 22h11z" />
        <path className="mark-afternoon" d="M24 13h11a11 11 0 0 1 0 22H24z" />
        <path className="mark-shine" d="M12 18.500h7M29 18.500h6" />
      </g>
    </svg>
  );
}

/** A person as a capsule in the colour of their role, with their initial. */
export function Avatar({ name, role }: { name: string; role: Role }) {
  return (
    <span className={`avatar ${role}`} aria-hidden="true">
      {name.trim().charAt(0).toLocaleUpperCase("fr-FR")}
    </span>
  );
}

/** What a compartment holds. */
export type Slot = "full" | "empty" | "closed" | "away" | "changed";

interface TrayProps {
  /** Monday to Saturday, each day as [morning, afternoon]. */
  days: [Slot, Slot][];
  role?: Role;
  /** Read aloud in place of the drawing. Without it the tray is decorative. */
  label?: string;
}

/** A week as a small pill organiser: six days, morning above afternoon. */
export function Tray({ days, role, label }: TrayProps) {
  const accessible = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <span className={role ? `tray ${role}` : "tray"} {...accessible}>
      {days.map(([morning, afternoon], day) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a day is its position
        <span key={day}>
          <i className={morning} />
          <i className={afternoon} />
        </span>
      ))}
    </span>
  );
}
