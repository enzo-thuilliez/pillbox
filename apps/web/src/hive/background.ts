import { corner } from "./geometry";

const RADIUS = 34;
/** Slower when nothing happens: old computers have better things to do. */
const REST_MS = 1000 / 18;
const ACTIVE_MS = 1000 / 30;
/** How far the light of the pointer reaches. */
const GLOW = 210;

interface Bee {
  /** The corner it leaves and the one it flies to, as positions in `corners`. */
  from: number;
  to: number;
  /** From 0 to 1 between the two. */
  way: number;
  trail: [x: number, y: number][];
}

interface Comb {
  centres: [x: number, y: number][];
  corners: [x: number, y: number][];
  /** The corners linked to each corner by a side. */
  links: number[][];
}

/** Every cell that shows in the window, and the paths bees can walk along. */
function buildComb(width: number, height: number): Comb {
  const stepX = RADIUS * Math.sqrt(3);
  const stepY = RADIUS * 1.5;
  const comb: Comb = { centres: [], corners: [], links: [] };
  const known = new Map<string, number>();
  const place = (x: number, y: number) => {
    const key = `${Math.round(x)},${Math.round(y)}`;
    let position = known.get(key);
    if (position === undefined) {
      position = comb.corners.push([x, y]) - 1;
      comb.links.push([]);
      known.set(key, position);
    }
    return position;
  };
  for (let row = 0; row * stepY < height + RADIUS; row++) {
    for (let column = 0; column * stepX < width + stepX; column++) {
      const x = column * stepX + (row % 2 ? stepX / 2 : 0);
      const y = row * stepY;
      comb.centres.push([x, y]);
      const around = [0, 1, 2, 3, 4, 5].map((index) => place(...corner(index, RADIUS, x, y)));
      around.forEach((from, index) => {
        const to = around[(index + 1) % 6] as number;
        if (!comb.links[from]?.includes(to)) comb.links[from]?.push(to);
        if (!comb.links[to]?.includes(from)) comb.links[to]?.push(from);
      });
    }
  }
  return comb;
}

function trace(context: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  context.beginPath();
  for (let index = 0; index < 6; index++) context.lineTo(...corner(index, radius, x, y));
  context.closePath();
}

let busy = 0;

/** While something is being computed, the hive works harder. Returns how to calm it down. */
export function wakeHive(): () => void {
  busy++;
  let done = false;
  return () => {
    if (!done) busy--;
    done = true;
  };
}

/** Draws the living honeycomb until the returned function is called. */
export function startHive(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  /** The comb itself never moves: it is drawn once, then copied. */
  const base = document.createElement("canvas");
  let comb: Comb = { centres: [], corners: [], links: [] };
  let bees: Bee[] = [];
  /** Cells that light up then fade, with their strength. */
  const lit = new Map<number, number>();
  const pointer = { x: -999, y: -999, near: 0 };
  let frame = 0;
  let last = 0;
  let line = "";
  let honey = "";

  function resize() {
    const { innerWidth: width, innerHeight: height } = window;
    // One pixel per point is enough for something this faint, and four times cheaper.
    canvas.width = base.width = width;
    canvas.height = base.height = height;
    const style = getComputedStyle(document.documentElement);
    line = style.getPropertyValue(dark.matches ? "--comb-line-dark" : "--comb-line-light");
    honey = style.getPropertyValue("--honey");
    comb = buildComb(width, height);
    lit.clear();
    const paint = base.getContext("2d");
    if (paint) {
      paint.strokeStyle = line;
      for (const [x, y] of comb.centres) {
        trace(paint, x, y, RADIUS - 2);
        paint.stroke();
      }
    }
    const count = Math.min(14, Math.round((width * height) / 110_000));
    bees = Array.from({ length: count }, () => {
      const from = Math.floor(Math.random() * comb.corners.length);
      return { from, to: comb.links[from]?.[0] ?? from, way: Math.random(), trail: [] };
    });
    draw();
  }

  function fly(bee: Bee, elapsed: number) {
    bee.way += (elapsed / 1000) * (busy > 0 ? 4.5 : 1.3);
    if (bee.way >= 1) {
      const next = (comb.links[bee.to] ?? []).filter((position) => position !== bee.from);
      bee.from = bee.to;
      bee.to = next[Math.floor(Math.random() * next.length)] ?? bee.from;
      bee.way = 0;
    }
    const [ax, ay] = comb.corners[bee.from] ?? [0, 0];
    const [bx, by] = comb.corners[bee.to] ?? [ax, ay];
    bee.trail.push([ax + (bx - ax) * bee.way, ay + (by - ay) * bee.way]);
    if (bee.trail.length > 22) bee.trail.shift();
  }

  function draw() {
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(base, 0, 0);
    context.fillStyle = context.strokeStyle = honey;
    if (pointer.near > 0.01) {
      for (const [x, y] of comb.centres) {
        const light = 1 - Math.hypot(x - pointer.x, y - pointer.y) / GLOW;
        if (light <= 0) continue;
        context.globalAlpha = light * light * 0.4 * pointer.near;
        trace(context, x, y, RADIUS - 4);
        context.fill();
      }
    }
    for (const [position, strength] of lit) {
      const [x, y] = comb.centres[position] ?? [0, 0];
      context.globalAlpha = Math.sin(strength * Math.PI) * 0.32;
      trace(context, x, y, (RADIUS - 4) * (1.1 - strength * 0.35));
      context.fill();
    }
    for (const { trail } of bees) {
      context.lineWidth = 2;
      trail.forEach(([x, y], index) => {
        const before = trail[index - 1];
        if (!before) return;
        context.globalAlpha = (index / trail.length) * 0.75;
        context.beginPath();
        context.moveTo(...before);
        context.lineTo(x, y);
        context.stroke();
      });
      const head = trail.at(-1);
      if (!head) continue;
      context.globalAlpha = 1;
      trace(context, ...head, 4);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < (busy > 0 || pointer.near > 0.05 ? ACTIVE_MS : REST_MS)) return;
    last = now;
    // After a pause the bees go on from where they were.
    const step = Math.min(elapsed, 100);
    for (const bee of bees) fly(bee, step);
    for (const [position, strength] of lit) {
      if (strength <= 0.02) lit.delete(position);
      else lit.set(position, strength - step / 2600);
    }
    if (Math.random() < (busy > 0 ? 0.5 : 0.09)) {
      lit.set(Math.floor(Math.random() * comb.centres.length), 1);
    }
    pointer.near *= 0.985;
    draw();
  }

  function play() {
    cancelAnimationFrame(frame);
    if (still.matches || document.hidden) draw();
    else frame = requestAnimationFrame(tick);
  }

  function follow({ clientX, clientY }: PointerEvent) {
    pointer.x = clientX;
    pointer.y = clientY;
    pointer.near = 1;
  }

  const stop = new AbortController();
  const { signal } = stop;
  addEventListener("resize", resize, { signal });
  addEventListener("pointermove", follow, { signal, passive: true });
  document.addEventListener("visibilitychange", play, { signal });
  still.addEventListener("change", play, { signal });
  dark.addEventListener("change", resize, { signal });
  resize();
  play();
  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
  };
}
