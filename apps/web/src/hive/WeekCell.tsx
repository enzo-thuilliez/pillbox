import type { ReactNode } from "react";
import { hexagonPath, sidePath } from "./geometry";

/** What a side says about its day. */
export type Side = "on" | "off" | "away" | "closed" | "changed";

interface Props {
  /** Monday to Saturday, clockwise from the top. */
  sides: Side[];
  /** Colours the inside. */
  tone?: "honey" | "pharmacist" | "technician" | "student" | "packer" | "night" | "alert";
  size?: number;
  children?: ReactNode;
  /** Read aloud in place of the drawing. Without it the cell is decorative. */
  label?: string;
}

/** The mark of the app: one cell is one week, one side is one day. */
export function WeekCell({ sides, tone = "honey", size = 44, children, label }: Props) {
  const accessible = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <span
      className={`week-cell tone-${tone}`}
      style={{ width: size, height: size }}
      {...accessible}
    >
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        <path className="cell-body" d={hexagonPath(35)} />
        {sides.map((side, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a side is its position
          <path key={index} className={`cell-side ${side}`} d={sidePath(index, 45)} />
        ))}
      </svg>
      {children && <span className="cell-text">{children}</span>}
    </span>
  );
}

export const FULL_WEEK: Side[] = ["on", "on", "on", "on", "on", "on"];
