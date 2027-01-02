/**
 * The two pixel looks: each design's board, with everything the plain screen says kept beside it or in a
 * panel. The controls carry the same `data-do` as the plain screen's, so the game is driven by the
 * same code. What must be seen before acting (events, warnings, a short week, the rival) stays
 * under the board and not behind a panel.
 */
import type { PlanningOption } from "@the-running-dev/game-engine";
import { cards, type Model } from "../../ui/game-view.js";
import { money } from "../../ui/money.js";
import { actionWord, cost, courseLines, entryWords, forecastNotes, forecastRows } from "../../ui/words.js";
import { t, type Key } from "../../ui/strings.js";
import { esc, holding } from "../../ui/text.js";
import { cashWarning, performanceCard, performanceLines, raiseCard } from "../../ui/work.js";
import { modernRetro } from "../modern-retro/board.js";
import { classicVga } from "../classic-vga/board.js";
import { skinSelect, type SkinId } from "../registry.js";
import { PLACES, type Control, type Rect, type Skin } from "./draw.js";

export const BOARDS: Record<Exclude<SkinId, "standard">, Skin> = { "classic-vga": classicVga, "modern-retro": modernRetro };

export type PanelId = "here" | "plan" | "details" | "locations" | "menu";
export interface Panel {
  id: PanelId;
  /** One kind of action, when the panel was opened from its button. */
  type?: string;
}

/** The places as the design's painted signs know them. */
const PAINTED: Record<string, string> = {
  market: "Market", "employment-office": "Employment Office", "recreation-area": "Recreation Area",
  "community-college": "Community College", "department-of-forms": "Department of Forms",
};

const NEEDS = [["health", "#fa545d"], ["energy", "#ffdb44"], ["happiness", "#58db91"], ["satiety", "#51c9f8"], ["stress", "#bd86fc"]] as const;
const ICONS: Record<string, string> = {
  shop: "cash", sell_item: "cash", borrow_money: "cash", repay_debt: "cash", work: "clock", work_overtime: "clock",
  search_for_work: "plan", apply_for_job: "plan", enroll_course: "plan", study: "plan", attend_class: "week",
  exercise: "energy", rest: "rest", socialize: "socialize", move_housing: "move_housing",
};
/** Kinds that are rarely the reason to be somewhere, so they give way first. */
const LAST = new Set(["move_housing", "accept_opportunity", "decline_opportunity"]);

const at = ([x, y, w, h]: Rect): string =>
  `style="--x:${x / 15.36}%;--y:${y / 10.24}%;--w:${w / 15.36}%;--h:${h / 10.24}%"`;
/** `fare` is written on the control: what a tap there costs is read before it is tapped. */
const hit = (rect: Rect, attributes: string, label: string, extra = "", fare = ""): string =>
  `<button type="button" ${attributes} ${at(rect)} aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${fare ? `<b class="fare">${esc(fare)}</b>` : `<span>${esc(label)}</span>`}</button>`;
const opens = (panel: PanelId, key: string, type?: string): string =>
  `data-do="panel" data-panel="${panel}"${type ? ` data-type="${esc(type)}"` : ""} data-key="${key}"`;

/** What can be done where the player stands, one group for each kind of action. */
function groups(options: readonly PlanningOption[]): { type: string; label: string }[] {
  const types = [...new Set(options.filter((o) => o.available && o.actionType !== "travel" && o.actionType !== "respond_to_event").map((o) => o.actionType))]
    .sort((a, b) => Number(LAST.has(a)) - Number(LAST.has(b)));
  const shown = types.length > 3 ? types.slice(0, 2) : types;
  const list: { type: string; label: string }[] = shown.map((type) => ({ type, label: actionWord(type) }));
  if (types.length > 3) list.push({ type: "", label: t("retro.more") });
  return list;
}

