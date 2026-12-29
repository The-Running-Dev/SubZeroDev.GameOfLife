/**
 * `design/42` case S8. The fixture is a save envelope written by the `0.1.0` campaign on the
 * engine it was published with, and it is never regenerated: it stands for a file a player
 * already has. It is loaded the way a host loads one, through the session layer.
 */

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { host } from "./stable-life.host.js";

const bytes = readFileSync(new URL("./fixtures/stable-life-0.1.0.save.json", import.meta.url), "utf8");

interface Envelope {
  campaignVersion: string;
  replayCompatible: boolean;
  state: { kindState: { calendar: { currentWeek: number }; player: { finances: { cashCents: number } } } };
}

const kept = JSON.parse(bytes) as Envelope;

describe("a 0.1.0 save under 0.2.0", () => {
  it("loads with its progress and only the one goal, and is no longer replayable", async () => {
    const { load, view, save } = host();
    const id = await load(bytes);
    const loaded = await view(id);
    expect(loaded.calendar.currentWeek).toBe(kept.state.kindState.calendar.currentWeek);
    expect(loaded.finances.cashCents).toBe(kept.state.kindState.player.finances.cashCents);
    expect(loaded.goals.map((goal) => goal.definitionId)).toEqual(["goal-stable-life"]);
    const resaved = JSON.parse(await save(id)) as Envelope;
    expect([resaved.campaignVersion, resaved.replayCompatible]).toEqual(["0.2.0", false]);
  });

  it("plays a week, saves, and loads again", async () => {
    const { load, view, save, endWeek } = host();
    const id = await load(bytes);
    expect((await endWeek(id)).ok).toBe(true);
    const week = (await view(id)).calendar.currentWeek;
    const again = await load(await save(id));
    expect((await view(again)).calendar.currentWeek).toBe(week);
  });

  it("can still find work, and is still played to an ending", async () => {
    const { layer, load, view, answer, endWeek } = host();
    const id = await load(bytes);
    const add = (actionType: string, targetId?: string) =>
      layer.submitAction(id, "plan.add", { actionType, ...(targetId ? { targetId } : {}) });
    await answer(id);
    await add("travel", "employment-office");
    await add("search_for_work");
    await add("apply_for_job", "job-dishwasher");
    await endWeek(id);
    await endWeek(id);
    expect((await view(id)).career.currentEmployment?.jobId).toBe("job-dishwasher");
    let ended = false;
    for (let week = 0; week < 52 && !ended; week++) ended = !(await endWeek(id)).ok;
    expect((await layer.getView(id)).status).not.toBe("active");
  });
});
