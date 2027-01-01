/**
 * Classic VGA's board, ported from the design archive's `board.mjs`: coloured lots with their signs
 * painted in, a map with a large walking figure, a room for the place gone into, and a small clock.
 * The artwork is 8 by 5 and is stretched over the 1536 by 1024 stage, as the design does.
 */
import { sprite } from "../pixel/art.js";
import face from "../pixel/face.png";
import { box, cream, disc, frame, gold, image, ink, interior, line, SCENES, type, type Board, type Point, type Rect, type Skin } from "../pixel/draw.js";
import { goose } from "../pixel/goose.js";
import alex from "./alex.png";
import vga from "./vga.png";

/** In the design's order of places: the diner is the workplace and City Park the recreation area. */
const buildings: readonly Rect[] = [
  [614, 0, 310, 219], [1231, 0, 305, 219], [1245, 219, 291, 264], [1245, 483, 291, 243],
  [0, 0, 322, 219], [0, 219, 288, 584], [914, 805, 320, 219], [1242, 726, 294, 298],
];
const extras: Skin["extras"] = [
  { label: "Rent Office", place: 0, type: "move_housing", rect: [322, 0, 292, 219] },
  { label: "Pawn Shop", place: 1, type: "sell_item", rect: [924, 0, 307, 219] },
  { label: "Basketball court", place: 5, type: "exercise", rect: [0, 803, 304, 221] },
  { label: "Swimming pool", place: 5, type: "exercise", rect: [304, 803, 320, 221] },
];
const stops: readonly Point[] = [[742, 199], [1392, 194], [1392, 457], [1385, 705], [148, 195], [113, 593], [1088, 1000], [1385, 1000]];
const road = [0, 1, 2, 3, 7, 6, 5, 4];
/** The painted path from each stop on the road to the next. */
const lanes: readonly (readonly Point[])[] = [
  [[838, 203], [980, 194], [1080, 201], [1190, 198], [1300, 188]],
  [[1366, 216], [1292, 261], [1270, 318], [1270, 371], [1297, 420]],
  [[1460, 480], [1507, 512], [1519, 566], [1518, 644], [1493, 692], [1453, 708]],
  [[1314, 720], [1262, 752], [1274, 800], [1274, 831], [1240, 893], [1240, 957], [1290, 995]],
  [[1320, 1007], [1220, 1003], [1125, 1001]],
  [[999, 993], [926, 975], [884, 959], [836, 984], [781, 999], [716, 987], [664, 1000], [600, 980], [511, 1002], [405, 1006], [314, 986], [270, 953], [165, 937], [20, 946], [28, 869], [63, 805], [123, 772], [199, 760], [250, 751], [264, 712], [252, 662], [203, 623]],
  [[51, 594], [23, 565], [19, 506], [39, 463], [87, 438], [165, 416], [209, 374], [227, 320], [211, 286], [143, 253], [121, 224]],
  [[242, 191], [354, 192], [488, 201], [572, 201], [657, 187]],
];

function path(from: number, to: number): Point[] {
  const points: Point[] = [stops[from]!];
  let i = road.indexOf(from);
  const j = road.indexOf(to);
  if (i < 0 || j < 0) return points;
  const dir = (j - i + 8) % 8 <= 4 ? 1 : -1;
  while (i !== j) {
    const next = (i + dir + 8) % 8;
    points.push(...(dir > 0 ? lanes[i]! : [...lanes[next]!].reverse()), stops[road[next]!]!);
    i = next;
  }
  return points;
}

const corners = { stats: [294, 225, 116, 118], plan: [1126, 225, 116, 118], menu: [294, 681, 116, 118], end: [1126, 681, 116, 118] } as const satisfies Record<string, Rect>;
const map = { ...corners, here: [628, 239, 280, 541], dial: [631, 822, 274, 185] } as const satisfies Record<string, Rect>;
const room = {
  stats: [865, 374, 319, 206], audio: [1098, 330, 40, 40], menu: [1144, 330, 40, 40], plan: [864, 592, 121, 59],
  undo: [990, 592, 51, 59], end: [1046, 592, 138, 59], dial: [631, 822, 274, 185], here: [347, 327, 500, 235], leave: [1007, 705, 192, 64],
} as const satisfies Record<string, Rect>;

const actionBoxes = (n: number): Rect[] =>
  Array.from({ length: n }, (_, i): Rect => {
    const w = (503 - (n - 1) * 6) / n;
    return [346 + (w + 6) * i, 574, w, 78];
  });

