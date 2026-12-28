/**
 * One test for each confirmed defect of the published 0.1.0 game (S26.2). They use only what both
 * that build and this one have: the exported `content/stable-life.json`, `plan.add`, `end_week` and
 * the saved state. So this file, copied as it is onto the published build, fails there defect by
 * defect. There, `travel` is added to the content in memory for every test but the first, because
 * without it no player leaves home and every other defect hides behind that one.
 */

import { readFileSync } from "node:fs";

import {
  buildValidatedContentRegistry,
  createCountingIds,
  createEngine,
  fromPortable,
  simulationKind,
  type GameState,
  type KindRegistry,
} from "@the-running-dev/game-engine";
import { describe, expect, it } from "vitest";

/* Both builds' states are read as plain JSON, since their types differ. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const exported = () => JSON.parse(readFileSync(new URL("../../content/stable-life.json", import.meta.url), "utf8")) as Json;

class Game {
  readonly content: Json;
  private readonly engine;
  private state: GameState;

  constructor(seed = "a", { openMap = true } = {}) {
    const portable = exported();
    this.content = portable.campaign.content;
    if (openMap) {
      for (const location of this.content.locations) {
        if (!location.actionTypes.includes("travel")) location.actionTypes.push("travel");
      }
    }
    const kinds = { simulation: simulationKind } as unknown as KindRegistry;
    const registry = buildValidatedContentRegistry([fromPortable(portable).built], kinds);
    this.engine = createEngine({ kinds, registry: registry.value!, ids: createCountingIds() });
    this.state = this.engine.createGame({ campaignId: portable.campaign.id, seed }).value!;
  }

  get kind(): Json {
    return this.state.kindState;
  }

  get over(): boolean {
    return this.state.status !== "active";
  }

  plan(actionType: string, targetId?: string, extra: Record<string, string> = {}): boolean {
    const result = this.engine.submitAction(this.state, "plan.add", { actionType, ...(targetId ? { targetId } : {}), ...extra });
    if (result.ok) this.state = result.value!;
    return result.ok;
  }

  /** Every location is one step from home or from another that is. */
  go(to: string): void {
    const planned = [...(this.kind.plan.actions ?? this.kind.plan)].filter((a: Json) => a.type === "travel").at(-1);
    let from: string = planned?.targetId ?? this.kind.player.currentLocationId;
    const neighbours = (id: string): string[] => this.content.locations.find((l: Json) => l.id === id).connections;
    const queue = [[from]];
    for (let path = queue.shift(); path; path = queue.shift()) {
      if (path.at(-1) === to) {
        for (const hop of path.slice(1)) this.plan("travel", hop);
        return;
      }
      for (const next of neighbours(path.at(-1)!)) if (!path.includes(next)) queue.push([...path, next]);
    }
  }

  endWeek() {
    const result = this.engine.submitAction(this.state, "end_week");
    if (result.ok) this.state = result.value!;
    else throw new Error(JSON.stringify(result.errors));
    return result;
  }

  /** Answers what is pending, taking the last choice, which is the free one. */
  answer(pick: (pending: Json) => string = (p) => p.availableChoiceIds.at(-1)): void {
    for (const pending of this.kind.pendingEventResponses) this.plan("respond_to_event", pending.id, { choiceId: pick(pending) });
  }

  /** One step a week, because the published build resolves nothing until the week ends. */
  hire(jobId: string): void {
    const step = (actionType: string, targetId?: string) => {
      this.answer();
      this.go("employment-office");
      this.plan(actionType, targetId);
      this.endWeek();
    };
    step("search_for_work");
    step("apply_for_job", jobId);
    for (let week = 0; week < 8 && this.kind.player.career.currentEmployment?.jobId !== jobId; week++) {
      if (week % 2 === 1) step("apply_for_job", jobId);
      else this.idle();
    }
    expect(this.kind.player.career.currentEmployment?.jobId).toBe(jobId);
  }

  /** A week of answering what is pending and nothing else. */
  idle() {
    this.answer();
    return this.endWeek();
  }

  work() {
    this.answer();
    if (this.kind.player.needs.energy < 45) {
      this.go("home");
      this.plan("rest");
    }
    this.go("workplace");
    this.plan("work");
    return this.endWeek();
  }
}

