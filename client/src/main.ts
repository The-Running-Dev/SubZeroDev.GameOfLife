import type { PortableCampaign, ValidationError } from "@the-running-dev/game-engine";
import { portableCampaigns } from "./campaigns.js";
import { loadGameContent, type Campaign } from "./content.js";
import { detectPlatform, type Platform } from "./platform/detect.js";
import { GameSessions, LoadError, MAX_SEED_CHARS, SaveBlockedError, SaveTooLargeError, SeedTooLongError, UnsavedError } from "./platform/session.js";
import { SlotConflictError, SlotDamagedError, type ReadResult, type RemoveMode, type Revision, type SlotSummary } from "./platform/storage.js";
import { t } from "./ui/strings.js";
import { endWeekLines, gameView, report, type View, type Week } from "./ui/game-view.js";
import { esc, holding, money, naming, toCents, type Naming } from "./ui/text.js";
import { choose, disclosure, onePlace, variantName, type Picked } from "./ui/choice.js";
import { useCulture } from "./ui/money.js";
import { chooseSkin, currentSkin, skinPicker, type SkinId } from "./skins/registry.js";
import { loadArt } from "./skins/pixel/assets.js";
import { goose } from "./skins/pixel/goose.js";
import { click } from "./skins/pixel/sound.js";
import { BOARDS, pixelView, weekWarnings, type Panel } from "./skins/pixel/view.js";
import { walk } from "./skins/pixel/walk.js";
import "./styles.css";
import "./ui/title.css";
import "./skins/pixel/style.css";

const app = document.querySelector<HTMLElement>("#app")!;
const dialog = document.querySelector<HTMLDialogElement>("#dialog")!;
const announcer = document.querySelector<HTMLElement>("#announcer")!;

const content = loadGameContent(...(portableCampaigns as [PortableCampaign, ...PortableCampaign[]]));
const startingCash = ({ content: c }: Campaign): number =>
  (c.scenarios.find((s) => s.id === c.scenarioId) as { startingCashCents?: number } | undefined)?.startingCashCents ?? 0;
const campaignOf = (id: string | undefined): Campaign => content.campaigns.find((c) => c.id === id)!;
/** The new-game choice, kept while the title screen is redrawn. */
const picked: Picked = {};
let platform: Platform;
let games: GameSessions;
let names: Naming;
let busy = false;

const announce = (text: string): void => {
  announcer.textContent = "";
  requestAnimationFrame(() => (announcer.textContent = text));
};

// At the end of a game the control that opened a dialog is gone, and browsers differ on where
// focus lands, so it is put on the ending.
dialog.addEventListener("close", () => app.querySelector<HTMLElement>("#ending")?.focus());

function showDialog(title: string, body: string, buttons: string, { focusTitle = false } = {}): void {
  dialog.innerHTML = `<h2 id="dialog-title"${focusTitle ? ' tabindex="-1" autofocus' : ""}>${esc(title)}</h2>${body}<div class="row">${buttons}</div>`;
  if (!dialog.open) dialog.showModal();
  if (focusTitle) {
    dialog.querySelector<HTMLElement>("#dialog-title")?.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }
}

const closeButton = (label: string = t("dialog.close")): string => `<button type="button" data-do="close">${label}</button>`;

function showWeekReport(week: Week, number: number, labels: Naming, owned: View["inventory"], cashChange?: number): void {
  showDialog(t("dialog.happened"), report(week, number, labels, owned, cashChange), closeButton(t("dialog.carryOn")), { focusTitle: true });
}

/** Re-renders in place, keeping keyboard focus on the control that was used. */
function paint(html: string): void {
  const key = (document.activeElement as HTMLElement | null)?.dataset["key"];
  const open = [...app.querySelectorAll<HTMLDetailsElement>("details[open][data-key]")].map((d) => d.dataset["key"]!);
  app.innerHTML = html;
  for (const name of open) {
    const details = app.querySelector<HTMLDetailsElement>(`details[data-key="${CSS.escape(name)}"]`);
    if (details) details.open = true;
  }
  openPanel();
  if (key) app.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus();
}

