/** Line icons on a 24-point grid, drawn with straight strokes like the comb. */
const PATHS = {
  week: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3M14 14h2",
  reference: "M12 2l8.7 5v10L12 22l-8.7-5V7zM12 7v5l4 2.3",
  team: "M9 11l-3.5-2V5L9 3l3.5 2v4zM2.5 20v-3L9 13.5l6.5 3.5v3M16 4l3 1.7v3.6L16 11M18 14l3.5 2v4",
  rules: "M4 5l2 2 3-4M4 12l2 2 3-4M4 19l2 2 3-4M12 5h8M12 12h8M12 19h8",
  plus: "M12 5v14M5 12h14",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7",
  alert: "M12 3l9.5 17h-19zM12 10v4M12 17v.5",
  info: "M12 2l8.7 5v10L12 22l-8.7-5V7zM12 11v6M12 7v.5",
  print: "M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z",
  download: "M12 3v12M7 10l5 5 5-5M4 20h16",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  undo: "M8 5L4 9l4 4M4 9h11l5 4v3l-3 3H9",
  swap: "M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4",
  away: "M9 11l-3.5-2V5L9 3l3.5 2v4zM2.5 20v-3L9 13.5l5 2.7M16 16l5 5M21 16l-5 5",
  peak: "M3 20h18M6 20v-6M10 20V9M14 20V4M18 20v-9",
  closed: "M6 11h12v9H6zM8.5 11V6l3.5-3 3.5 3v5M12 14v3",
  edit: "M4 20l1-5L16 4l4 4L9 19zM13 7l4 4",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14M10.5 11v6M13.5 11v6",
  send: "M4 12L20 4l-4 16-4-7z",
  spark: "M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z",
  retry: "M19 5v5h-5M19 10l-3-4-5-1.5L5.5 8 4 13l3 5 5 1.5 5-2.5",
  pause: "M9 5v14M15 5v14",
  play: "M8 5l11 7-11 7z",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
