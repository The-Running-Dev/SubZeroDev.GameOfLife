import type { PortableCampaign, ValidationError } from "@the-running-dev/game-engine";
import portable from "../../content/stable-life.json";
import { loadGameContent } from "./content.js";
import { detectPlatform, type Platform } from "./platform/detect.js";
import { GameSessions, LoadError, SaveBlockedError } from "./platform/session.js";
import type { SlotSummary } from "./platform/storage.js";
import { gameView, report, type View } from "./ui/game-view.js";
import { esc, naming, type Naming } from "./ui/text.js";
import "./styles.css";

const app = document.querySelector<HTMLElement>("#app")!;
const dialog = document.querySelector<HTMLDialogElement>("#dialog")!;
const announcer = document.querySelector<HTMLElement>("#announcer")!;

const content = loadGameContent(portable as unknown as PortableCampaign);
let platform: Platform;
let games: GameSessions;
let names: Naming;
let busy = false;

const announce = (text: string): void => {
  announcer.textContent = "";
  requestAnimationFrame(() => (announcer.textContent = text));
};

function showDialog(title: string, body: string, buttons: string): void {
  dialog.innerHTML = `<h2 id="dialog-title">${esc(title)}</h2>${body}<div class="row">${buttons}</div>`;
  if (!dialog.open) dialog.showModal();
}

const closeButton = (label = "Close"): string => `<button type="button" data-do="close">${label}</button>`;

/** Re-renders in place, keeping keyboard focus on the control that was used. */
function paint(html: string): void {
  const key = (document.activeElement as HTMLElement | null)?.dataset["key"];
  const open = [...app.querySelectorAll<HTMLDetailsElement>("details[open][data-key]")].map((d) => d.dataset["key"]!);
  app.innerHTML = html;
  for (const name of open) {
    const details = app.querySelector<HTMLDetailsElement>(`details[data-key="${CSS.escape(name)}"]`);
    if (details) details.open = true;
  }
  if (key) app.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus();
}

async function showGame(): Promise<void> {
  const snapshot = await games.snapshot();
  names = naming(content.content, snapshot.strings);
  paint(
    gameView({
      snapshot,
      view: snapshot.scene.view.kindView as View,
      status: games.status,
      history: games.history(),
      content: content.content,
      names,
    }),
  );
}

async function showTitle(problem = ""): Promise<void> {
  const slots = [...(await platform.storage.list())].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const describe = async (slot: SlotSummary) => {
    const record = await platform.storage.read(slot.slotId);
    try {
      const week = await games.inspect(record!.current, (scene) => (scene.view.kindView as View).calendar.currentWeek);
      return { slot, label: `Week ${week}`, problem: "", hasPrevious: record!.previous !== undefined };
    } catch (error) {
      return { slot, label: "Unreadable save", problem: (error as Error).message, hasPrevious: record?.previous !== undefined };
    }
  };
  const saves = await Promise.all(slots.map(describe));
  const latest = saves.find((s) => s.slot.slotId.startsWith("auto-") && !s.problem);
  const row = ({ slot, label, problem, hasPrevious }: Awaited<ReturnType<typeof describe>>) => {
    const kind = slot.slotId.startsWith("manual-") ? "Saved copy" : "Autosave";
    const when = new Date(slot.savedAt).toLocaleString();
    const button = (name: string, text: string) =>
      `<button type="button" data-do="${name}" data-slot="${esc(slot.slotId)}" data-key="${name}:${esc(slot.slotId)}" aria-label="${esc(`${text}: ${kind}, ${label}, ${when}`)}">${text}</button>`;
    return `<li><span><strong>${esc(label)}</strong> ${kind}, ${esc(when)}</span><div class="row">
      ${problem ? "" : button("load", "Load")}${problem && hasPrevious ? button("recover", "Load the previous copy") : ""}${button("delete", "Delete")}</div>
      ${problem ? `<p class="why">${esc(problem)}</p>` : ""}</li>`;
  };
  paint(`<section class="title card">
    <h1>Life in the Fast Lane</h1>
    <p>Fifty-two weeks to turn a rented room and two hundred dollars into something that survives a bad month.</p>
    ${platform.warning ? `<p class="banner">${esc(platform.warning)}</p>` : ""}
    ${problem ? `<p class="banner" role="alert">${esc(problem)}</p>` : ""}
    <div class="row">
      ${latest ? `<button type="button" class="primary" data-do="load" data-slot="${esc(latest.slot.slotId)}" data-key="continue">Continue</button>` : ""}
      <button type="button" ${latest ? "" : 'class="primary"'} data-do="new" data-key="new">New game</button>
      <button type="button" data-do="import" data-key="import">Import a save</button>
    </div>
    <details data-key="seed"><summary>Game seed (optional)</summary><label>The same seed and choices give the same game <input id="seed" autocomplete="off" /></label></details>
    ${saves.length ? `<h2>Saved games</h2><ul class="saves">${saves.map(row).join("")}</ul>` : ""}
  </section>`);
}

