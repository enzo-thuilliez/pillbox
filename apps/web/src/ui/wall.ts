/** Distance between two LEDs, in pixels. */
const STEP = 18;
/** Slower when nothing happens: old computers have better things to do. */
const REST_MS = 1000 / 18;
const ACTIVE_MS = 1000 / 30;
/** How far the light of the pointer reaches. */
const GLOW = 170;

/** A cross that grows from a point and fades, as on the sign of a pharmacy. */
interface Wave {
  column: number;
  row: number;
  /** Its size in LEDs. */
  size: number;
  /** How far it will go. */
  reach: number;
  /** In LEDs per second. */
  speed?: number;
}

let busy = 0;
let flashes = 0;

/** One large cross across the wall: something worth it just worked. */
export function flashWall() {
  flashes++;
}

/** While something is being computed, the wall comes alive. Returns how to calm it down. */
export function wakeWall(): () => void {
  busy++;
  let done = false;
  return () => {
    if (!done) busy--;
    done = true;
  };
}

/** Draws the wall until the returned function is called. */
export function startWall(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  /** The LEDs that are off never change: they are drawn once, then copied. */
  const base = document.createElement("canvas");
  let waves: Wave[] = [];
  const pointer = { x: -999, y: -999, near: 0 };
  let frame = 0;
  let last = 0;

  function resize() {
    const { innerWidth: width, innerHeight: height } = window;
    // One pixel per point is enough for something this faint, and four times cheaper.
    canvas.width = base.width = width;
    canvas.height = base.height = height;
    const style = getComputedStyle(document.documentElement);
    const paint = base.getContext("2d");
    if (paint) {
      paint.fillStyle = style.getPropertyValue(dark.matches ? "--led-off-dark" : "--led-off-light");
      for (let y = STEP / 2; y < height; y += STEP) {
        for (let x = STEP / 2; x < width; x += STEP) dot(paint, x, y, 1.6);
      }
    }
    if (context)
      context.fillStyle = style.getPropertyValue(
        dark.matches ? "--led-wall-dark" : "--led-wall-light",
      );
    waves = [];
    draw();
  }

  function dot(on: CanvasRenderingContext2D, x: number, y: number, radius: number) {
    on.beginPath();
    on.arc(x, y, radius, 0, Math.PI * 2);
    on.fill();
  }

  function light(column: number, row: number, strength: number) {
    if (!context || strength < 0.03) return;
    context.globalAlpha = Math.min(strength, 1);
    dot(context, (column + 0.5) * STEP, (row + 0.5) * STEP, 1.8 + strength * 2.6);
  }

  function draw() {
    if (!context) return;
    context.globalAlpha = 1;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(base, 0, 0);
    for (const { column, row, size, reach } of waves) {
      const strength = 0.75 * (1 - size / reach);
      const edge = Math.floor(size);
      // Only the outline of the cross is lit, with arms a third of its width.
      const arm = Math.max(1, Math.round(edge * 0.38));
      for (let step = -edge; step <= edge; step++) {
        const inArm = Math.abs(step) <= arm;
        if (inArm) {
          light(column + step, row - edge, strength);
          light(column + step, row + edge, strength);
          light(column - edge, row + step, strength);
          light(column + edge, row + step, strength);
        }
        if (Math.abs(step) >= arm && Math.abs(step) < edge) {
          light(column + step, row - arm, strength);
          light(column + step, row + arm, strength);
          light(column - arm, row + step, strength);
          light(column + arm, row + step, strength);
        }
      }
    }
    if (pointer.near > 0.01) {
      const span = Math.ceil(GLOW / STEP);
      const column = Math.floor(pointer.x / STEP);
      const row = Math.floor(pointer.y / STEP);
      for (let dy = -span; dy <= span; dy++) {
        for (let dx = -span; dx <= span; dx++) {
          const away = Math.hypot(
            (column + dx + 0.5) * STEP - pointer.x,
            (row + dy + 0.5) * STEP - pointer.y,
          );
          const near = 1 - away / GLOW;
          if (near > 0) light(column + dx, row + dy, near * near * 0.8 * pointer.near);
        }
      }
    }
    context.globalAlpha = 1;
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < (busy > 0 || pointer.near > 0.05 ? ACTIVE_MS : REST_MS)) return;
    last = now;
    // After a pause the waves go on from where they were.
    const step = Math.min(elapsed, 100) / 1000;
    for (; flashes > 0; flashes--) {
      const column = Math.floor(canvas.width / STEP / 2);
      const row = Math.floor(canvas.height / STEP / 2);
      waves.push({ column, row, size: 1, reach: Math.max(column, row) * 1.3, speed: 42 });
      waves.push({ column, row, size: 0, reach: Math.max(column, row), speed: 30 });
    }
    for (const wave of waves) wave.size += step * (wave.speed ?? (busy > 0 ? 11 : 5));
    waves = waves.filter(({ size, reach }) => size < reach);
    if (waves.length < (busy > 0 ? 7 : 3) && Math.random() < step * (busy > 0 ? 3 : 0.7)) {
      waves.push({
        column: Math.floor((Math.random() * canvas.width) / STEP),
        row: Math.floor((Math.random() * canvas.height) / STEP),
        size: 0,
        reach: 7 + Math.random() * 10,
      });
    }
    pointer.near *= 0.975;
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
    pointer.near = still.matches ? 0 : 1;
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
