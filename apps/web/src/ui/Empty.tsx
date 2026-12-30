import type { ReactNode } from "react";
import { type Slot, Tray } from "./Capsule";

const DAYS = Array.from({ length: 6 }, (): [Slot, Slot] => ["empty", "empty"]);

interface Props {
  title: string;
  detail: string;
  /** The button or link of the next step. */
  children?: ReactNode;
}

/** An empty pill box, in place of a list with nothing in it: says what to do next. */
export function Empty({ title, detail, children }: Props) {
  return (
    <section className="empty-state">
      <Tray days={DAYS} />
      <h2>{title}</h2>
      <p>{detail}</p>
      {children}
    </section>
  );
}
