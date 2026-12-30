/** A corner of a pointy-top hexagon, clockwise from the top. */
export function corner(index: number, radius: number, cx = 0, cy = 0): [x: number, y: number] {
  const angle = (Math.PI / 3) * index - Math.PI / 2;
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
}

const round = (value: number) => Math.round(value * 100) / 100;

export function hexagonPath(radius: number, cx = 0, cy = 0): string {
  const corners = [0, 1, 2, 3, 4, 5].map((index) =>
    corner(index, radius, cx, cy).map(round).join(" "),
  );
  return `M${corners.join("L")}Z`;
}

/** One side of the hexagon, clockwise from the top: 0 is Monday and 5 is Saturday. */
export function sidePath(index: number, radius: number): string {
  // Stops short of the corners, so that the sides read as six separate days.
  const [ax, ay] = corner(index, radius);
  const [bx, by] = corner(index + 1, radius);
  const at = (part: number) => `${round(ax + (bx - ax) * part)} ${round(ay + (by - ay) * part)}`;
  return `M${at(0.11)}L${at(0.89)}`;
}
