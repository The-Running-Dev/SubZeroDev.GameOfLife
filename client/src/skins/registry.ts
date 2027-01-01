/**
 * The looks the game can wear. A look changes only what is drawn: the game, its plan and its saves
 * are the same under each, and the choice is kept apart from them.
 */
import { t, type Key } from "../ui/strings.js";

export const SKINS = ["classic-vga", "modern-retro", "standard"] as const;
export type SkinId = (typeof SKINS)[number];

const KEY = "goose.ui.skin.v1";
const known = (id: unknown): id is SkinId => SKINS.includes(id as SkinId);

let chosen: SkinId | undefined;

export function currentSkin(): SkinId {
  if (chosen) return chosen;
  try {
    const kept = globalThis.localStorage?.getItem(KEY);
    if (known(kept)) return (chosen = kept);
  } catch {
    // Storage that cannot be read is the same as none.
  }
  return (chosen = "classic-vga");
}

/** Takes the look at once; says whether it will also be there next time. */
export function chooseSkin(id: string): boolean {
  if (!known(id)) return true;
  chosen = id;
  try {
    globalThis.localStorage.setItem(KEY, id);
    return true;
  } catch {
    return false;
  }
}

export const skinSelect = (): string =>
  `<label class="skin-select">${t("skin.label")} <select data-skin-choice data-key="skin">${SKINS.map(
    (id) => `<option value="${id}"${id === currentSkin() ? " selected" : ""}>${t(`skin.${id}` as Key)}</option>`,
  ).join("")}</select></label>`;
