/** The sign of a French pharmacy: a cross of LEDs, 13 by 13, with arms 5 wide. */
export const SIZE = 13;
const ARM = 4;

export interface Led {
  x: number;
  y: number;
  /** From 0 at the centre to 6 at the tips. */
  ring: number;
}

export const LEDS: Led[] = Array.from({ length: SIZE * SIZE }, (_, index) => ({
  x: index % SIZE,
  y: Math.floor(index / SIZE),
}))
  .filter(({ x, y }) => (x >= ARM && x < SIZE - ARM) || (y >= ARM && y < SIZE - ARM))
  .map(({ x, y }) => ({ x, y, ring: Math.max(Math.abs(x - 6), Math.abs(y - 6)) }));

/** The LEDs of each ring as one path of round dots, to draw them with few elements. */
export const RINGS = Array.from({ length: 7 }, (_, ring) =>
  LEDS.filter((led) => led.ring === ring)
    .map(({ x, y }) => `M${x * 10 + 5} ${y * 10 + 5}h0`)
    .join(""),
);