/** The skin's open panel, kept across redraws; a message already up stays on top of it. */
let panel: Panel | undefined;
let sound = true;
/** How many plan entries each step added, so that one undo takes back a whole route. */
const steps: number[] = [];
/** Where the walker was last drawn, so that it can be seen walking from there. */
let stood: string | undefined;
/** Classic only: gone into the place, rather than on the map. */
let inside = false;
/** Set by a shortcut to a place: the kind of action to open on arrival, "" for the place itself. */
let arriving: string | undefined;
/**
 * A journey planned and not yet gone into. It is completed once, by whichever comes first: the walk
 * ending, its timer, or any redraw; at once where nothing is animated. The animation never decides
 * whether it happens.
 */
let arrival: { journey: number; place: string; week: number; slot: string | undefined; then: string; timer?: number } | undefined;
/** Names each journey, so that a walk's ending can complete its own and no later one. */
let journeys = 0;

/**
 * Whatever reads or changes the game on screen, one at a time. The engine holds a step before the
 * save has it, so a redraw made meanwhile would show, and use up, what the step is still doing.
 */
let turn: Promise<unknown> = Promise.resolve();
function inTurn(work: { (): Promise<unknown> }): Promise<unknown> {
  const next = turn.then(work, work);
  turn = next.catch(() => undefined);
  return next;
}

/** A walk or its timer has ended: its journey is gone into, if it is still the one awaited. */
function walkEnded(journey: number): void {
  void inTurn(async () => {
    if (arrival?.journey !== journey) return;
    const view = (await games.snapshot()).scene.view.kindView as View;
    if (settle(view, currentSkin())) await showGame();
  }).catch((error: unknown) => console.error(error));
}

function dropArrival(): void {
  clearTimeout(arrival?.timer);
  arrival = undefined;
}

/** Goes into the place the journey was planned to, if that is still where the game stands. */
function settle(view: View, skin: string): boolean {
  const due = arrival;
  dropArrival();
  if (!due || skin === "standard" || due.place !== view.planning.locationId || due.week !== view.calendar.currentWeek || due.slot !== games.slotId) return false;
  inside = true;
  // A panel the player has opened since is left as it is.
  if (due.then) panel ??= { id: "here", type: due.then };
  return true;
}

/** The control that opened the panel, where focus goes back when it shuts. */
let opener: string | undefined;

function focusOpener(): void {
  const at = (key: string) => app.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
  // The opener may not be on the redrawn screen, as after a journey: the menu always is.
  ((opener ? at(opener) : null) ?? at("open-menu"))?.focus();
}

function openPanel(): void {
  const sheet = app.querySelector<HTMLDialogElement>("#panel");
  if (!sheet) return;
  const message = dialog.open;
  if (message) dialog.close();
  sheet.showModal();
  sheet.addEventListener("cancel", (event) => {
    event.preventDefault();
    panel = undefined;
    sheet.close();
    sheet.remove();
    focusOpener();
  });
  if (message) dialog.showModal();
}

/** What the title screen showed for each slot: a confirmation applies to that and nothing later. */
const shown = new Map<string, Revision>();
let confirming: { slotId: string; revision: Revision; mode: RemoveMode } | undefined;

/** Leaving the game on screen, when it is not saved: every way out, and staying. */
function askToLeave(then: "menu" | "reload"): void {
  const button = (name: string, text: string) => `<button type="button" data-do="${name}" data-then="${then}">${text}</button>`;
  showDialog(t("dialog.unsavedTitle"), `<p>${t(then === "menu" ? "dialog.unsavedMenu" : "dialog.unsavedReload")}</p>`,
    closeButton(t("dialog.stay")) +
    (then === "menu" && games.status === "failed" ? button("retry", t("banner.retry")) : "") +
    button("keep", t("banner.keep")) +
    button("export", t("banner.export")) +
    button("discard", t("dialog.discard")));
}

