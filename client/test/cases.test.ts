/** The client's cases from design/42-acceptance-cases.md that need no browser or host. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions, LoadError } from "../src/platform/session.js";
import { endWeekLines, gameView } from "../src/ui/game-view.js";
import { naming } from "../src/ui/text.js";

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8");
const portable = () => JSON.parse(read("../../content/stable-life.json")) as PortableCampaign;
const content = loadGameContent(portable());
const OLD = read("../../src/campaigns/fixtures/stable-life-0.1.0.save.json").trim();

/** This build's content with another campaign version, and no migration. */
function build(version: string) {
  const changed = portable() as unknown as { campaign: { version: string; migration?: unknown } };
  changed.campaign.version = version;
  delete changed.campaign.migration;
  return loadGameContent(changed as unknown as PortableCampaign);
}

const sessions = (storage: MemorySaveStorage, game = content): GameSessions =>
  new GameSessions({ engine: game.engine, registry: game.registry, storage, campaignId: game.campaignId });

async function stored(envelope: string): Promise<MemorySaveStorage> {
  const storage = new MemorySaveStorage();
  await storage.write("auto-x", envelope, null);
  return storage;
}

it("S2: migrates a 0.1.0 save into a new slot, keeps the original and offers no history", async () => {
  const storage = await stored(OLD);
  const game = sessions(storage);
  await game.load("auto-x");

  expect(game.slotId).not.toBe("auto-x");
  expect(JSON.parse(game.exportEnvelope())).toMatchObject({ campaignVersion: "0.2.0", replayCompatible: false });
  expect((storage.slots.get("auto-x")!).current).toBe(OLD);
  expect(game.history()).toBeUndefined();
  // Play goes on: answer whatever was waiting, then end a week.
  for (const event of ((await game.snapshot()).scene.view.kindView as SimulationView).pendingEventResponses) {
    await game.submit("plan.add", { actionType: "respond_to_event", targetId: event.id, choiceId: event.availableChoiceIds.at(-1)! });
  }
  expect((await game.submit("end_week")).errors.map((e) => e.code)).toEqual([]);
  expect(game.status).toBe("saved");

  const reopened = sessions(storage);
  await reopened.load(game.slotId!);
  expect(JSON.parse(reopened.exportEnvelope()).replayCompatible).toBe(false);
});

it("S3: refuses a save too old to migrate and leaves it", async () => {
  const storage = await stored(OLD);
  const failure = await sessions(storage, build("0.3.0")).load("auto-x").catch((e: unknown) => e);
  expect((failure as LoadError).problem).toBe("unreadable_version");
  expect(storage.slots.get("auto-x")!.current).toBe(OLD);
});

it("S4: refuses a save from a newer version and leaves it", async () => {
  const game = sessions(new MemorySaveStorage());
  await game.newGame("newer");
  const newer = game.exportEnvelope();
  const storage = await stored(newer);
  const failure = await sessions(storage, build("0.1.5")).load("auto-x").catch((e: unknown) => e);
  expect((failure as LoadError).problem).toBe("unreadable_version");
  expect(storage.slots.get("auto-x")!.current).toBe(newer);
});

it("P7: shows a checked entry's chance in the plan and in the confirmation", async () => {
  // The published campaign plans no checked action, so the entry is given its chance here.
  const game = sessions(new MemorySaveStorage());
  await game.newGame("chance");
  await game.submit("plan.add", { actionType: "rest" });
  const snapshot = await game.snapshot();
  const view = snapshot.scene.view.kindView as SimulationView;
  view.planning.entries[0]!.successChance = 40;
  const names = naming(content.content, snapshot.strings);
  const note = "40% chance, decided as the week ends.";

  expect(gameView({ snapshot, view, status: "saved", history: [], content: content.content, names })).toContain(note);
  expect(endWeekLines(view, names, content.content).join("\n")).toContain(note);

  view.planning.entries[0]!.successChance = 100;
  expect(endWeekLines(view, names, content.content).join("\n")).toContain("Certain to succeed.");
  expect(endWeekLines(view, names, content.content).join("\n")).not.toContain("decided as the week ends");
});

it("shows the week without a forecast when the engine sends none", async () => {
  const game = sessions(new MemorySaveStorage());
  await game.newGame("no-forecast");
  const snapshot = await game.snapshot();
  const view = snapshot.scene.view.kindView as SimulationView;
  delete (view.planning as { forecast?: unknown }).forecast;
  const names = naming(content.content, snapshot.strings);

  expect(gameView({ snapshot, view, status: "saved", history: [], content: content.content, names })).toContain("No forecast is available");
  expect(() => endWeekLines(view, names, content.content)).not.toThrow();
});

it("shows what wears out and what will not fit next week", async () => {
  const game = sessions(new MemorySaveStorage());
  await game.newGame("wear");
  const snapshot = await game.snapshot();
  const view = snapshot.scene.view.kindView as SimulationView;
  view.inventory.push({ ...view.inventory[0]!, instanceId: "bike-1", definitionId: content.content.items[0]!.id, condition: 0 } as (typeof view.inventory)[number]);
  Object.assign(view.planning.forecast!, { wear: [{ instanceId: "bike-1", condition: 0, unusable: true, broken: false }], nextUncommitted: ["job"] });
  const names = naming(content.content, snapshot.strings);

  const html = gameView({ snapshot, view, status: "saved", history: [], content: content.content, names });
  expect(html).toContain("stops working");
  expect(html).toContain("(unusable)");
  expect(html).toContain("Will not fit next week</dt><dd class=\"bad\">your job");
});

it("S34.3: says a save for another game is not for this one, and leaves it", async () => {
  const other = sessions(new MemorySaveStorage());
  await other.newGame("foreign");
  const envelope = other.exportEnvelope();
  const changed = portable() as unknown as { campaign: { id: string } };
  changed.campaign.id = "another-game";
  const storage = await stored(envelope);
  const failure = await sessions(storage, loadGameContent(changed as unknown as PortableCampaign))
    .load("auto-x")
    .catch((e: unknown) => e);
  expect((failure as LoadError).problem).toBe("other_game");
  expect(storage.slots.get("auto-x")!.current).toBe(envelope);
});
