import { RINGS } from "./cross";

interface Props {
  size?: number;
  /** Waves of light run through it, as on the street. */
  live?: boolean;
  /** The sign is out: something does not work. Never red, which is the protected emblem of the Red Cross. */
  out?: boolean;
}

/** The green cross. Decorative: the words next to it say what is going on. */
export function Cross({ size = 96, live = false, out = false }: Props) {
  return (
    <svg
      className={`cross${live ? " live" : ""}${out ? " out" : ""}`}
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