/** Set by creating a game and cleared by opening any other. */
let started = false;

/** The look that could not be shown this time. The player's choice of it is left as it was. */
let broken: { skin: SkinId; why: "art" | "draw" } | undefined;

async function showGame(): Promise<void> {
  const snapshot = await games.snapshot();
  const campaign = campaignOf(games.campaignId);
  speak(campaign);
  names = naming(campaign.content, snapshot.strings);
  const model = {
    snapshot,
    view: snapshot.scene.view.kindView as View,
    status: games.status,
    nearLimit: games.nearLimit,
    history: games.history(),
    content: campaign.content,
    names,
    started,
  };
  const skin = currentSkin();
  const here = model.view.planning.locationId;
  if (model.view.plan.actions.length === 0) steps.length = 0;
  const from = stood;
  const moved = from !== undefined && from !== here;
  stood = here;
  const then = arriving;
  arriving = undefined;
  if (moved) {
    // A walk is watched on the map, and the place is gone into when it ends.
    inside = false;
    if (panel?.id === "here") panel = undefined;
    dropArrival();
    if (then !== undefined) arrival = { journey: ++journeys, place: here, week: model.view.calendar.currentWeek, slot: games.slotId, then };
  } else if (arrival) {
    // A redraw cuts the walk short.
    settle(model.view, skin);
  }
  if (skin !== "standard" && broken?.skin !== skin && !(await loadArt(BOARDS[skin].art))) broken = { skin, why: "art" };
  const fromTitle = app.querySelector(".title-screen") !== null;
  let drawn = false;
  if (skin !== "standard" && broken?.skin !== skin) {
    try {
      paint(pixelView(model, { skin, panel, sound, inside, canUndo: model.view.plan.actions.length > 0 }));
      drawn = true;
    } catch (error) {
      // A fault in a look's drawing must not keep a game, or a save, from opening.
      console.error(error);
      broken = { skin, why: "draw" };
    }
  }
  if (!drawn) {
    // The text screens play the same game. Nothing tries the look again until asked to.
    let banner = "";
    if (skin !== "standard") {
      panel = undefined;
      banner = `<p class="banner" role="alert">${esc(t(broken!.why === "art" ? "skin.noArt" : "skin.broken", { look: t(`skin.${skin}`) }))} <button type="button" data-do="retry-look" data-key="retry-look">${t("skin.retry")}</button></p>`;
    }
    paint(banner + gameView(model));
  }
  if (fromTitle) window.scrollTo(0, 0);
  if (!moved) return;
  const journey = arrival?.journey;
  const ended = () => {
    if (journey !== undefined) walkEnded(journey);
  };
  const duration = skin === "standard" || !drawn ? 0 : walk(app, BOARDS[skin], from, here, ended);
  if (!arrival) return;
  if (duration) arrival.timer = window.setTimeout(ended, duration + 250);
  else if (settle(model.view, skin)) await showGame();
}

/** Another game, or none: nothing about where the last one's screen was carries over. */
function leave(): void {
  panel = undefined;
  stood = undefined;
  inside = false;
  arriving = undefined;
  dropArrival();
  steps.length = 0;
}

/** The campaign on screen decides how money and its language read. */
function speak({ culture }: Campaign): void {
  useCulture(culture);
  document.documentElement.lang = culture.locale;
}

const said = (error: unknown): string => (error instanceof LoadError ? t(`load.${error.problem}`) : (error as Error).message);