function clock({ remaining, total, weekNumber, weekLabel }: Board): string {
  const x = 768;
  const y = 895;
  const used = Math.min(1, Math.max(0, 1 - remaining / total));
  const point = (a: number, r: number): Point => [x + Math.sin(a) * r, y - Math.cos(a) * r];
  const angle = used * 2 * Math.PI;
  let s = '<g shape-rendering="crispEdges"><path fill="#252532" d="M637 1003V944H644V929H661V913H691V885H845V913H875V929H892V944H899V1003Z"/><path fill="#a2afbf" d="M643 996V946H651V933H668V920H697V891H839V920H870V933H886V946H893V996Z"/><path fill="#76889c" d="M651 993V949H663V940H680V931H712V916H836V931H870V943H880V953H892V993Z"/>';
  for (const [r, c] of [[61, "#34303a"], [56, "#9b7955"], [53, "#f4db93"], [49, "#312225"], [45, "#fff6b8"]] as const) s += disc(x, y, r, c);
  if (used === 1) s += disc(x, y, 45, "#fa6255");
  else if (used > 0) s += `<path d="M768 895 L768 850 A45 45 0 ${used > 0.5 ? 1 : 0} 1 ${point(angle, 45).join(" ")}Z" fill="#fa6255"/>`;
  for (let i = 0; i < 14; i++) {
    const [a, b] = point((2 * Math.PI * i) / 14, 39);
    s += box(a - 2.4, b - 2.4, 4.8, 4.8, ink);
  }
  if (used > 0 && used < 1) s += line([x, y], point(angle, 34), ink, 3);
  s += box(x - 3, y - 3, 6, 6, ink) + type(weekLabel, 712, 974, 25, ink, 108, "middle", 0.5) + type(String(weekNumber), 845, 974, 25, ink, 53, "middle", 0.62);
  for (const i of [0, 1]) s += box(782 + i * 10, 962, 4, 24, ink) + box(778, 967 + i * 9, 22, 4, ink);
  return s + "</g>";
}

/** A green corner button of the map. */
function keycap(rect: Rect, label: string, icon: string | undefined): string {
  const [x, y, w, h] = rect;
  const cx = x + w / 2;
  let s = box(x, y, w, h, "#10151a") + box(x + 4, y + 4, w - 8, h - 8, "#94e18a") + box(x + 10, y + 10, w - 15, h - 15, "#245239") + box(x + 10, y + 10, w - 22, h - 22, "#43a34f");
  if (icon === undefined) s += type("1", cx + 5, y + 51, 54, "#235655", 66, "middle", 1.25) + type("1", cx - 2, y + 44, 54, "#cae5ff", 66, "middle", 1.25);
  else {
    const shape = sprite(icon, cx - 26, y + 22, 52, 48).replaceAll("#fff8e6", "#c9e6ff").replaceAll("#f94b54", "#c9e6ff").replaceAll("#b32144", "#86add9");
    s += `<g transform="translate(5 6)">${shape.replaceAll("#c9e6ff", "#22564b")}</g>${shape}`;
  }
  return s + type(label, cx + 2, y + 91, 14, "#173325", 95) + type(label, cx, y + 89, 14, "#f5fff3", 95);
}

const marker = (at: Point): string =>
  `<g id="walker" transform="translate(${at.join(" ")})" shape-rendering="crispEdges"><ellipse cx="1" cy="8" rx="22" ry="9" fill="#121434" opacity=".34"/>` +
  box(-20, -8, 40, 17, "#11282b") + box(-15, -14, 30, 28, "#11282b") + box(-17, -6, 34, 13, "#068551") + box(-13, -11, 26, 21, "#079052") +
  box(-13, -8, 26, 9, "#4dde73") + box(-9, -11, 16, 5, "#b5fc96") + box(-14, -4, 8, 4, "#e1ffdc") + box(-12, 5, 24, 4, "#27c870") + box(11, -5, 4, 9, "#005638") + "</g>";

/** Where each painted sign sits, for a campaign that has to letter its own over it. */
const signs: readonly (Rect | undefined)[] = [
  undefined, [1303, 52, 182, 46], undefined, [1293, 532, 188, 92], undefined, [66, 328, 142, 100], [1024, 838, 128, 48], [1308, 818, 156, 74],
];
function plates(names: Board["signs"]): string {
  return signs.map((rect, i) => {
    const name = names[i];
    if (!rect || !name) return "";
    const words = name.split(" ");
    const half = Math.ceil(words.length / 2);
    const lines = words.length > 1 ? [words.slice(0, half).join(" "), words.slice(half).join(" ")] : [name];
    const [x, y, w, h] = rect;
    return frame(rect, "dark") + lines.map((text, row) => type(text, x + w / 2, y + h / 2 + (row - (lines.length - 1) / 2) * 24, 15, cream, w - 14, "middle", 0.43)).join("");
  }).join("");
}