/** The way to a place; `type` asks for that kind of action to be opened once there. */
function destinationAttributes(model: Model, id: string, type?: string, standing = false): { attributes: string; label: string; off: boolean; fare?: string } {
  const name = model.names.name(id);
  const planning = model.view.planning;
  const key = type ? `extra:${type}` : `place:${id}`;
  if (id === planning.locationId) {
    // In Classic a place is gone into from the map; in Modern its actions open at once.
    const attributes = standing && !type ? `data-do="enter" data-key="${key}"` : opens("here", key, type);
    return { attributes, label: `${name}. ${t("retro.youAreHere")}`, off: false };
  }
  const place = planning.destinations.find((d) => d.locationId === id);
  // A place with no way there opens the list, which says why.
  if (!place?.available) return { attributes: opens("locations", key), label: name, off: true };
  const data = place.route.length === 1
    ? `data-do="plan" data-type="travel" data-target="${esc(id)}"`
    : `data-do="route" data-target="${esc(id)}"`;
  return { attributes: `${data} data-key="${esc(key)}"${type ? ` data-open="${esc(type)}"` : ""}`, label: `${name}, ${cost(place.timeCost ?? 0, place.moneyCostCents)}`, off: false, fare: cost(place.timeCost ?? 0, place.moneyCostCents) };
}

/**
 * What the plain screen marks as bad and a board keeps in a panel: a course in trouble, rent owed,
 * and what the week's forecast flags. These are also said when the week is ended.
 */
export function weekWarnings(model: Pick<Model, "view" | "names">): string[] {
  const { view, names } = model;
  const courses = view.planning.courses.flatMap((c) => {
    const state = courseLines(c).at(-1)!;
    return state.bad ? [`${names.name(c.courseId)}: ${state.text}`] : [];
  });
  const rent = view.housing.overdueRentCents;
  const owed = rent ? [`${names.name(view.housing.definitionId)}: ${t("life.overdue", { cash: money(rent) })}`] : [];
  const flagged = forecastRows(model as Model).filter((row) => row.bad && row.label !== t("forecast.short")).map((row) => `${row.label}: ${row.value}`);
  return [...courses, ...owed, ...flagged];
}

/** The rest of the plan's warnings, which ending the week already says in its own words. */
function planWarnings(model: Model): string[] {
  const short = forecastRows(model).filter((row) => row.bad && row.label === t("forecast.short")).map((row) => `${row.label}: ${row.value}`);
  const dismissed = forecastNotes(model).filter((note) => note === t("forecast.dismissed"));
  const refused = model.view.plan.actions.flatMap((_, index) => {
    const { label, note } = entryWords(index, model);
    return note ? [`${label}: ${note}`] : [];
  });
  return [...short, ...dismissed, ...refused];
}

function alerts(model: Model): string {
  const { view, names } = model;
  const planning = view.planning;
  const short = planning.forecast?.cashWarning ? `<p class="banner" role="status">${esc(cashWarning(planning))}</p>` : "";
  const work = performanceLines(view, names).warnings.length ? performanceCard(view, names) : "";
  const after = planning.cashCents !== view.finances.cashCents ? `<p>${esc(t("head.afterPlan", { cash: money(planning.cashCents) }))}</p>` : "";
  const bad = [...weekWarnings(model), ...planWarnings(model)].map((line) => `<p class="banner" role="status">${esc(line)}</p>`).join("");
  return `${short}${bad}${cards.notices(model)}${cards.events(model)}${work}${cards.takenCard(model)}${after}`;
}

/** A finished game can be read and nothing more: the same cards the text screen keeps. */
function panel(model: Model, open: Panel): { title: string; body: string } | undefined {
  const { view, names } = model;
  const planning = view.planning;
  const active = model.snapshot.scene.status === "active";
  if (!active && (open.id === "here" || open.id === "locations" || open.id === "plan")) return undefined;
  switch (open.id) {
    case "here": {
      const options = planning.options.filter((o) => o.actionType !== "travel" && o.actionType !== "respond_to_event" && (!open.type || o.actionType === open.type));
      // Opened from one kind's button, that kind alone; otherwise the plain screen's card for the place.
      const body = open.type
        ? `<ul class="options">${options.map((o) => cards.optionButton(o, model)).join("") || `<li>${t("retro.nothing")}</li>`}</ul>`
        : cards.options(model);
      return { title: names.name(planning.locationId), body };
    }
    case "locations":
      return { title: t("retro.locations"), body: cards.options(model) };
    case "plan":
      return { title: t("plan.title"), body: cards.plan(model) };
    case "details":
      return {
        title: view.identity.name,
        body: active
          ? `${cards.goals(model)}${cards.rivals(model)}${cards.takenCard(model)}${cards.jobs(model)}${cards.courses(model)}${raiseCard(view)}${performanceCard(view, names)}${cards.life(model)}${cards.journal(model)}`
          : `${cards.goals(model)}${cards.rivals(model)}${cards.life(model)}${cards.journal(model)}`,
      };
    case "menu": {
      const button = (name: string, text: Key) => `<button type="button" data-do="${name}" data-key="${name}">${t(text)}</button>`;
      return { title: t("retro.menu"), body: `<div class="row">${skinSelect()}</div><div class="row">${button("copy", "head.copy")}${button("export", "head.export")}${button("menu", "head.menu")}</div>` };
    }
  }
}

