import { RINGS } from "./cross";

interface Props {
  size?: number;
  /** Waves of light run through it, as on the street. */
  live?: boolean;
  tone?: "led" | "alert";
}

/** The green cross. Decorative: the words next to it say what is going on. */
export function Cross({ size = 96, live = false, tone = "led" }: Props) {
  return (
    <svg
      className={`cross ${tone}${live ? " live" : ""}`}
      viewBox="0 0 130 130"
      width={size}
      height={size}
      aria-hidden="true"
    >
      {RINGS.map((dots, ring) => (
        <path key={dots} d={dots} style={{ "--ring": ring } as React.CSSProperties} />
      ))}
    </svg>
  );
}