function detail(board: Board): string {
  let s = box(294, 225, 948, 574, "#bcd4ed") + frame([333, 314, 869, 351], "dark", 4) + box(342, 323, 511, 245, ink) + box(854, 324, 4, 329, "#050a19") + box(858, 324, 2, 329, "#526998") + box(865, 326, 81, 87, ink) + image(face, 869, 330, 73, 79);
  s += interior(board.here, [346, 327, 503, 237]);
  s += type(board.places[board.here]!, 768, 272, 32, ink, 788, "middle", 0.6);
  s += type(board.player, 959, 350, 21, gold, 126, "start", 0.6) + sprite("cash", 959, 377, 38, 28) + type(board.cash, 1008, 391, 21, "#96efa1", 169, "start", 0.5);
  s += frame(room.audio, "blue", 2) + sprite(board.sound ? "sound" : "mute", 1107, 341, 22, 18) + frame(room.menu, "blue", 2) + sprite("menu", 1154, 342, 20, 16);
  s += box(867, 420, 317, 3, "#526a8e");
  board.needs.forEach(({ label, value, color, icon }, row) => {
    const y = 445 + row * 31;
    s += sprite(icon, 869, y - 11, 23, 22) + type(label, 901, y, 14, cream, 112, "start") + box(1022, y - 10, 121, 20, ink) + box(1024, y - 8, 117, 16, "#2b3a5b") + box(1024, y - 8, (117 * value) / 100, 16, color) + box(1024, y - 8, (117 * value) / 100, 3, "#ffffff55");
    for (let i = 1; i < 10; i++) s += box(1024 + i * 11.7, y - 8, 1.8, 16, ink);
    s += type(String(value), 1184, y, 14, cream, 36, "right");
  });
  s += frame(room.plan, "blue") + type(board.plan, 924, 621, 15, cream, 100) + frame(room.undo, "blue") + sprite("undo", 1002, 610, 25, 23);
  if (!board.canUndo) s += '<rect x="990" y="592" width="51" height="59" opacity=".45" fill="#081329"/>';
  s += frame(room.end, "gold") + type(board.end, 1115, 621, 16, ink, 117, "middle", 0.45);
  const rects = actionBoxes(board.actions.length);
  if (!board.actions.length) board.empty.split(/(?<=\. )/).forEach((text, i, all) => (s += type(text.trim(), 597, all.length === 1 ? 612 : 599 + i * 28, 15, cream, 478)));
  board.actions.forEach(({ label, icon, price }, i) => {
    const rect = rects[i]!;
    const mid = rect[0] + rect[2] / 2;
    s += frame(rect, "green") + type(label, mid, 598, 16, cream, rect[2] - 22, "middle", 0.4);
    s += price === undefined ? sprite(icon, mid - 15, 614, 30, 23) : sprite("clock", mid - 51, 615, 20, 20) + type(price, mid + 14, 626, 13, "#b4fff0", 83);
  });
  s += frame(room.leave, "green", 4) + type(board.done, 1103, 735, 22, "#fffadf", 166, "middle", 0.6);
  return s + type(board.weekText, 342, 733, 19, ink, 185, "start") + type(board.timeText, 543, 733, 19, ink, 420, "start");
}

function overview(board: Board): string {
  return keycap(corners.stats, board.playerWord, undefined) + keycap(corners.plan, board.planWord, "plan") + keycap(corners.menu, board.menuWord, "menu") + keycap(corners.end, board.end, "flag");
}

function draw(board: Board): string {
  let s = image(vga, 0, 0, 1536, 1024) + box(289, 220, 958, 584, "#15141c") + box(294, 225, 948, 574, "#c4dcfa") + plates(board.signs) + clock(board);
  s += board.inside
    ? detail(board)
    // The figure is a window onto a strip of four frames.
    : overview(board) + `<svg x="632" y="235" width="272" height="552" viewBox="0 0 443.5 887" preserveAspectRatio="none" overflow="hidden"><g id="steps">${image(alex, 0, 0, 1774, 887)}</g></svg>`;
  return `<svg class="mr-art" aria-hidden="true" viewBox="0 0 1536 1024" preserveAspectRatio="none">${s}${goose(936, 1006, 3.6)}${marker(stops[board.here]!)}</svg>`;
}

export const classicVga: Skin = { art: [vga, alex, face, SCENES], buildings, stops, path, controls: (inside) => (inside ? room : map), extras, actionBoxes, draw };