export interface Shown {
  skin: keyof typeof BOARDS;
  panel: Panel | undefined;
  sound: boolean;
  canUndo: boolean;
  /** Classic only: inside the place the player stands at. */
  inside: boolean;
}

/** What planning a week needs, in words on the screen: as it stands, and as the plan would leave it. */
function status(model: Model, active: boolean): string {
  const { view } = model;
  const { planning } = view;
  const item = (label: string, value: string, extra = "") => `<div${extra}><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  // The engine leaves the forecast out when it cannot work out how the week would end.
  const forecast = planning.forecast as typeof planning.forecast | undefined;
  return `<dl class="mr-status" aria-label="${esc(t("status.label"))}">
    ${item(t("status.cash"), money(view.finances.cashCents))}
    ${active ? item(t("status.projected"), forecast ? money(forecast.cashCents) : t("status.noProjection"), ` class="projected${forecast?.shortfallCents ? " bad" : ""}"`) : ""}
    ${active ? item(t("status.time"), t("status.timeValue", { left: planning.remainingTimeUnits, total: view.calendar.totalTimeUnits })) : ""}
    ${active ? item(t("status.planned"), String(view.plan.actions.length)) : ""}
    ${NEEDS.map(([need]) => item(t(`need.${need}`), String(view.needs[need]))).join("")}
  </dl>`;
}

export function pixelView(given: Model, state: Shown): string {
  const skin = BOARDS[state.skin];
  const open = state.panel;
  const classic = state.skin === "classic-vga";
  const inside = !classic || state.inside;
  const model = { ...given, names: holding(given.names, given.view) };
  const { view, content, names, snapshot } = model;
  const planning = view.planning;
  const active = snapshot.scene.status === "active";
  const weekLimit = content.scenarios.find((s) => s.id === content.scenarioId)?.weekLimit;
  const week = weekLimit ? Math.min(view.calendar.currentWeek, weekLimit) : view.calendar.currentWeek;
  const found = PLACES.indexOf(planning.locationId as (typeof PLACES)[number]);
  const here = Math.max(found, 0);
  const actions = active ? groups(planning.options) : [];
  const price = (type: string): string | undefined => {
    const of = planning.options.filter((o) => o.available && o.actionType === type);
    return of.length === 1 ? t("cost.time", { count: of[0]!.timeCost }) : undefined;
  };
  const board = skin.draw({
    inside,
    // Classic's signs are painted in; a campaign that names a place otherwise letters its own over it.
    signs: PLACES.map((id) => (names.name(id) === PAINTED[id] ? undefined : names.name(id))),
    playerWord: t("retro.player"),
    planWord: t("retro.planWord"),
    menuWord: t("retro.menu"),
    done: t("retro.done"),
    weekLabel: t("retro.weekLabel"),
    weekNumber: week,
    weekText: t("retro.week", { week }),
    timeText: t("retro.timeLeft", { count: planning.remainingTimeUnits, total: view.calendar.totalTimeUnits }),
    here,
    places: PLACES.map((id) => names.name(id)),
    player: view.identity.name,
    cash: money(view.finances.cashCents),
    week: t("retro.week", { week }),
    left: t("retro.left", { count: planning.remainingTimeUnits, total: view.calendar.totalTimeUnits }),
    remaining: planning.remainingTimeUnits,
    total: view.calendar.totalTimeUnits,
    needs: NEEDS.map(([need, color]) => ({ label: t(`need.${need}`).replace(/ \(.*/, ""), value: view.needs[need], color, icon: need })),
    plan: t("retro.plan", { count: view.plan.actions.length }),
    canUndo: active && view.plan.actions.length > 0,
    end: active ? t("plan.end") : t("retro.results"),
    sound: state.sound,
    actions: actions.map(({ type, label }) => ({ label, icon: ICONS[type] ?? "star", price: type ? price(type) : undefined })),
    empty: t(active ? "retro.nothing" : "retro.over"),
  });

  const at_ = skin.controls(inside);
  const control = (name: Control, attributes: string, label: string, extra = ""): string =>
    at_[name] ? hit(at_[name], `class="${name}" ${attributes}`, label, extra) : "";
  // Once the game is over nothing on the board leads to an action: no travel, plan or week to end.
  const places = !active ? "" : PLACES.map((id, i) => {
    const { attributes, label, off, fare } = destinationAttributes(model, id, undefined, !inside);
    return hit(skin.buildings[i]!, `class="place" ${attributes}`, label, `${off ? 'aria-disabled="true"' : ""}${i === here ? ' aria-current="location"' : ""}`, fare);
  }).join("");
  const extras = !active ? "" : skin.extras.map(({ rect, place, type, label }) => {
    const way = destinationAttributes(model, PLACES[place]!, type);
    return hit(rect, `class="place" ${way.attributes}`, `${label}: ${way.label}`, way.off ? 'aria-disabled="true"' : "", way.fare);
  }).join("");
  const boxes = skin.actionBoxes(actions.length);
  const acts = inside ? actions.map(({ type, label }, i) => hit(boxes[i]!, `class="act" ${opens("here", `act:${type}`, type || undefined)}`, label)).join("") : "";

  const shown = open ? panel(model, open) : undefined;
  const sheet = shown
    ? `<dialog id="panel" data-panel="${open!.id}" aria-labelledby="panel-title"><div class="cap"><h2 id="panel-title">${esc(shown.title)}</h2><button type="button" data-do="panel-close" data-key="panel-close">${t("retro.close")}</button></div><div class="body">${shown.body}</div></dialog>`
    : "";

  return `<div class="mr" data-skin="${state.skin}">
    <h1 class="visually-hidden">${weekLimit ? t("head.weekOf", { week, limit: weekLimit }) : t("head.week", { week })}</h1>
    ${cards.banner(model)}
    ${active ? "" : cards.ending(model)}
    ${status(model, active)}
    ${active ? cards.firstMove(model) : ""}
    ${!active ? "" : `<div class="mr-small">
      <button type="button" ${opens("locations", "locations")}>${t("retro.locations")}</button>
      <button type="button" ${opens("here", "here")}>${t("retro.hereAll")}</button>
    </div>`}
    <section class="mr-board" aria-label="${esc(t("where.label"))}">
      ${board}
      ${places}${extras}
      ${!active ? "" : control("here", inside ? opens("here", "here-window") : `data-do="enter" data-key="here-window"`, inside ? t("retro.hereAll") : t("retro.enter", { place: names.name(planning.locationId) }))}
      ${control("stats", opens("details", "stats"), t("retro.stats", { player: view.identity.name, cash: money(view.finances.cashCents) }))}
      ${control("audio", `data-do="sound" data-key="sound"`, t(state.sound ? "retro.soundOn" : "retro.soundOff"))}
      ${control("menu", opens("menu", "open-menu"), t("retro.menu"))}
      ${acts}
      ${!active ? "" : control("plan", opens("plan", "open-plan"), t("retro.plan", { count: view.plan.actions.length }))}
      ${!active ? "" : control("undo", `data-do="undo" data-key="undo"`, t("retro.undo"), state.canUndo ? "" : "disabled")}
      ${control("end", active ? 'data-do="end" data-key="end"' : opens("details", "end"), active ? t("plan.end") : t("retro.results"))}
      ${control("leave", `data-do="leave" data-key="leave"`, t("retro.done"))}
      ${!active ? "" : control("dial", opens("plan", "dial"), t("retro.dial", { week, count: planning.remainingTimeUnits, total: view.calendar.totalTimeUnits }))}
    </section>
    <div class="mr-alerts">${active ? alerts(model) : ""}${view.rivals?.length ? cards.rivals(model) : ""}</div>
    ${sheet}
  </div>`;
}
