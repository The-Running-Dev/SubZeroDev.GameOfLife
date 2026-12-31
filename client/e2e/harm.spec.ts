/**
 * Harmful events that act as they arrive, from the saves in test/fixtures/before-harm.json: each card
 * says the harm has landed, each answer says what it brings, and the report names the event.
 */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const recorded = JSON.parse(readFileSync(new URL("../test/fixtures/before-harm.json", import.meta.url), "utf8")) as
  Record<string, { envelope: string }>;

const SAYS: Record<string, string> = {
  "event-winter-flu": "Winter Flu: it costs you 10 health and 4 energy.",
  "event-dental-emergency": "The Tooth Resigns: the toothache costs you 6 health.",
  "event-boiler-gives-up": "The Boiler Gives Up: the cold costs you 4 health.",
  "event-friend-needs-a-favor": "A Friend Needs a Favor: the thought of saying no costs you 4 happiness.",
  "event-appliance-breaks": "The Fridge Passes On: losing it costs you 3 happiness.",
};

/** event, a sentence on its card, then each answer and what it says it brings */
const CARDS: [string, string, [string, string][]][] = [
  ["event-winter-flu", "It has already helped itself to your health.",
    [["Stay in bed", "At the end of the week: Health +7."], ["Power through", "At the end of the week: Energy −8."]]],
  ["event-dental-emergency", "It already hurts.",
    [["Pay the dentist", "At the end of the week: Health +14."], ["Endure it", "At the end of the week: Stress (lower is better) +9."]]],
  ["event-boiler-gives-up", "The cold is already in.",
    [["Call a plumber", "At the end of the week: Stress (lower is better) −2, Health +4."], ["Wear a coat indoors", "At the end of the week: Stress (lower is better) +8."]]],
  ["event-friend-needs-a-favor", "You already feel bad at the thought of saying no.",
    [["Give up the Saturday (Priya thinks more of you: +6)", "At the end of the week: Happiness +11, Energy −8."], ["Make an excuse (Priya thinks less of you: −4)", "Nothing is given back."]]],
  ["event-appliance-breaks", "The loss is already felt.",
    [["Replace it", "At the end of the week: Stress (lower is better) −2, Happiness +3."], ["Live without it", "At the end of the week: Stress (lower is better) +4."]]],
];

for (const [eventId, harm, answers] of CARDS) {
  test(`harm case: ${eventId}`, async ({ page }, info) => {
    await page.goto("/");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Import a save" }).click();
    await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(recorded[eventId]!.envelope) });

    const event = page.getByRole("region", { name: "Event" }).filter({ hasText: harm });
    await expect(event).toBeVisible();
    for (const [choice, brings] of answers) {
      await expect(event.getByRole("listitem").filter({ hasText: choice })).toContainText(brings);
    }
    await info.attach("card", { body: await event.screenshot(), contentType: "image/png" });

    await event.getByRole("listitem").filter({ hasText: answers[1]![0] }).getByRole("button").click();
    // The harm owed to a save from before is reported with the first thing done in it.
    const report = page.getByRole("dialog");
    await expect(report).toContainText(SAYS[eventId]!);
    await expect(report).toContainText(eventId === "event-friend-needs-a-favor" || eventId === "event-appliance-breaks" ? "Happiness" : "Health");
    await report.getByRole("button", { name: "Carry on" }).click();
    await page.getByRole("button", { name: "End week" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
    // This save's next week brings the boiler, an arrival after the save is taken up.
    if (eventId === "event-appliance-breaks") await expect(page.getByRole("dialog")).toContainText(SAYS["event-boiler-gives-up"]!);
    await page.getByRole("button", { name: "Carry on" }).click();
    await expect(page.getByRole("region", { name: "This week" })).toBeVisible();
  });
}
