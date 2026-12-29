/**
 * A player that goes looking for every action and event choice the engine will let it take, so
 * the browser tests can click each one. It plays the scripted year and, each week, adds whatever
 * it has not tried yet.
 */
import { FOOD_SERVICE, Player, playWeek } from "../../src/campaigns/stable-life.player.js";

/** Where each action is taken. Anything absent can be taken wherever the player is. */
const PLACE: Record<string, string> = {
  borrow_money: "bank",
  repay_debt: "bank",
  pay_bills: "bank",
  shop: "market",
  sell_item: "market",
  work_overtime: "workplace",
  enroll_course: "community-college",
  withdraw_course: "community-college",
  maintain_item: "home",
  repair_item: "home",
  move_housing: "home",
};

export const keyOf = (actionId: string, params?: Record<string, unknown>): string[] => {
  if (actionId !== "plan.add") return [];
  const { actionType, targetId, choiceId } = params as { actionType: string; targetId?: string; choiceId?: string };
  if (actionType !== "respond_to_event") return [actionType];
  const event = String(targetId).replace(/^pending-event-/, "").replace(/(-\d+)+$/, "");
  return [actionType, `choice:${event}:${choiceId}`];
};

function tried(player: Player): Set<string> {
  return new Set(
    player.state.actionLog.flatMap((entry) => {
      const { actionId, params } = entry as { actionId: string; params?: Record<string, unknown> };
      return keyOf(actionId, params);
    }),
  );
}

const ownsBicycle = (player: Player) => player.kind.player.inventory.some((i) => i.definitionId === "item-used-bicycle");

function buyBicycle(player: Player): void {
  if (player.cash >= 60_000 && player.reach("market", 1)) player.offer("shop", "item-used-bicycle");
}

/** One week: answer events with an untried choice, try an untried action or two, then live. */
export function exploreWeek(player: Player, covered: Set<string>): void {
  const done = () => new Set([...covered, ...tried(player)]);
  for (const pending of player.kind.pendingEventResponses) {
    const event = pending.id.replace(/^pending-event-/, "").replace(/(-\d+)+$/, "");
    const fresh = pending.availableChoiceIds.find((c) => !done().has(`choice:${event}:${c}`));
    if (fresh) player.offer("respond_to_event", pending.id, { choiceId: fresh });
  }
  // Nothing else can be planned while an event waits.
  player.answer();
  const amount = (type: string) => (type === "borrow_money" ? { amountCents: 5000 } : type === "repay_debt" ? { amountCents: 1000 } : {});
  const targets = (type: string) =>
    player.view.planning.options.filter((o) => o.actionType === type && o.targetId !== undefined).map((o) => o.targetId!);
  const wanted = [
    "accept_opportunity", "decline_opportunity", "borrow_money", "repay_debt", "sell_item",
    "work_overtime", "maintain_item", "repair_item", "enroll_course", "withdraw_course", "move_housing", "pay_bills",
  ].filter((type) => !done().has(type));
  // Two events only happen to someone with a bicycle.
  const wantsBicycle = ["pigeon-territorial-dispute:concede", "car-breakdown:walk-for-a-week"].some((c) => !done().has(`choice:${c}`));
  if (wantsBicycle && !ownsBicycle(player)) buyBicycle(player);
  // And one only to someone with a microwave.
  const wantsMicrowave = ["get-it-fixed", "put-up-with-it"].some((c) => !done().has(`choice:microwave-objects:${c}`));
  const ownsMicrowave = player.kind.player.inventory.some((i) => i.definitionId === "item-microwave");
  if (wantsMicrowave && !ownsMicrowave && player.cash >= 20_000 && player.reach("market", 1)) player.offer("shop", "item-microwave");
  // A favor is only ever asked by a friend, so every year keeps in touch with one.
  if (!tried(player).has("socialize") && player.reach("recreation-area", 1)) player.offer("socialize", "npc-old-friend");
  let added = 0;
  for (const type of wanted) {
    if (added >= 1) break;
    if (type === "move_housing" && player.cash < 100_000) continue;
    const place = PLACE[type];
    if (place && !player.reach(place, 1)) continue;
    // A bicycle is the only thing that needs maintaining.
    if (type === "maintain_item" && !ownsBicycle(player)) {
      buyBicycle(player);
      continue;
    }
    const options = targets(type);
    const ok = options.length
      ? options.some((target) => player.offer(type, target, amount(type)))
      : player.offer(type, undefined, amount(type));
    if (ok) added++;
  }
  playWeek(player, FOOD_SERVICE);
}

/** Plays seeds and returns the years that did something no earlier year had done. */
export function explore(seeds: readonly string[]): { seed: string; player: Player }[] {
  const covered = new Set<string>();
  const games: { seed: string; player: Player }[] = [];
  for (const seed of seeds) {
    const player = new Player(seed);
    while (!player.over) exploreWeek(player, covered);
    const found = [...tried(player)].filter((key) => !covered.has(key));
    for (const key of found) covered.add(key);
    if (found.length) games.push({ seed, player });
  }
  return games;
}