async function showTitle(problem = ""): Promise<void> {
  leave();
  let listed: readonly SlotSummary[] = [];
  try {
    listed = await platform.storage.list();
  } catch {
    problem = t("title.noList");
  }
  shown.clear();
  const slots = [...listed].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const describe = async (slot: SlotSummary) => {
    // One slot that cannot even be read must not take the title screen down with it.
    const result = await platform.storage.read(slot.slotId).catch((): ReadResult => ({ status: "inaccessible", cause: "read failed" }));
    if (result.status === "ok" || result.status === "recovered" || result.status === "damaged") shown.set(slot.slotId, result.revision);
    const record = result.status === "ok" || result.status === "recovered" ? result.record : undefined;
    const damaged = result.status === "recovered"
      ? t("save.recoverable")
      : result.status === "damaged" ? t("save.damaged") : result.status === "inaccessible" ? t("save.inaccessible") : "";
    if (!record) return { slot, label: t("save.unreadable"), problem: damaged, loadable: false, hasPrevious: false };
    const hasPrevious = record.previous !== undefined;
    try {
      const week = await games.inspect(record.current, (scene) => (scene.view.kindView as View).calendar.currentWeek);
      const campaign = content.campaigns.length > 1 ? campaignOf((JSON.parse(record.current) as { campaignId: string }).campaignId) : undefined;
      const label = t("save.week", { week }) + (campaign ? ` (${variantName(content.campaigns, campaign)})` : "");
      return { slot, label, problem: damaged, loadable: true, hasPrevious };
    } catch (error) {
      return { slot, label: t("save.unreadable"), problem: said(error), loadable: false, hasPrevious };
    }
  };
  const saves = await Promise.all(slots.map(describe));
  const latest = saves.find((s) => s.slot.slotId.startsWith("auto-") && s.loadable);
  const row = ({ slot, label, problem, loadable, hasPrevious }: Awaited<ReturnType<typeof describe>>) => {
    const kind = t(slot.slotId.startsWith("manual-") ? "save.copy" : "save.auto");
    const when = slot.savedAt ? new Date(slot.savedAt).toLocaleString() : t("save.unknownTime");
    const button = (name: string, text: string) =>
      `<button type="button" data-do="${name}" data-slot="${esc(slot.slotId)}"${problem ? " data-damaged" : ""} data-key="${name}:${esc(slot.slotId)}" aria-label="${esc(t("save.label", { action: text, kind, label, when }))}">${text}</button>`;
    return `<li><span><strong>${esc(label)}</strong> ${kind}, ${esc(when)}</span><div class="row">
      ${loadable ? button("load", t(slot.status === "ok" ? "save.load" : "save.loadBackup")) : ""}${!loadable && hasPrevious ? button("recover", t("save.loadPrevious")) : ""}${shown.has(slot.slotId) ? button("delete", t("save.delete")) : ""}</div>
      ${problem ? `<p class="why">${esc(problem)}</p>` : ""}</li>`;
  };
  const { campaign, html } = choose(content.campaigns, picked);
  speak(campaign);
  const advantages = disclosure(campaign);
  const limited = onePlace(campaign);
  paint(`<section class="title-screen" data-title-skin="${currentSkin()}">
    <header class="title-marquee">
      <div class="title-heading">
        <h1>${t("app.title")}</h1>
        <p>${esc(t("title.pitch", { cash: money(startingCash(campaign)) }))}</p>
      </div>
      <div class="title-town" aria-hidden="true">
        <svg viewBox="0 0 96 110" focusable="false">${goose(48, 96, 5)}</svg>
      </div>
    </header>
    <div class="title-body">
      ${platform.warning ? `<p class="banner">${t("title.noStorage")}</p>` : ""}
      ${problem ? `<p class="banner" role="alert">${esc(problem)}</p>` : ""}
      ${skinPicker()}
      ${html ? `<div class="title-choices">${html}</div>` : ""}
      ${advantages ? `<p>${esc(advantages)}</p>` : ""}
      ${limited ? `<p>${esc(limited)}</p>` : ""}
      <div class="row title-actions">
        ${latest ? `<button type="button" class="primary" data-do="load" data-slot="${esc(latest.slot.slotId)}" data-key="continue">${t("title.continue")}</button>` : ""}
        <button type="button" ${latest ? "" : 'class="primary"'} data-do="new" data-key="new">${t("title.new")}</button>
      </div>
      <div class="title-tools">
        <details data-key="seed"><summary>${t("title.seed")}</summary><label>${t("title.seedHelp")} <input id="seed" autocomplete="off" /></label></details>
        <button type="button" data-do="import" data-key="import">${t("title.import")}</button>
      </div>
    </div>
    ${saves.length ? `<section class="title-library" aria-labelledby="title-saves">
      <h2 id="title-saves">${t("title.saves")}</h2>
      <ul class="saves">${saves.map(row).join("")}</ul>
    </section>` : ""}
  </section>`);
}

