import { useEffect, useRef } from "react";
import { startWall } from "./wall";

/** The wall of LEDs behind the app. Decorative: it never takes a click nor a screen reader's time. */
export function Background() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => (canvas.current ? startWall(canvas.current) : undefined), []);
  return (
    <div className="background" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}
