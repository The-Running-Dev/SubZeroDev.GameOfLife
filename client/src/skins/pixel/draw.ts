/** What both pixel boards are drawn with, ported from the design archive's boards. */
import { glyphs, sprite } from "./art.js";
import scenes from "./scenes.png";

export type Rect = readonly [number, number, number, number];
export type Point = readonly [number, number];

/** The design's eight places, in its order. */
export const PLACES = [
  "home", "market", "bank", "employment-office", "workplace", "recreation-area", "community-college", "department-of-forms",
] as const;

/** What a board is asked to draw. */
export interface Board {
  here: number;
  places: readonly string[];
  player: string;
  cash: string;
  week: string;
  left: string;
  remaining: number;
  total: number;
  needs: readonly { label: string; value: number; color: string; icon: string }[];
  plan: string;
  canUndo: boolean;
  end: string;
  sound: boolean;
  actions: readonly { label: string; icon: string; price: string | undefined }[];
  empty: string;
  /** Classic only: inside the place rather than on the map. */
  inside: boolean;
  /** Names to letter over signs the artwork has in another town's words, by place. */
  signs: readonly (string | undefined)[];
  /** Words Classic letters on its buttons, clock and room. */
  playerWord: string;
  planWord: string;
  menuWord: string;
  done: string;
  weekLabel: string;
  weekNumber: number;
  weekText: string;
  timeText: string;
}

export const ink = "#0b1022";
export const cream = "#fff4d5";
export const gold = "#ffd04b";
export const box = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
export const disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
export const line = (a: Point, b: Point, color: string, w: number) => `<path d="M${a.join(" ")}L${b.join(" ")}" stroke="${color}" stroke-width="${w}"/>`;
export const image = (url: string, x: number, y: number, w: number, h: number) => `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" href="${url}"/>`;

export function type(text: string, x: number, y: number, size: number, color = cream, max = 1400, align: "start" | "middle" | "right" = "middle", bold = 0.34): string {
  const { path: d, width } = glyphs(text, bold);
  const w = Math.min((width * size) / 7, max);
  const left = x - (align === "middle" ? w / 2 : align === "right" ? w : 0);
  return `<path transform="translate(${Math.round(left)} ${y - size / 2}) scale(${w / width} ${size / 7})" fill="${color}" d="${d}"/>`;
}

const themes = {
  dark: ["#192746", "#8099ba", "#0d1832"], blue: ["#395581", "#89aed5", "#1e3155"], green: ["#116065", "#64c6b7", "#07393d"],
  gold: ["#ffce4d", "#fff5a2", "#cc7029"], brass: ["#b2753c", "#ffda7c", "#6a3721"],
} as const;
export function frame([x, y, w, h]: Rect, key: keyof typeof themes = "dark", t = 3): string {
  const [a, b, c] = themes[key];
  return box(x, y, w, h, ink) + box(x + t, y + t, w - 2 * t, h - 2 * t, b) + box(x + 2 * t, y + 2 * t, w - 3 * t, h - 3 * t, c) + box(x + 2 * t, y + 2 * t, w - 4 * t, h - 4 * t, a);
}

/** One place's interior from the shared sheet of eight, fitted to the window. */
export function interior(i: number, window: Rect): string {
  const x = 4 + (i % 2) * 627;
  const y = 4 + Math.floor(i / 2) * 313.5;
  const [a, b, w, h] = window;
  return `<svg x="${a}" y="${b}" width="${w}" height="${h}" viewBox="${x} ${y} 619 305" preserveAspectRatio="none" overflow="hidden">${image(scenes, 0, 0, 1254, 1254)}</svg>`;
}

/** A board's ways of being drawn and of being clicked, in the same 1536 by 1024 stage. */
/** The picture the places' insides are cut from. */
export const SCENES: string = scenes;

export interface Skin {
  /** Every picture the board cannot be drawn without. */
  art: readonly string[];
  buildings: readonly Rect[];
  stops: readonly Point[];
  path(from: number, to: number): Point[];
  controls(inside: boolean): Partial<Record<Control, Rect>>;
  /** Further ways to one of the eight places that open a kind of action there. */
  extras: readonly { rect: Rect; place: number; type: string; label: string }[];
  actionBoxes(n: number): Rect[];
  draw(board: Board): string;
}
export type Control = "stats" | "audio" | "menu" | "plan" | "undo" | "end" | "dial" | "here" | "leave";
