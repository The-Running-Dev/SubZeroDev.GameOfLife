/**
 * Every choice shows all its consequences before it is made. The clients show time, money, needs and
 * answer previews themselves; what they do not show has to be in the words beside the choice: an
 * item's description, a course's, home's or offer's name, a choice's label.
 */
import { readFileSync } from "node:fs";

import {
  buildValidatedContentRegistry,
  createCountingIds,
  createEngine,
  createSessionLayer,
  fromPortable,
  simulationKind,
} from "@the-running-dev/game-engine";
import { describe, expect, it } from "vitest";

const read = (file: string) => JSON.parse(readFileSync(new URL(`../../content/${file}`, import.meta.url), "utf8"));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const signed = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);
const stat = (target: string, value: number) => `${cap(target.split(".").at(-1)!)} ${signed(value)}`;

for (const { file, id } of read("manifest.json").campaigns as { file: string; id: string }[]) {
  const { built } = fromPortable(read(file));
  const content = built!.campaign.content as Any;
  const text = (key: string) => built!.strings.get(key) ?? "";
  const symbol = built!.strings.get("campaign.currency") === "EUR" ? "€" : "$";
  const money = (cents: number) => `${symbol}${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;

  describe(`${id}: what a choice brings is said before it is made`, () => {
    it("says every effect of an item in its description", () => {
      const missing = content.items.flatMap((item: Any) => {
        const said = [
          ...item.effects.filter((e: Any) => !e.target.startsWith("player.reputation.")).map((e: Any) =>
            e.target === "calendar.committedTimeUnits"
              ? `job and course time ${e.operation === "subtract" ? "−" : "+"}${e.value} a week`
              : stat(e.target, e.operation === "subtract" ? -e.value : e.value),
          ),
          ...Object.entries((item.consumable?.needDeltas ?? {}) as Record<string, number>).map(([need, value]) =>
            need === "satiety" && value === 100 ? "fills you up" : stat(need, value),
          ),
          ...(item.weeklyCostCents ? [`${money(item.weeklyCostCents)} a week`] : []),
          ...(item.maintenanceRules ?? []).map((r: Any) => `${money(r.costCents)} and ${r.timeCost} time every ${r.intervalWeeks} weeks`),
          ...(item.category === "vehicles" ? [`no ${money(content.housing[0].transportCents)} fare`] : []),
        ];
        if (said.length === 0) said.push("Changes no figure");
        expect(text(item.descriptionKey)).not.toMatch(/employability|prestige/i);
        const description = text(item.descriptionKey);
        return said.filter((part) => !description.includes(part)).map((part) => `${item.id}: ${part}`);
      });
      expect(missing).toEqual([]);
    });

    it("names what a course teaches and what a home gives back", () => {
      const missing = [
        ...content.courses.flatMap((course: Any) =>
          course.rewards.map((r: Any) => [
            course.nameKey,
            r.type === "skill" ? `${cap(r.target)} to at least ${r.value}` : `${cap(r.target)} ${signed(r.value)}`,
          ]),
        ),
        ...content.housing.flatMap((home: Any) =>
          [["Energy", home.energyRecoveryModifier], ["Happiness", home.happinessModifier], ["Health", home.healthModifier]]
            .filter(([, value]) => value)
            .map(([need, value]) => [home.nameKey, `${need} ${signed(value as number)}`]),
        ),
      ].filter(([key, part]) => !text(key!).includes(part!));
      expect(missing).toEqual([]);
    });

    it("names the job an offer puts the player in", () => {
      for (const offer of content.opportunities.filter((o: Any) => o.kind === "job_offer")) {
        const job = content.jobs.find((j: Any) => j.id === offer.targetId);
        expect(text(offer.nameKey)).toContain(text(job.titleKey));
      }
    });

    it("says what an answer may bring later, or what it does to a person", () => {
      for (const event of content.events) {
        for (const choice of event.choices ?? []) {
          for (const { outcome } of choice.outcomes) {
            for (const later of outcome.scheduledEvents ?? []) {
              const bill = content.events.find((e: Any) => e.id === later.eventId).automaticOutcome.rewards[0].value;
              expect(text(choice.labelKey)).toContain(`${money(-bill)} penalty in ${later.inWeeks} weeks`);
            }
            for (const reward of outcome.rewards ?? []) {
              if (reward.type === "relationship") {
                expect(text(choice.labelKey)).toContain(signed(reward.value));
              }
            }
          }
        }
      }
    });

    it("describes Home as any home, not only the first", () => {
      const home = content.locations.find((l: Any) => l.id === "home");
      expect(text(home.descriptionKey)).not.toMatch(/rented|cheap|panel block|a room/i);
    });

    it("claims no hiring result for an interview, which is decided apart from it", () => {
      const event = content.events.find((e: Any) => e.id === "event-job-interview-invitation");
      for (const choice of event.choices) {
        for (const { outcome } of choice.outcomes) {
          for (const message of outcome.messages) expect(text(message.key)).not.toMatch(/\bjob\b|hired|starts on/i);
        }
      }
    });

    it("does not call the Recreation Area the only place that helps twice, as resting does too", () => {
      const area = content.locations.find((l: Any) => l.id === "recreation-area");
      expect(text(area.descriptionKey)).not.toMatch(/only place|two needs/i);
    });
  });
}

/**
 * The same words against what the engine does. Events and offers are taken out so that nothing else
 * moves a figure, courses last one week and cost nothing, and needs drift far from their limits.
 */
describe("the words match what the engine does", () => {
  const start = async (change: (content: Any) => void = () => {}) => {
    const portable = read("stable-life.json");
    const content = portable.campaign.content;
    content.events = [];
    content.opportunities = [];
    content.needDriftPerWeek = { health: -20, energy: -20, happiness: -20, satiety: -20, stress: 20 };
    content.needThresholds = [];
    content.scenarios[0].startingCashCents = 10_000_000;
    content.scenarios[0].startingInventory = [];
    for (const course of content.courses) {
      course.durationWeeks = 1;
      course.tuitionCents = 0;
      Object.assign(course.failureRules, { minimumAttendanceRatio: 0, minimumStudyUnitsPerWeek: 0, maximumMissedSessions: 9 });
    }
    change(content);
    const { built } = fromPortable(portable);
    const kinds = { simulation: simulationKind } as Any;
    const registry = buildValidatedContentRegistry([built!], kinds).value!;
    const sessions = new Map<string, Any>();
    const layer = createSessionLayer({
      engine: createEngine({ kinds, registry, ids: createCountingIds() }),
      registry,
      persistence: {
        sessions: {
          get: async (key: string) => sessions.get(key),
          put: async (r: Any) => void sessions.set(r.sessionId, { ...r }),
          delete: async (key: string) => void sessions.delete(key),
        },
        saves: { get: async () => undefined, put: async () => {}, listByProfile: async () => [], delete: async () => {} },
      },
    });
    const { sessionId } = await layer.createSession({ campaignId: built!.campaign.id, seed: "words" });
    const view = async () => (await layer.getView(sessionId)).kindView as Any;
    const add = async (actionType: string, targetId?: string) => {
      const result = await layer.submitAction(sessionId, "plan.add", { actionType, ...(targetId ? { targetId } : {}) });
      expect(result.ok, `${actionType} ${targetId}: ${JSON.stringify(result)}`).toBe(true);
    };
    const endWeek = async () => expect((await layer.submitAction(sessionId, "end_week")).ok).toBe(true);
    return { content, view, add, endWeek, text: (key: string) => built!.strings.get(key) ?? "" };
  };

  const source = read("stable-life.json").campaign.content;

  it.each(source.courses.map((c: Any) => c.id) as string[])("%s gives what its name says", async (id: string) => {
    const game = await start();
    const course = game.content.courses.find((c: Any) => c.id === id);
    const before = await game.view();
    await game.add("travel", "recreation-area");
    await game.add("travel", "community-college");
    await game.add("enroll_course", id);
    // A course passes at a week's end; with nothing asked of the student, the first or second.
    await game.endWeek();
    await game.endWeek();
    const after = await game.view();
    for (const reward of course.rewards) {
      if (reward.type === "skill") {
        const had = before.skills[reward.target] ?? 0;
        // Kitchen work already gives some Cooking, so a sum and a floor come out differently.
        if (reward.target === "cooking") expect(had).toBeGreaterThan(0);
        expect(after.skills[reward.target]).toBe(Math.max(had, reward.value));
        expect(game.text(course.nameKey)).toContain(`${cap(reward.target)} to at least ${reward.value}`);
      } else {
        const gained = after.attributes[reward.target] - before.attributes[reward.target];
        expect(game.text(course.nameKey)).toContain(`${cap(reward.target)} ${signed(gained)}`);
      }
    }
  });

  it.each(source.items.map((i: Any) => i.id) as string[])("%s does what its description says", async (id: string) => {
    const week = async (buy: boolean) => {
      const game = await start();
      await game.add("travel", "market");
      if (buy) await game.add("shop", id);
      await game.endWeek();
      return { game, view: await game.view() };
    };
    const [without, with_] = [await week(false), await week(true)];
    const item = with_.game.content.items.find((i: Any) => i.id === id);
    const description = with_.game.text(item.descriptionKey);
    for (const need of ["health", "energy", "happiness", "stress"]) {
      const change = with_.view.needs[need] - without.view.needs[need];
      if (change) expect(description).toContain(`${cap(need)} ${signed(change)}`);
      else expect(description).not.toContain(`${cap(need)} `);
    }
    expect(with_.view.reputation).toEqual(without.view.reputation);
  });

  it.each(source.housing.slice(1).map((h: Any) => h.id) as string[])("%s gives back what its name says", async (id: string) => {
    const week = async (move: boolean) => {
      const game = await start();
      if (move) await game.add("move_housing", id);
      await game.endWeek();
      return { game, view: await game.view() };
    };
    const [stay, moved] = [await week(false), await week(true)];
    const home = moved.game.content.housing.find((h: Any) => h.id === id);
    const name = moved.game.text(home.nameKey);
    for (const need of ["energy", "happiness", "health"]) {
      const change = moved.view.needs[need] - stay.view.needs[need];
      if (change) expect(name).toContain(`${cap(need)} ${signed(change)}`);
      else expect(name).not.toContain(`${cap(need)} `);
    }
  });

  it("the bicycle saves the fare and costs what it says to run and keep", async () => {
    const week = async (buy: boolean) => {
      const game = await start();
      await game.add("travel", "market");
      if (buy) await game.add("shop", "item-used-bicycle");
      await game.endWeek();
      return { game, view: await game.view() };
    };
    const [without, with_] = [await week(false), await week(true)];
    const bicycle = with_.game.content.items.find((i: Any) => i.id === "item-used-bicycle");
    const rule = bicycle.maintenanceRules[0];
    const fare = with_.game.content.housing[0].transportCents;
    const spent = without.view.finances.cashCents - with_.view.finances.cashCents;
    expect(spent).toBe(bicycle.purchasePriceCents + bicycle.weeklyCostCents - fare);
    const owned = with_.view.inventory.find((i: Any) => i.definitionId === "item-used-bicycle");
    const upkeep = with_.view.planning.options.find((o: Any) => o.actionType === "maintain_item" && o.targetId === owned.instanceId);
    expect([upkeep.moneyCostCents, upkeep.timeCost]).toEqual([rule.costCents, rule.timeCost]);
  });

  it.each(["item-microwave", "item-washing-machine"])("%s frees one unit of a week that has a course in it", async (id: string) => {
    const free = async (buy: boolean, enrol: boolean) => {
      const game = await start((content) => {
        for (const course of content.courses) course.durationWeeks = 8;
      });
      if (enrol) {
        await game.add("travel", "recreation-area");
        await game.add("travel", "community-college");
        await game.add("enroll_course", "course-night-class-supervision");
        await game.endWeek();
        await game.add("travel", "recreation-area");
        await game.add("travel", "home");
      }
      await game.add("travel", "market");
      if (buy) await game.add("shop", id);
      await game.endWeek();
      return (await game.view()).planning.remainingTimeUnits as number;
    };
    expect((await free(true, true)) - (await free(false, true))).toBe(1);
    // With neither a job nor a course there is nothing to shorten, which is why the words name them.
    expect((await free(true, false)) - (await free(false, false))).toBe(0);
  });

  it("promises no employability or prestige anywhere, since no client shows either and no rule reads them", () => {
    const promised = read("manifest.json").campaigns.flatMap(({ file }: Any) =>
      [...fromPortable(read(file)).built!.strings].filter(([, words]) => /employab|prestige/i.test(words)),
    );
    expect(promised).toEqual([]);
  });
});
