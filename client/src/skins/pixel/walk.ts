/**
 * Walks the walker round the board. The game has already moved; this only shows it, and nothing
 * may depend on it finishing. Returns how long the walk takes, or 0 where nothing is animated.
 * `done` is called only when an animated walk reaches its end.
 */
import { PLACES, type Skin } from "./draw.js";

export function walk(root: ParentNode, skin: Skin, from: string, to: string, done: () => void = () => {}): number {
  const walker = root.querySelector<SVGGElement>("#walker");
  const a = PLACES.indexOf(from as (typeof PLACES)[number]);
  const b = PLACES.indexOf(to as (typeof PLACES)[number]);
  if (!walker || a < 0 || b < 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return 0;
  const points = skin.path(a, b);
  const strides = root.querySelector<SVGGElement>("#steps");
  const parts = points.slice(1).map((end, i) => {
    const start = points[i]!;
    return { start, dx: end[0] - start[0], dy: end[1] - start[1], length: Math.hypot(end[0] - start[0], end[1] - start[1]) };
  }).filter((p) => p.length > 0);
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  if (!total) return 0;
  const duration = Math.max(300, Math.min(1500, total * 1.35));
  const place = (x: number, y: number) => walker.setAttribute("transform", `translate(${Math.round(x)} ${Math.round(y)})`);
  const began = performance.now();
  walker.classList.add("walking");
  place(...points[0]!);
  const step = (now: number) => {
    if (!walker.isConnected) return;
    let left = (Math.max(0, now - began) / duration) * total;
    const part = parts.find((p) => (left <= p.length ? true : ((left -= p.length), false)));
    if (!part) {
      place(...points.at(-1)!);
      walker.classList.remove("walking");
      strides?.removeAttribute("transform");
      return done();
    }
    place(part.start[0] + (part.dx * left) / part.length, part.start[1] + (part.dy * left) / part.length);
    // The figure in the middle has four frames of a walk, side by side.
    strides?.setAttribute("transform", `translate(${-443.5 * (Math.floor((now - began) / 135) % 4)} 0)`);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return duration;
}
