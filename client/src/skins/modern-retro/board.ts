/**
 * Modern Retro's board, ported from the design archive's `board.mjs`: the town, the labelled
 * buildings, the walker, the centre panel and the dial, drawn on a 1536 by 1024 stage.
 */
import { sprite } from "../pixel/art.js";
import face from "../pixel/face.png";
import { box, cream, disc, frame, gold, image, ink, interior, line, SCENES, type, type Board, type Point, type Rect, type Skin } from "../pixel/draw.js";
import { goose } from "../pixel/goose.js";
import town from "./town.png";

/** Where each place's name plate is centred and how wide it is, and the building's hit area. */
const plates: readonly (readonly [number, number, number])[] = [
  [224, 235, 122], [587, 235, 150], [952, 235, 122], [1343, 235, 316], [143, 596, 202], [229, 960, 285], [1321, 960, 336], [1397, 596, 248],
];
const buildings: readonly Rect[] = [
  [0, 0, 403, 268], [403, 0, 365, 268], [768, 0, 370, 268], [1138, 0, 398, 268],
  [0, 268, 277, 373], [0, 675, 476, 349], [1066, 675, 470, 349], [1259, 268, 277, 373],
];
const stops: readonly Point[] = [[327, 294], [473, 290], [1056, 290], [1145, 290], [305, 534], [305, 664], [1229, 664], [1229, 534]];
const road = [0, 1, 2, 3, 7, 6, 5, 4];

/** The way round the loop from one place to another, the shorter way. */
function path(from: number, to: number): Point[] {
  const points: Point[] = [stops[from]!];
  let i = road.indexOf(from);
  const j = road.indexOf(to);
  if (i < 0 || j < 0) return points;
  const dir = (j - i + 8) % 8 <= 4 ? 1 : -1;
  while (i !== j) {
    const a = stops[road[i]!]!;
    i = (i + dir + 8) % 8;
    const b = stops[road[i]!]!;
    if (Math.abs(a[0] - b[0]) > 800 && a[1] === 664 && b[1] === 664) {
      points.push([a[0] < 500 ? 330 : 1205, 693], [b[0] < 500 ? 330 : 1205, 693]);
    } else if (Math.abs(a[1] - b[1]) > 50 && a[0] !== b[0]) {
      if (a[0] === 1145) points.push([1202, 290]);
      points.push([a[0] < 500 ? 305 : 1229, Math.min(a[1], b[1]) < 400 ? 320 : 662]);
      if (b[0] === 1145) points.push([1202, 290]);
    }
    points.push(b);
  }
  return points;
}

const controls = {
  stats: [865, 374, 319, 206], audio: [1098, 330, 40, 40], menu: [1144, 330, 40, 40], plan: [864, 592, 121, 59],
  undo: [990, 592, 51, 59], end: [1046, 592, 138, 59], dial: [628, 721, 280, 285], here: [347, 327, 500, 235],
} as const satisfies Record<string, Rect>;

const actionBoxes = (n: number): Rect[] =>
  Array.from({ length: n }, (_, i): Rect => {
    const w = (503 - (n - 1) * 6) / n;
    return [346 + (w + 6) * i, 574, w, 78];
  });

function dial({ remaining, total, week, left }: Board): string {
  const x = 768;
  const y = 820;
  const used = Math.min(1, Math.max(0, 1 - remaining / total));
  const point = (a: number, r: number): Point => [x + Math.sin(a) * r, y - Math.cos(a) * r];
  const angle = used * 2 * Math.PI;
  let s = frame([628, 879, 280, 127], "brass", 4) + frame([638, 890, 260, 106], "dark", 3);
  for (const [r, c] of [[99, ink], [94, "#9b512a"], [89, "#ffb942"], [84, "#fff89a"], [80, "#ae632b"], [76, ink], [70, "#fff4bf"]] as const) s += disc(x, y, r, c);
  if (used === 1) s += disc(x, y, 70, "#fa6255");
  else if (used > 0) s += `<path d="M768 820 L768 750 A70 70 0 ${used > 0.5 ? 1 : 0} 1 ${point(angle, 70).join(" ")}Z" fill="#fa6255"/>`;
  for (let i = 0; i < 14; i++) s += line(point((2 * Math.PI * i) / 14, 57), point((2 * Math.PI * i) / 14, 66), ink, 5);
  s += line([x, y], point(angle, 54), ink, 7) + disc(x, y, 12, ink) + disc(x, y, 6, "#ef7f31");
  return s + type(week, x, 941, 24, gold, 224, "middle", 0.55) + type(left, x, 974, 16, cream, 224);
}