function refused(errors: readonly ValidationError[]): void {
  const first = errors[0]!;
  const planIndex = (first.details as { planIndex?: number } | undefined)?.planIndex;
  const reason = names.text(first.messageKey, first.code);
  const said = planIndex === undefined ? reason : t("dialog.refusedEntry", { number: planIndex + 1, reason });
  showDialog(t("dialog.refusedTitle"), `<p>${esc(said)}</p>`, closeButton());
}

async function submit(actionId: string, params?: Record<string, string | number>): Promise<boolean> {
  const result = await games.submit(actionId, params);
  if (!result.ok) {
    refused(result.errors);
    return false;
  }
  // Planning changes nothing by itself, but a save made under older rules can owe a loss that the
  // first accepted action settles.
  const happened = {
    changes: result.changes.filter((change) => change.visible),
    messages: result.messages.filter((message) => message.visible),
  };
  if (happened.changes.length || happened.messages.length) {
    const view = (await games.snapshot()).scene.view.kindView as View;
    showWeekReport(happened, view.calendar.currentWeek, holding(names, view), view.inventory);
  }
  return true;
}

async function handle(button: HTMLElement): Promise<void> {
  const data = button.dataset;
  if (currentSkin() !== "standard" && sound) click(data["do"] === "plan" || data["do"] === "route");
  switch (data["do"]) {
    case "panel":
      opener = data["key"] ?? opener;
      panel = { id: data["panel"] as Panel["id"], ...(data["type"] ? { type: data["type"] } : {}) };
      return showGame();
    case "enter":
      inside = true;
      return showGame();
    case "leave":
      inside = false;
      return showGame();
    case "panel-close":
      panel = undefined;
      await showGame();
      return focusOpener();
    case "retry-look":
      broken = undefined;
      return showGame();
    case "sound":
      sound = !sound;
      return showGame();
    case "undo": {
      const view = (await games.snapshot()).scene.view.kindView as View;
      const count = Math.min(steps.pop() ?? 1, view.plan.actions.length);
      for (let i = 1; i <= count; i++) if (!(await submit("plan.remove", { index: view.plan.actions.length - i }))) break;
      return showGame();
    }
    case "close":
      return dialog.close();
    case "discard":
      dialog.close();
      if (data["then"] === "reload") {
        dropArrival();
        await games.load(games.slotId!, "current", { discard: true });
        started = false;
        return showGame();
      }
      await games.close({ discard: true });
      return showTitle();
    case "new": {
      const seed = app.querySelector<HTMLInputElement>("#seed")?.value.trim();
      leave();
      await games.newGame(seed || undefined, {}, choose(content.campaigns, picked).campaign.id);
      started = true;
      return showGame();
    }
    case "load": {
      leave();
      const { recovered } = await games.load(data["slot"]!);
      started = false;
      await showGame();
      if (recovered) {
        showDialog(t("dialog.backupTitle"), `<p>${t("dialog.backupBody")}</p>`, closeButton(t("dialog.carryOn")));
      }
      return;
    }
    case "recover":
      leave();
      await games.load(data["slot"]!, "previous");
      started = false;
      return showGame();
    case "delete": {
      const slotId = data["slot"]!;
      const revision = shown.get(slotId);
      if (revision === undefined) return showTitle(t("title.changed"));
      const damaged = data["damaged"] !== undefined;
      confirming = { slotId, revision, mode: damaged ? "quarantine" : "delete" };
      return showDialog(t(damaged ? "dialog.removeTitle" : "dialog.deleteTitle"),
        `<p>${t(damaged ? "dialog.removeBody" : "dialog.deleteBody")}</p>`,
        `${closeButton(t("dialog.keepIt"))}<button type="button" data-do="delete-now">${t(damaged ? "dialog.remove" : "dialog.delete")}</button>`);
    }
    case "delete-now": {
      const { slotId, revision, mode } = confirming!;
      try {
        await platform.storage.remove(slotId, revision, mode);
      } catch (error) {
        if (!(error instanceof SlotConflictError || error instanceof SlotDamagedError)) throw error;
        dialog.close();
        return showTitle(t("title.changed"));
      }
      dialog.close();
      return showTitle();
    }
    case "import": {
      const file = await platform.importFile();
      if (file === undefined) return;
      await games.importEnvelope(file);
      leave();
      started = false;
      return showGame();
    }
    case "export":
      return platform.exportFile("goose-in-the-bus-lane-save.json", games.exportEnvelope());
    case "copy":
      await games.saveCopy();
      return announce(t("announce.copied"));
    case "menu":
      if (games.status !== "saved") return askToLeave("menu");
      await games.close();
      return showTitle();
    case "retry":
    case "keep":
      if (dialog.open) dialog.close();
      await (data["do"] === "retry" ? games.retry() : games.keepAsNewSlot());
      if (data["then"] === "menu") {
        await games.close();
        return showTitle();
      }
      return showGame();
    case "reload":
      if (games.status !== "saved") return askToLeave("reload");
      dropArrival();
      await games.load(games.slotId!);
      started = false;
      return showGame();
    case "plan": {
      if (button.getAttribute("aria-disabled") === "true") return;
      const params: Record<string, string | number> = { actionType: data["type"]! };
      if (data["target"]) params["targetId"] = data["target"];
      if (data["choice"]) params["choiceId"] = data["choice"];
      const amount = app.querySelector<HTMLInputElement>(`input[data-amount="${CSS.escape(data["type"]!)}"]`);
      if (amount) {
        const cents = toCents(amount.value);
        if (cents === undefined) return showDialog(t("dialog.refusedTitle"), `<p>${t("dialog.amount")}</p>`, closeButton());
        Object.assign(params, { amountCents: cents });
      }
      if (await submit("plan.add", params)) {
        steps.push(1);
        announce(t("announce.added"));
        // A walk is watched on the board, not behind the panel that started it.
        if (data["type"] === "travel") {
          panel = undefined;
          arriving = data["open"] ?? "";
        }
      }
      return showGame();
    }
    case "route": {
      if (button.getAttribute("aria-disabled") === "true") return;
      const view = (await games.snapshot()).scene.view.kindView as View;
      const route = view.planning.destinations.find((d) => d.locationId === data["target"])?.route ?? [];
      let added = 0;
      for (const targetId of route) {
        if (!(await submit("plan.add", { actionType: "travel", targetId }))) break;
        added++;
      }
      if (added) steps.push(added);
      panel = undefined;
      if (added === route.length) arriving = data["open"] ?? "";
      announce(t("announce.added"));
      return showGame();
    }
    case "remove":
      steps.length = 0;
      await submit("plan.remove", { index: Number(data["index"]) });
      return showGame();
    case "clear":
      steps.length = 0;
      await submit("plan.clear");
      return showGame();
    case "end": {
      const view = (await games.snapshot()).scene.view.kindView as View;
      const unanswered = view.pendingEventResponses.filter(
        (event) => !view.plan.actions.some((a) => a.type === "respond_to_event" && a.targetId === event.id),
      ).length;
      if (unanswered) {
        const waiting = unanswered === 1 ? t("dialog.answerOne") : t("dialog.answerMany", { count: unanswered });
        return showDialog(t("dialog.answerTitle"), `<p>${waiting}</p>`, closeButton());
      }
      panel = undefined;
      app.querySelector<HTMLDialogElement>("#panel")?.close();
      // Still on the road: get there before asking, so nothing opens over the question.
      if (settle(view, currentSkin())) {
        panel = undefined;
        await showGame();
      }
      const lines = endWeekLines(view, names, campaignOf(games.campaignId).content);
      // A board keeps these in a panel, so ending the week says them again.
      if (currentSkin() !== "standard") lines.push(...weekWarnings({ view, names: holding(names, view) }));
      // The engine would refuse the week, so ending it is not offered while an entry is refused.
      const confirm = view.planning.entries.every((e) => e.ok) ? `<button type="button" class="primary" data-do="end-now">${t("plan.end")}</button>` : "";
      return showDialog(t("dialog.endTitle"), lines.map((l) => `<p>${esc(l)}</p>`).join("") || `<p>${t("end.plain")}</p>`,
        `${closeButton(t("dialog.notYet"))}${confirm}`);
    }
    case "end-now": {
      dialog.close();
      const before = (await games.snapshot()).scene.view.kindView as View;
      const result = await games.submit("end_week");
      if (!result.ok) return refused(result.errors);
      await showGame();
      const week = {
        changes: result.changes.filter((change) => change.visible),
        messages: result.messages.filter((message) => message.visible),
      };
      // Who holds a place is read after the week has run: that is when it was lost.
      const after = (await games.snapshot()).scene.view.kindView as View;
      showWeekReport(week, before.calendar.currentWeek, holding(names, after), before.inventory, after.finances.cashCents - before.finances.cashCents);
      return;
    }
  }
}

