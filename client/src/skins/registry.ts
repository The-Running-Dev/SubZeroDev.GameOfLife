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

export const skinPicker = (): string =>
  `<fieldset class="title-looks">
    <legend>${t("skin.label")}</legend>
    <div class="skin-options">${SKINS.map((id) => `<label class="skin-option">
      <input class="visually-hidden" type="radio" name="skin" value="${id}" data-skin-choice data-key="skin:${id}"${id === currentSkin() ? " checked" : ""} />
      <span class="skin-preview" data-preview="${id}" aria-hidden="true"></span>
      <span>${t(`skin.${id}` as Key)}</span>
    </label>`).join("")}</div>
  </fieldset>`;
