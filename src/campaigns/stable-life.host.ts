/** A host that loads a kept save the way a real one does, through the session layer. */

import {
  buildValidatedContentRegistry,
  createCountingIds,
  createEngine,
  createSessionLayer,
  fromPortable,
  simulationKind,
  type KindRegistry,
  type SessionPersistence,
  type SimulationView,
} from "@the-running-dev/game-engine";

import { published } from "./stable-life.player.js";

type SaveRecord = Parameters<SessionPersistence["saves"]["put"]>[0];
type SessionRecord = Parameters<SessionPersistence["sessions"]["put"]>[0];

export function host(campaign = published()) {
  const kinds = { simulation: simulationKind } as unknown as KindRegistry;
  const built = buildValidatedContentRegistry([fromPortable(campaign).built], kinds);
  if (!built.ok || !built.value) throw new Error(JSON.stringify(built.errors));
  const registry = built.value;
  const sessions = new Map<string, SessionRecord>();
  const saves = new Map<string, SaveRecord>();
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
  const load = async (blob: string) => {
    saves.set("kept", {
      saveId: "kept",
      campaignId: campaign.campaign.id,
      blob,
      savedAt: "2026-12-28T00:00:00.000Z",
      savedAtSeq: 0,
      audience: "player",
    });
    return (await layer.loadGame("kept")).sessionId;
  };
  const view = async (id: string) => (await layer.getView(id)).kindView as SimulationView;
  const save = async (id: string) => saves.get((await layer.saveGame(id)).saveId)!.blob;
  /** An event carried over from last week is answered before anything else can be planned. */
  const answer = async (id: string) => {
    for (const pending of (await view(id)).pendingEventResponses) {
      await layer.submitAction(id, "plan.add", {
        actionType: "respond_to_event", targetId: pending.id, choiceId: pending.availableChoiceIds.at(-1)!,
      });
    }
  };
  const endWeek = async (id: string) => {
    await answer(id);
    return layer.submitAction(id, "end_week");
  };
  return { layer, load, view, save, answer, endWeek };
}
