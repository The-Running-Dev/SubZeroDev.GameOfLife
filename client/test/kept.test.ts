/**
 * A job held before takes a rehire up where it was left, warnings included, so the screens and the
 * text client say so before the player applies. The browser test opens the save this records.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";

import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";
import { MemorySaveStorage } from "../src/platform/memory.js";
import { GameSessions } from "../src/platform/session.js";
import { TextGame } from "../src/text/game.js";
import { naming } from "../src/ui/text.js";
import type { View } from "../src/ui/game-view.js";
import { keptStanding, optionWords } from "../src/ui/words.js";
import { content } from "./published.js";

type Step = { actionId: string; params?: Record<string, string | number> };
const warnings = (player: Player) => (player.kind.player.career.currentEmployment as { warnings?: number } | undefined)?.warnings ?? 0;

/** Hired as a dishwasher, warned once for staying away, then hired elsewhere. */
function leftWarned(seed: string, next: string): Player | undefined {
  const player = new Player(seed).hire("job-dishwasher");
  // The first week away only lowers the figures. The second earns the warning, and has time to apply.
  player.answer().endWeek();
  player.answer();
  if (!player.reach("employment-office", 3) || !player.offer("search_for_work") || !player.offer("apply_for_job", next)) return undefined;
  player.endWeek();
  if (!warnings(player)) return undefined;
  for (let week = 0; week < 3 && player.job === "job-dishwasher"; week++) {
    player.answer();
    if (player.reach("workplace")) player.offer("work");
    player.endWeek();
  }
  return player.job === next ? player : undefined;
}

it("says what a rehire brings back, before the player applies, on both clients", async () => {
  for (let n = 0; n < 80; n++) {
    const seed = `kept-${n}`;
    const player = leftWarned(seed, "job-data-entry-clerk");
    if (!player) continue;
    player.answer();
    if (!player.reach("employment-office", 1)) continue;
    player.offer("search_for_work");

    const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
    await games.newGame(seed);
    for (const step of player.state.actionLog as unknown as Step[]) expect((await games.submit(step.actionId, step.params)).ok).toBe(true);
    const { scene, strings } = await games.snapshot();
    const view = scene.view.kindView as View;
    const standing = view.career.formerStandings?.find((s) => s.jobId === "job-dishwasher");
    const option = view.planning.options.find((o) => o.actionType === "apply_for_job" && o.targetId === "job-dishwasher");
    if (!standing?.warnings || !option) continue;

    const campaign = content.campaigns.find((c) => c.id === content.campaignId)!.content;
    const model = { view, names: naming(campaign, strings), content: campaign };
    const said = optionWords(option, model).results.join(" ");
    expect(said).toContain("Hired back");
    expect(said).toContain(`Warnings already against you: ${standing.warnings}.`);
    expect(said).toContain(`score ${standing.performance}`);

    const text = new TextGame(content, games, { write: async () => undefined, read: async () => undefined });
    expect(await text.run("jobs")).toContain(`Warnings already against you: ${standing.warnings}.`);

    mkdirSync(new URL("../test-data/", import.meta.url), { recursive: true });
    writeFileSync(new URL("../test-data/kept.json", import.meta.url), JSON.stringify({ envelope: games.exportEnvelope(), warnings: standing.warnings }));
    return;
  }
  throw new Error("no seed in 80 left a job warned and was offered it again");
}, 120_000);

/** A line cook who stayed away, went back to washing dishes, and is now asked to cook again. */
function askedBack(seed: string): Player | undefined {
  const player = new Player(seed);
  const job = () => player.job;
  for (let week = 0; week < 30 && job() !== "job-line-cook" && !player.over; week++) playWeek(player, FOOD_SERVICE);
  if (job() !== "job-line-cook" || player.over) return undefined;
  // As above: one week away lowers the figures, the next earns the warning.
  player.answer().endWeek();
  player.answer();
  if (!player.reach("employment-office", 3) || !player.offer("search_for_work") || !player.offer("apply_for_job", "job-dishwasher")) return undefined;
  player.endWeek();
  const offered = () => player.view.activeOpportunities.some((o) => o.kind === "job_offer" && o.targetId === "job-line-cook");
  for (let week = 0; week < 20 && !player.over; week++) {
    if (job() === "job-dishwasher" && offered()) return player;
    player.answer();
    if (player.kind.player.needs.energy < 45 && player.reach("home", 1)) player.offer("rest");
    if (player.reach("workplace")) player.offer("work");
    player.endWeek();
  }
  return undefined;
}

it("says it on an offer of the job back too, and leaves it off the job now held", async () => {
  for (let n = 0; n < 200; n++) {
    const seed = `asked-${n}`;
    const player = askedBack(seed);
    if (!player) continue;
    player.answer();

    const games = new GameSessions({ engine: content.engine, registry: content.registry, storage: new MemorySaveStorage(), campaignId: content.campaignId });
    await games.newGame(seed);
    for (const step of player.state.actionLog as unknown as Step[]) expect((await games.submit(step.actionId, step.params)).ok).toBe(true);
    const { scene, strings } = await games.snapshot();
    const view = scene.view.kindView as View;
    const standing = view.career.formerStandings?.find((s) => s.jobId === "job-line-cook");
    const offer = view.activeOpportunities.find((o) => o.kind === "job_offer" && o.targetId === "job-line-cook");
    const option = view.planning.options.find((o) => o.actionType === "accept_opportunity" && o.targetId === offer?.id);
    if (!standing || !option?.available || (!standing.warnings && (standing.attendanceRatio ?? 100) >= 100)) continue;

    const campaign = content.campaigns.find((c) => c.id === content.campaignId)!.content;
    const model = { view, names: naming(campaign, strings), content: campaign };
    const said = `score ${standing.performance}, attendance ${standing.attendanceRatio}%`;
    expect(optionWords(option, model).results.join(" ")).toContain(said);
    const text = new TextGame(content, games, { write: async () => undefined, read: async () => undefined });
    expect(await text.run("offers")).toContain(said);
    expect(await text.run("look")).toContain(said);
    // The dishwashing left behind earlier is the job held now, and nothing to be hired back into.
    expect(keptStanding("job-dishwasher", model)).toEqual([]);

    writeFileSync(new URL("../test-data/asked.json", import.meta.url), JSON.stringify({ envelope: games.exportEnvelope(), offer: offer!.id, said }));
    // What was said is what accepting does.
    await games.submit("plan.add", { actionType: "accept_opportunity", targetId: offer!.id });
    await games.submit("end_week");
    const after = (await games.snapshot()).scene.view.kindView as View;
    expect(after.career.currentEmployment?.jobId).toBe("job-line-cook");
    return;
  }
  throw new Error("no seed in 200 was asked back to a job left in a poor state");
}, 300_000);
