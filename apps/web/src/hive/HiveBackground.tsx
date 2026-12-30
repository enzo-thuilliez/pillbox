import { useEffect, useRef } from "react";
import { startHive } from "./background";

/** The honeycomb behind the app. Decorative: it never takes a click nor a screen reader's time. */
export function HiveBackground() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => (canvas.current ? startHive(canvas.current) : undefined), []);
  return (
    <div className="hive-background" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}
