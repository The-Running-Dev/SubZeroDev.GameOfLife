/**
 * No harm without a message that names its cause, and no hidden consequence in a choice, in every
 * published campaign. The screens show what a choice does to needs and money from the engine's own
 * figures; anything else it does, its words have to say.
 */
import { describe, expect, it } from "vitest";

import { entries } from "../../scripts/export-content.js";

/* Content is read as data here. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const signed = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);
/** Shown by the screens themselves. */
const shown = (target: string) => target.startsWith("player.needs.") || target === "player.finances.cashCents";

/** What an outcome does that no screen works out: who or what, and by how much. */
const unseen = (outcome: Json): { target: string; value: number }[] => [
  ...(outcome.effects ?? []).filter((e: Json) => !shown(e.target))
    .map((e: Json) => ({ target: e.target, value: e.operation === "subtract" ? -e.value : e.value })),
  // Reputation is left out: no client shows it and no rule reads it, so words that named it would
  // promise what the player never sees (consequences.test.ts holds the words to that).
  ...(outcome.rewards ?? []).filter((r: Json) => r.type !== "money" && r.type !== "reputation").map((r: Json) => ({ target: r.target, value: r.value })),
];

describe.each(entries.map((entry) => [entry.file, entry] as const))("%s", (_file, entry) => {
  const built = entry.build().value!;
  const content = built.campaign.content as unknown as Json;
  const text = (key: string) => built.strings.get(key) ?? "";
  /** How words name a target: a person by name, anything else by its id's last part. */
  const named = (target: string) => {
    const npc = content.npcs.find((n: Json) => n.id === target);
    return npc ? text(npc.nameKey ?? npc.name?.key) : target.split(".").at(-1)!;
  };

  it("names the cause of every harm that arrives by itself", () => {
    const silent = content.events.filter((event: Json) => {
      const auto = event.automaticOutcome;
      if (!auto) return false;
      const harms = [...(auto.effects ?? []), ...(auto.rewards ?? [])].length > 0;
      return harms && !(auto.messages ?? []).some((m: Json) => m.visible && text(m.key));
    });
    expect(silent.map((event: Json) => event.id)).toEqual([]);
  });

  it("states in each choice what it does beyond needs and money", () => {
    const hidden: string[] = [];
    let stated = 0;
    for (const event of content.events) {
      for (const choice of event.choices ?? []) {
        const label = text(choice.labelKey);
        expect(label, `${event.id} ${choice.id}`).not.toBe("");
        for (const { outcome, onDegree } of choice.outcomes ?? []) {
          for (const { target, value } of unseen(outcome)) {
            const uncertain = onDegree && choice.outcomes.some((o: Json) => unseen(o.outcome).length === 0);
            const says = label.includes(named(target)) && label.includes(signed(value)) && (!uncertain || / if /.test(label));
            if (says) stated++;
            else hidden.push(`${event.id} ${choice.id}: ${target} ${signed(value)} in "${label}"`);
          }
        }
      }
    }
    expect(hidden).toEqual([]);
    // The test found the effects it is there for.
    expect(stated).toBeGreaterThanOrEqual(6);
  });

  it("states in each opportunity what accepting it does beyond money", () => {
    const hidden = content.opportunities.flatMap((o: Json) =>
      unseen({ rewards: o.acceptRewards })
        // The screens name an offer and nothing else of it, so the name has to say.
        .filter(({ target, value }) => !text(o.nameKey ?? o.name?.key).includes(named(target)) || !text(o.nameKey ?? o.name?.key).includes(signed(value)))
        .map(({ target }) => `${o.id}: ${target}`));
    expect(hidden).toEqual([]);
  });
});
