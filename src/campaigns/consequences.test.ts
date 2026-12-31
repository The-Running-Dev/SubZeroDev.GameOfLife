/**
 * Every choice shows all its consequences before it is made. The clients show time, money, needs and
 * answer previews themselves; what they do not show has to be in the words beside the choice: an
 * item's description, a course's, home's or offer's name, a choice's label.
 */
import { readFileSync } from "node:fs";

import { fromPortable } from "@the-running-dev/game-engine";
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
          ...item.effects.map((e: Any) =>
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
        const description = text(item.descriptionKey);
        return said.filter((part) => !description.includes(part)).map((part) => `${item.id}: ${part}`);
      });
      expect(missing).toEqual([]);
    });

    it("names what a course teaches and what a home gives back", () => {
      const missing = [
        ...content.courses.flatMap((course: Any) =>
          course.rewards.map((r: Any) => [course.nameKey, `${cap(r.target)} ${signed(r.value)}`]),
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
              if (reward.type === "relationship" || reward.type === "reputation") {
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