document.addEventListener("change", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.dataset["skinChoice"] !== undefined) {
    if (!chooseSkin(target.value)) announce(t("skin.notKept"));
    target.closest<HTMLElement>(".title-screen")!.dataset["titleSkin"] = currentSkin();
    broken = undefined;
    return;
  }
  if (!(target instanceof HTMLSelectElement)) return;
  const name = target.dataset["choice"];
  if (!name || busy) return;
  // The setting and game choices update the pitch to match what "New game" will start.
  picked[name] = target.value;
  const seed = app.querySelector<HTMLInputElement>("#seed")?.value ?? "";
  busy = true;
  void showTitle()
    .then(() => {
      const field = app.querySelector<HTMLInputElement>("#seed");
      if (field) field.value = seed;
    })
    .finally(() => (busy = false));
});

document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>("[data-do]");
  if (!button || busy) return;
  busy = true;
  void inTurn(() => handle(button)
    .catch(async (error: unknown) => {
      if (dialog.open) dialog.close();
      if ((error instanceof SaveBlockedError || error instanceof UnsavedError) && games.isOpen) return showGame();
      if (error instanceof LoadError && !games.isOpen) return showTitle(said(error));
      if (error instanceof SaveTooLargeError) {
        // Part of a route may already have been taken.
        await showGame();
        return showDialog(t("dialog.fullTitle"), `<p>${t("dialog.full")}</p>`, `<button type="button" data-do="export">${t("banner.export")}</button>${closeButton()}`);
      }
      if (error instanceof SeedTooLongError) {
        const length = app.querySelector<HTMLInputElement>("#seed")!.value.trim().length;
        return showDialog(t("dialog.refusedTitle"), `<p>${esc(t("dialog.seed", { max: MAX_SEED_CHARS, count: length }))}</p>`, closeButton());
      }
      showDialog(t("dialog.wrong"), `<p>${esc(said(error))}</p>`, closeButton());
    }))
    .finally(() => (busy = false));
});

async function boot(): Promise<void> {
  platform = await detectPlatform("life-in-the-fast-lane");
  games = new GameSessions({
    engine: content.engine,
    registry: content.registry,
    storage: platform.storage,
    campaignId: content.campaignId,
    ...(platform.setUnsaved ? { onUnsaved: platform.setUnsaved } : {}),
  });
  // The browser shows its own wording, and a closed tab or a killed process may skip it.
  window.addEventListener("beforeunload", (event) => {
    if (games.unsaved) event.preventDefault();
  });
  await showTitle();
}

void boot().catch((error: unknown) => {
  app.innerHTML = `<p class="banner" role="alert">${esc(t("app.failed", { reason: (error as Error).message }))}</p>`;
});