const walker = (at: Point): string =>
  `<g id="walker" transform="translate(${at.join(" ")})"><ellipse cx="0" cy="8" rx="26" ry="7" fill="#060817" opacity=".55"/>` +
  `<g id="stride">${sprite("person", -26, -75, 53, 82)}</g>` +
  `<g id="pointer"><path fill="#111126" d="M-23 -103H23V-91H16V-84H8V-78H-8V-84H-16V-91H-23Z"/><path fill="#ffe548" d="M-18 -99H18V-94H11V-88H4V-82H-4V-88H-11V-94H-18Z"/></g></g>`;

function draw(board: Board): string {
  const { here } = board;
  let s = image(town, 0, 0, 1536, 1024) + frame([333, 314, 869, 351], "dark", 4) + box(342, 323, 511, 245, ink) + box(854, 324, 4, 329, "#050a19") + box(858, 324, 2, 329, "#526998") + box(865, 326, 81, 87, ink) + image(face, 869, 330, 73, 79);
  s += interior(here, [346, 327, 503, 237]);
  s += plates.map(([x, y, w], i) => frame([x - w / 2, y - 22, w, 44], i === here ? "gold" : "dark") + type(board.places[i]!, x, y - 1, 18, i === here ? ink : cream, w - 28, "middle", 0.43)).join("");
  s += dial(board);
  s += type(board.player, 959, 350, 21, gold, 126, "start", 0.6) + sprite("cash", 959, 377, 38, 28) + type(board.cash, 1008, 391, 21, "#96efa1", 169, "start", 0.5);
  s += frame(controls.audio, "blue", 2) + sprite(board.sound ? "sound" : "mute", 1107, 341, 22, 18) + frame(controls.menu, "blue", 2) + sprite("menu", 1154, 342, 20, 16);
  s += box(867, 420, 317, 3, "#526a8e");
  board.needs.forEach(({ label, value, color, icon }, row) => {
    const y = 445 + row * 31;
    s += sprite(icon, 869, y - 11, 23, 22) + type(label, 901, y, 14, cream, 112, "start") + box(1022, y - 10, 121, 20, ink) + box(1024, y - 8, 117, 16, "#2b3a5b") + box(1024, y - 8, (117 * value) / 100, 16, color) + box(1024, y - 8, (117 * value) / 100, 3, "#ffffff55");
    for (let i = 1; i < 10; i++) s += box(1024 + i * 11.7, y - 8, 1.8, 16, ink);
    s += type(String(value), 1184, y, 14, cream, 36, "right");
  });
  s += frame(controls.plan, "blue") + type(board.plan, 924, 621, 15, cream, 100) + frame(controls.undo, "blue") + sprite("undo", 1002, 610, 25, 23);
  if (!board.canUndo) s += '<rect x="990" y="592" width="51" height="59" opacity=".45" fill="#081329"/>';
  s += frame(controls.end, "gold") + type(board.end, 1115, 621, 16, ink, 117, "middle", 0.45);
  const rects = actionBoxes(board.actions.length);
  if (!board.actions.length) board.empty.split(/(?<=\. )/).forEach((text, i, all) => (s += type(text.trim(), 597, all.length === 1 ? 612 : 599 + i * 28, 15, cream, 478)));
  board.actions.forEach(({ label, icon, price }, i) => {
    const rect = rects[i]!;
    const mid = rect[0] + rect[2] / 2;
    s += frame(rect, "green") + type(label, mid, 598, 16, cream, rect[2] - 22, "middle", 0.4);
    s += price === undefined ? sprite(icon, mid - 15, 614, 30, 23) : sprite("clock", mid - 51, 615, 20, 20) + type(price, mid + 14, 626, 13, "#b4fff0", 83);
  });
  return `<svg class="mr-art" aria-hidden="true" viewBox="0 0 1536 1024">${s}${goose(980, 985)}${walker(stops[here]!)}</svg>`;
}

export const modernRetro: Skin = { art: [town, face, SCENES], buildings, stops, path, controls: () => controls, extras: [], actionBoxes, draw };