describe("the published game's defects stay fixed", () => {
  it("D1: a player can leave home", () => {
    const game = new Game("a", { openMap: false });
    game.plan("travel", "employment-office");
    game.idle();
    expect(game.kind.player.currentLocationId).toBe("employment-office");
  });

  it("D2: a promotion is announced and records the tier the goal reads", () => {
    const game = new Game();
    game.hire("job-dishwasher");
    let messages: Json[] = [];
    for (let week = 0; week < 30 && game.kind.player.career.currentEmployment?.jobId === "job-dishwasher"; week++) {
      messages = game.work().messages as Json[];
    }
    expect(game.kind.player.career.currentEmployment?.jobId).toBe("job-line-cook");
    expect(game.kind.player.career.highestTierAchieved).toBe("skilled");
    expect(messages.length).toBeGreaterThan(0);
  });

  it("D3: a week nobody worked is not paid", () => {
    const game = new Game();
    game.hire("job-dishwasher");
    const { changes } = game.idle();
    expect(changes.filter((c) => c.reason === "wage_payment" && (c.value as number) > 0)).toEqual([]);
  });

  it("D4: food is used up", () => {
    const game = new Game();
    const food = () => game.kind.player.inventory
      .filter((i: Json) => i.definitionId.startsWith("item-groceries"))
      .reduce((sum: number, i: Json) => sum + i.quantity, 0);
    const before = food();
    game.idle();
    expect(food()).toBeLessThan(before);
  });

  it("D5: going hungry costs health", () => {
    const game = new Game();
    for (let week = 0; week < 20 && !game.over && game.kind.player.needs.satiety > 0; week++) game.idle();
    const health = game.kind.player.needs.health;
    game.idle();
    expect(health - game.kind.player.needs.health).toBeGreaterThanOrEqual(8);
  });

  it("D6: a job nobody turns up to ends", () => {
    const game = new Game();
    game.hire("job-dishwasher");
    for (let week = 0; week < 8 && !game.over; week++) game.idle();
    expect(game.kind.player.career.currentEmployment).toBeUndefined();
  });

  it("D7: a choice with a check is rolled", () => {
    const paths: string[] = [];
    for (let seed = 0; seed < 40 && !paths.some((p) => p.startsWith("checks.")); seed++) {
      const game = new Game(String(seed));
      for (let week = 0; week < 25 && !game.over; week++) {
        game.answer((pending) => {
          const event = game.content.events.find((e: Json) => e.id === pending.eventId);
          return (event.choices.find((c: Json) => c.check) ?? event.choices.at(-1)).id;
        });
        paths.push(...game.endWeek().changes.map((c) => c.path));
      }
    }
    expect(paths.some((p) => p.startsWith("checks."))).toBe(true);
  });

  it("D8: an event's money and relationship rewards are applied", () => {
    const reasons = new Set<string>();
    for (let seed = 0; seed < 20; seed++) {
      const game = new Game(String(seed));
      for (let week = 0; week < 20 && !game.over; week++) {
        game.answer((pending) => {
          const event = game.content.events.find((e: Json) => e.id === pending.eventId);
          return (event.choices.find((c: Json) => !c.moneyCostCents && !c.requirements?.length) ?? event.choices.at(-1)).id;
        });
        for (const c of game.endWeek().changes) if (/relationships|cashCents/.test(c.path)) reasons.add(c.reason);
      }
    }
    expect([...reasons].filter((r) => r.startsWith("reward_"))).not.toEqual([]);
  });

  it("D9: work is refused when planned by someone with no job", () => {
    const game = new Game();
    game.go("workplace");
    expect(game.plan("work")).toBe(false);
  });

  it("D10: missed rent goes to arrears and is not also taken from cash", () => {
    const game = new Game();
    let lowest = Infinity;
    for (let week = 0; week < 12 && !game.over; week++) {
      game.idle();
      lowest = Math.min(lowest, game.kind.player.finances.cashCents);
    }
    expect(game.kind.player.housing.overdueRentCents).toBeGreaterThan(0);
    expect(lowest).toBeGreaterThanOrEqual(0);
  });

  it("D11: the total overdue is written down", () => {
    const game = new Game();
    for (let week = 0; week < 12 && !game.over && game.kind.player.housing.overdueRentCents === 0; week++) game.idle();
    expect(game.kind.player.finances.overdueBalanceCents).toBe(game.kind.player.housing.overdueRentCents);
    expect(game.kind.player.finances.overdueBalanceCents).toBeGreaterThan(0);
  });

  it("D12: needs drift at the designed rates", () => {
    const { changes } = new Game().idle();
    const drift = (need: string) => changes
      .filter((c) => c.reason === "need_drift" && c.path === `player.needs.${need}`)
      .reduce((sum, c) => sum + (c.previous as number) - (c.value as number), 0);
    expect([drift("satiety"), drift("energy"), drift("happiness")]).toEqual([25, 10, 2]);
  });
});
