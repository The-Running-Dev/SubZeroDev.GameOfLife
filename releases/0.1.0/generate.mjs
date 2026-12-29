/**
 * How `save.json` and `campaign.json` here were made. Run it from a checkout of the published
 * 0.1.0 build (GameOfLife 63efd08, engine b7f9925), after `npm run setup && npm install`:
 *
 *   cp generate.mjs <that checkout>/ && node generate.mjs <output directory> <seed>
 *
 * The game is one week in, with a plan half made. `rest` and `travel` were accepted as planned;
 * `eat` was free and allowed anywhere on that build. Never regenerate a kept file.
 */

import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

import {
  buildValidatedContentRegistry,
  createCountingIds,
  createEngine,
  createSessionLayer,
  fromPortable,
  simulationKind,
} from "@the-running-dev/game-engine";

const [out, seed] = process.argv.slice(2);
const portable = JSON.parse(readFileSync("content/stable-life.json", "utf8"));
const kinds = { simulation: simulationKind };
const registry = buildValidatedContentRegistry([fromPortable(portable).built], kinds).value;
const sessions = new Map();
const saves = new Map();
const layer = createSessionLayer({
  engine: createEngine({ kinds, registry, ids: createCountingIds() }),
  registry,
  persistence: {
    sessions: {
      get: async (id) => sessions.get(id),
      put: async (record) => void sessions.set(record.sessionId, { ...record }),
      delete: async (id) => void sessions.delete(id),
    },
    saves: {
      get: async (id) => saves.get(id),
      put: async (record) => void saves.set(record.saveId, { ...record }),
      listByProfile: async () => [],
      delete: async (id) => void saves.delete(id),
    },
  },
});

const { sessionId } = await layer.createSession({ campaignId: portable.campaign.id, seed });
const submit = async (actionId, params) => {
  const result = await layer.submitAction(sessionId, actionId, params);
  if (!result.ok) throw new Error(`${actionId}: ${JSON.stringify(result.errors)}`);
};
await submit("plan.add", { actionType: "rest" });
await submit("end_week");
await submit("plan.add", { actionType: "rest" });
await submit("plan.add", { actionType: "eat" });
await submit("plan.add", { actionType: "travel", targetId: "employment-office" });
const { saveId } = await layer.saveGame(sessionId);
writeFileSync(`${out}/save.json`, saves.get(saveId).blob);
copyFileSync("content/stable-life.json", `${out}/campaign.json`);
