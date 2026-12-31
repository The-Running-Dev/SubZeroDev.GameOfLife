/**
 * How the 0.2.0 records here were made. From a checkout of this repository, after
 * `npm run setup && npm install`:
 *
 *   node releases/0.2.0/generate.mjs <seed>
 *
 * For each campaign in `content/manifest.json` it copies the export to `campaign.json`, plays it
 * through the engine's session calls, and writes `save.json` and `release.json`. Stable Life's
 * record sits in this folder and each other campaign's in a folder of its id. Each game is
 * twelve weeks in, with a plan half made. The kept files were made with the seed `release-0.2.0`.
 * Once 0.2.0 is published, never regenerate a kept file.
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildValidatedContentRegistry,
  createCountingIds,
  createEngine,
  createSessionLayer,
  fromPortable,
  simulationKind,
} from "@the-running-dev/game-engine";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const seed = process.argv[2];
if (!seed) throw new Error("usage: node releases/0.2.0/generate.mjs <seed>");
const engineCommit = execFileSync("git", ["-C", path.join(root, "engine"), "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const manifest = JSON.parse(readFileSync(path.join(root, "content", "manifest.json"), "utf8"));
const WEEKS = 12;

async function record({ file, id, version, digest }, first) {
  const exported = path.join(root, "content", file);
  const portable = JSON.parse(readFileSync(exported, "utf8"));
  const kinds = { simulation: simulationKind };
  const registry = buildValidatedContentRegistry([fromPortable(portable).built], kinds).value;
  const sessions = new Map();
  const saves = new Map();
  const layer = createSessionLayer({
    engine: createEngine({ kinds, registry, ids: createCountingIds() }),
    registry,
    persistence: {
      sessions: {
        get: async (key) => sessions.get(key),
        put: async (r) => void sessions.set(r.sessionId, { ...r }),
        delete: async (key) => void sessions.delete(key),
      },
      saves: {
        get: async (key) => saves.get(key),
        put: async (r) => void saves.set(r.saveId, { ...r }),
        listByProfile: async () => [],
        delete: async (key) => void saves.delete(key),
      },
    },
  });
  const connections = new Map(portable.campaign.content.locations.map((l) => [l.id, l.connections]));
  const { sessionId } = await layer.createSession({ campaignId: id, seed });
  const view = async () => (await layer.getView(sessionId)).kindView;
  /** True when the engine took the step. A refused one changes nothing and is not logged. */
  const offer = async (actionType, targetId, extra = {}) =>
    (await layer.submitAction(sessionId, "plan.add", { actionType, ...(targetId ? { targetId } : {}), ...extra })).ok;
  let at;
  const go = async (to) => {
    const queue = [[at]];
    const seen = new Set([at]);
    for (let route = queue.shift(); route; route = queue.shift()) {
      if (route.at(-1) === to) {
        for (const hop of route.slice(1)) {
          if (!(await offer("travel", hop))) return false;
          at = hop;
        }
        return true;
      }
      for (const next of connections.get(route.at(-1)) ?? []) {
        if (!seen.has(next)) queue.push([...route, next]), seen.add(next);
      }
    }
    return false;
  };
  const arrive = async () => (at = (await view()).currentLocationId);
  const answer = async () => {
    for (const pending of (await view()).pendingEventResponses) {
      await offer("respond_to_event", pending.id, { choiceId: pending.availableChoiceIds.at(-1) });
    }
  };
  const endWeek = async () => {
    const result = await layer.submitAction(sessionId, "end_week");
    if (!result.ok) throw new Error(`${id}: ${JSON.stringify(result.errors)}`);
  };

  for (let week = 1; week <= WEEKS; week++) {
    await arrive();
    await answer();
    const now = await view();
    if (now.needs.energy < 45 && (await go("home"))) await offer("rest");
    if (!now.career.currentEmployment && (await go("employment-office"))) {
      await offer("search_for_work");
      await offer("apply_for_job", "job-dishwasher");
    }
    if (now.career.currentEmployment && (await go("workplace"))) await offer("work");
    if (now.needs.satiety <= 50 && (await go("market"))) await offer("shop", "item-groceries-basic");
    if (week % 4 === 0 && now.finances.cashCents >= 20_000 && (await go("bank"))) {
      await offer("deposit_savings", undefined, { amountCents: 5_000 });
    }
    if (await go("home")) await offer("rest");
    await endWeek();
  }
  await arrive();
  await answer();
  await go("employment-office");

  const { saveId } = await layer.saveGame(sessionId);
  const folder = first ? here : path.join(here, id);
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "save.json"), saves.get(saveId).blob);
  writeFileSync(path.join(folder, "release.json"), `${JSON.stringify({ version, engineCommit, digest }, null, 2)}\n`);
  copyFileSync(exported, path.join(folder, "campaign.json"));
}

for (const [index, entry] of manifest.campaigns.entries()) await record(entry, index === 0);
