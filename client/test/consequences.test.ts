/** What socialising, moving home and dropping a course will do, said before each is planned. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PlanningOption, PortableCampaign, SimulationView } from "@the-running-dev/game-engine";

import { loadGameContent } from "../src/content.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions, previewKey } from "../src/platform/session.js";
import { TextGame } from "../src/text/game.js";
import { money } from "../src/ui/money.js";
import { naming } from "../src/ui/text.js";
import { consequences, optionWords } from "../src/ui/words.js";

const load = (file: string) => loadGameContent(JSON.parse(readFileSync(new URL(`../../content/${file}`, import.meta.url), "utf8")) as PortableCampaign);

async function start(file: string) {
  const pack = load(file);
  const games = new GameSessions({ engine: pack.engine, registry: pack.registry, storage: new MemorySaveStorage(), campaignId: pack.campaignId });
  await games.newGame("consequences");
  const text = new TextGame(pack, games, { write: async () => {}, read: async () => undefined });
  const read = async () => {
    const snapshot = await games.snapshot();
    const view = snapshot.scene.view.kindView as SimulationView;
    return { snapshot, view, names: naming(pack.content, snapshot.strings), content: pack.content };
  };
  /** Plans the way to somewhere an action can be taken. */
  const goFor = async (actionType: string) => {
    const { view } = await read();
    if (view.planning.options.some((o) => o.actionType === actionType && o.available)) return;
    const place = view.planning.destinations.find((d) => d.options.some((o) => o.actionType === actionType));
    for (const targetId of place!.route) await games.submit("plan.add", { actionType: "travel", targetId });
  };
  const offer = async (actionType: string, targetId?: string): Promise<PlanningOption> => {
    const { view } = await read();
    return view.planning.options.find((o) => o.actionType === actionType && o.available && (!targetId || o.targetId === targetId))!;
  };
  return { pack, games, text, read, goFor, offer };
}

const campaigns = [["stable-life.json"], ["bulgaria.json"], ["classic-hard-climber.json"]] as const;

describe.each(campaigns)("%s", (file) => {
  it("says what socialising adds, as the engine works it out, and adds nothing to the plan", async () => {
    const { text, read, goFor, offer } = await start(file);
    await goFor("socialize");
    const option = await offer("socialize");
    const before = await read();
    const planned = before.view.plan.actions.length;
    const said = optionWords(option, before).results;
    const look = await text.run("look");
    expect((await read()).view.plan.actions).toHaveLength(planned);
    // What the entry says once it is planned is what was said beforehand.
    const preview = before.snapshot.previews[previewKey(option)]!;
    const bonds = preview.changes.filter((c) => /^player\.relationships\..+\.(affinity|trust)$/.test(c.path));
    expect(bonds.map((c) => c.path.split(".").at(-1)).sort()).toEqual(["affinity", "trust"]);
    for (const change of bonds) {
      const line = said.find((l) => l.startsWith(change.path.endsWith("affinity") ? "Affinity" : "Trust"))!;
      expect(line).toContain(`+${Number(change.value) - Number(change.previous)} (${change.previous} → ${change.value})`);
      expect(look).toContain(line);
    }
    expect(said.join("\n")).toContain("+5");
    expect(said.join("\n")).toContain("+2");
  });

  it("sets out what a move costs now and every week, and when the new charges begin", async () => {
    const { games, text, read, goFor, offer, pack } = await start(file);
    await goFor("move_housing");
    const option = await offer("move_housing");
    const before = await read();
    const said = consequences(option, before).join("\n");
    const look = await text.run("look");
    const home = (pack.content.housing as unknown as { id: string; weeklyCostCents: number; utilitiesCents: number; transportCents: number }[]).find((h) => h.id === option.targetId)!;
    const total = home.weeklyCostCents + home.utilitiesCents + home.transportCents;
    for (const line of [
      `Paid now, once: ${money(option.moneyCostCents)}.`,
      `Rent: ${money(home.weeklyCostCents)} a week.`,
      `Utilities: ${money(home.utilitiesCents)} a week.`,
      `Transport: ${money(home.transportCents)} a week.`,
      `Housing costs in all: ${money(total)} every week.`,
      "The new home's charges start at the end of week 1.",
    ]) {
      expect(said).toContain(line);
      expect(look).toContain(line);
    }
    // The engine charges exactly that at the end of the week the move is made.
    await games.submit("plan.add", { actionType: "move_housing", targetId: option.targetId! });
    expect((await read()).view.planning.forecast!.housingChargeCents).toBe(total);
  });
});

it("writes Sofia's move in euros", async () => {
  const { text, read, goFor, offer } = await start("bulgaria.json");
  await goFor("move_housing");
  const option = await offer("move_housing");
  await text.run("look");
  expect(consequences(option, await read()).join("\n")).toContain("€");
});

it("leaves transport out of the weekly total while a bicycle works, and says so", async () => {
  const { games, text, read, goFor, offer } = await start("stable-life.json");
  await goFor("shop");
  await games.submit("plan.add", { actionType: "shop", targetId: "item-used-bicycle" });
  await goFor("move_housing");
  const option = await offer("move_housing", "housing-cheap-studio");
  await text.run("look");
  const said = consequences(option, await read()).join("\n");
  expect(said).toContain("Transport: $15.00 a week, not charged while your");
  expect(said).toContain("Housing costs in all: $178.00 every week.");
});

it("says the tuition already paid stays paid before a course is dropped", async () => {
  const { games, text, read, goFor, offer } = await start("stable-life.json");
  await goFor("enroll_course");
  const enroll = await offer("enroll_course");
  await games.submit("plan.add", { actionType: "enroll_course", targetId: enroll.targetId! });
  await goFor("withdraw_course");
  const option = await offer("withdraw_course", enroll.targetId);
  const now = await read();
  // Enrolling is still only planned, so the payment is the entry's.
  const paid = enroll.moneyCostCents;
  expect(paid).toBeGreaterThan(0);
  const look = await text.run("look");
  const line = `The ${money(paid)} tuition you paid is not refunded.`;
  expect(optionWords(option, now).results).toContain(line);
  expect(look).toContain(line);
  // It is not a price on withdrawing.
  expect(optionWords(option, now).fee).not.toContain("$");
});