function refused(errors: readonly ValidationError[]): void {
  const first = errors[0]!;
  const planIndex = (first.details as { planIndex?: number } | undefined)?.planIndex;
  const reason = names.text(first.messageKey, first.code);
  showDialog("Not possible", `<p>${esc(reason)}${planIndex === undefined ? "" : ` (planned item ${planIndex + 1})`}</p>`, closeButton());
}

async function submit(actionId: string, params?: Record<string, string | number>): Promise<boolean> {
  const result = await games.submit(actionId, params);
  if (!result.ok) refused(result.errors);
  return result.ok;
}

async function handle(button: HTMLElement): Promise<void> {
  const data = button.dataset;
  switch (data["do"]) {
    case "close":
      return dialog.close();
    case "new": {
      const seed = app.querySelector<HTMLInputElement>("#seed")?.value.trim();
      await games.newGame(seed || undefined);
      return showGame();
    }
    case "load":
      await games.load(data["slot"]!);
      return showGame();
    case "recover":
      await games.load(data["slot"]!, "previous");
      return showGame();
    case "delete":
      return showDialog("Delete this save?", "<p>It cannot be brought back.</p>",
        `${closeButton("Keep it")}<button type="button" data-do="delete-now" data-slot="${esc(data["slot"]!)}">Delete</button>`);
    case "delete-now": {
      const record = await platform.storage.read(data["slot"]!);
      if (record) await platform.storage.remove(record.slotId, record.generation);
      dialog.close();
      return showTitle();
    }
    case "import": {
      const file = await platform.importFile();
      if (file === undefined) return;
      await games.importEnvelope(file);
      return showGame();
    }
    case "export":
      return platform.exportFile("fast-lane-save.json", games.exportEnvelope());
    case "copy":
      await games.saveCopy();
      return announce("Copy saved.");
    case "menu":
      return showTitle();
    case "retry":
      await games.retry();
      return showGame();
    case "keep":
      await games.keepAsNewSlot();
      return showGame();
    case "reload":
      await games.load(games.slotId!);
      return showGame();
    case "plan": {
      if (button.getAttribute("aria-disabled") === "true") return;
      const params: Record<string, string | number> = { actionType: data["type"]! };
      if (data["target"]) params["targetId"] = data["target"];
      if (data["choice"]) params["choiceId"] = data["choice"];
      const amount = app.querySelector<HTMLInputElement>(`input[data-amount="${CSS.escape(data["type"]!)}"]`);
      if (amount) {
        const cents = Math.round(Number(amount.value) * 100);
        if (!(cents > 0)) return showDialog("Not possible", "<p>Enter an amount above zero.</p>", closeButton());
        Object.assign(params, { amountCents: cents });
      }
      if (await submit("plan.add", params)) announce("Added to the plan.");
      return showGame();
    }
    case "remove":
      await submit("plan.remove", { index: Number(data["index"]) });
      return showGame();
    case "clear":
      await submit("plan.clear");
      return showGame();
    case "end": {
      const view = (await games.snapshot()).scene.view.kindView as View;
      const refusedEntries = view.planning.entries.filter((e) => !e.ok).length ?? 0;
      const lines = [
        view.planning.remainingTimeUnits ? `${view.planning.remainingTimeUnits} time units are unused.` : "",
        view.planning.forecast.shortfallCents ? "You will not be able to cover your housing." : "",
        refusedEntries ? `${refusedEntries} planned item(s) will be refused; remove them first.` : "",
      ].filter(Boolean);
      return showDialog("End the week?", lines.map((l) => `<p>${esc(l)}</p>`).join("") || "<p>The week will play out.</p>",
        `${closeButton("Not yet")}<button type="button" class="primary" data-do="end-now">End week</button>`);
    }
    case "end-now": {
      dialog.close();
      if (await submit("end_week")) {
        await showGame();
        const history = games.history();
        const week = history.at(-1);
        if (week) showDialog("What happened", report(week, history.length, names), closeButton("Carry on"));
      }
      return;
    }
  }
}

document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>("[data-do]");
  if (!button || busy) return;
  busy = true;
  void handle(button)
    .catch(async (error: unknown) => {
      if (dialog.open) dialog.close();
      if (error instanceof SaveBlockedError && games.isOpen) return showGame();
      if (error instanceof LoadError && !games.isOpen) return showTitle(error.message);
      showDialog("Something went wrong", `<p>${esc((error as Error).message)}</p>`, closeButton());
    })
    .finally(() => (busy = false));
});

async function boot(): Promise<void> {
  platform = await detectPlatform("life-in-the-fast-lane");
  games = new GameSessions({
    engine: content.engine,
    registry: content.registry,
    storage: platform.storage,
    campaignId: content.campaignId,
  });
  await showTitle();
}

void boot().catch((error: unknown) => {
  app.innerHTML = `<p class="banner" role="alert">The game could not start: ${esc((error as Error).message)}</p>`;
});
