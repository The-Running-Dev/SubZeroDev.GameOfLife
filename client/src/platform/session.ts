/**
 * The client's only route to a game. It drives the engine's session layer and holds a
 * `sessionId`, never a `GameState`. The durable save is the engine's own `SaveEnvelope`,
 * produced by `saveGame` and restored by `loadGame` (which checks and migrates it).
 *
 * The engine's session records are deliberately not persisted: they hold bare state, which
 * neither migrates nor checks the kind version.
 */
import {
  SessionStoreError,
  createSessionLayer,
  type ActionParams,
  type ContentRegistry,
  type Engine,
  type GameState,
  type Scene,
  type SessionActionResult,
  type SessionLayer,
  type SessionPersistence,
  type StringTable,
} from "@the-running-dev/game-engine";
import { SlotConflictError, SlotDamagedError, type SaveStorage } from "./storage.js";

type SaveRecord = Parameters<SessionPersistence["saves"]["put"]>[0];
type SessionRecordValue = Parameters<SessionPersistence["sessions"]["put"]>[0];

/** A size check before parsing, about 50 times the largest measured year (client/README.md). */
export const MAX_ENVELOPE_CHARS = 2 * 1024 * 1024;

export type LoadProblem = "damaged" | "unreadable_version" | "other_game" | "too_large" | "missing";

const MESSAGES: Record<LoadProblem, string> = {
  damaged: "The save is damaged.",
  unreadable_version: "The save is from a version this build cannot read.",
  other_game: "The save is not for this game.",
  too_large: "The file is too large to be a save.",
  missing: "There is no save there.",
};

export class LoadError extends Error {
  constructor(readonly problem: LoadProblem) {
    super(`${MESSAGES[problem]} It has been left as it is.`);
    this.name = "LoadError";
  }
}

function problemFor(code: string): LoadProblem {
  if (code === "save_requires_migration" || code === "migration_failed") return "unreadable_version";
  if (code === "unknown_campaign" || code === "unknown_kind") return "other_game";
  return "damaged";
}

/** The parts of an envelope the client reads to name slots and notice a migration. */
interface EnvelopeHeader {
  campaignId: string;
  campaignVersion: string;
  kindVersion: string;
  state: { gameId: string; seed: string; actionLog: { actionId?: string; params?: ActionParams }[] };
  replayCompatible: boolean;
}

const header = (envelope: string): EnvelopeHeader => JSON.parse(envelope) as EnvelopeHeader;

export type SaveStatus = "saved" | "failed" | "conflict" | "damaged";

export interface Snapshot {
  scene: Scene;
  strings: StringTable;
}

export class SaveBlockedError extends Error {
  constructor(readonly status: Exclude<SaveStatus, "saved">) {
    super(status === "failed" ? "The game is not saved." : "This game can no longer be saved to its slot.");
    this.name = "SaveBlockedError";
  }
}

type Week = { changes: SessionActionResult["changes"]; messages: SessionActionResult["messages"] };

/** The replay behind `history()`, kept so each repaint only replays what is new. */
interface Replayed {
  seed: string;
  log: string[];
  state: GameState;
  weeks: Week[];
}

interface Open {
  sessionId: string;
  slotId: string;
  generation: number;
  /** The latest envelope the engine produced, written or not. */
  envelope: string;
  status: SaveStatus;
}

export class GameSessions {
  private readonly saves = new Map<string, SaveRecord>();
  private readonly layer: SessionLayer;
  private open: Open | undefined;
  private replayed: Replayed | undefined;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly options: { engine: Engine; registry: ContentRegistry; storage: SaveStorage; campaignId: string },
  ) {
    const sessions = new Map<string, SessionRecordValue>();
    this.layer = createSessionLayer({
      engine: options.engine,
      registry: options.registry,
      persistence: {
        sessions: {
          get: async (id) => sessions.get(id),
          put: async (record) => void sessions.set(record.sessionId, { ...record }),
          delete: async (id) => void sessions.delete(id),
        },
        saves: {
          get: async (id) => this.saves.get(id),
          put: async (record) => void this.saves.set(record.saveId, { ...record }),
          listByProfile: async () => [],
          delete: async (id) => void this.saves.delete(id),
        },
      },
    });
  }

  /** One command or write at a time. */
  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private current(): Open {
    if (!this.open) throw new Error("no game is open");
    return this.open;
  }

  get isOpen(): boolean {
    return this.open !== undefined;
  }

  get status(): SaveStatus {
    return this.open?.status ?? "saved";
  }

  get slotId(): string | undefined {
    return this.open?.slotId;
  }

  async snapshot(): Promise<Snapshot> {
    const { sessionId } = this.current();
    return { scene: await this.layer.getScene(sessionId), strings: await this.layer.getStrings(sessionId) };
  }

  /** The envelope as it stands, including one that could not be written. */
  exportEnvelope(): string {
    return this.current().envelope;
  }

  private async envelopeOf(sessionId: string): Promise<string> {
    const { saveId } = await this.layer.saveGame(sessionId);
    const { blob } = this.saves.get(saveId)!;
    this.saves.delete(saveId);
    return blob;
  }

  /** Puts an envelope through `loadGame` into a fresh session. */
  private async restore(envelope: string): Promise<string> {
    if (envelope.length > MAX_ENVELOPE_CHARS) throw new LoadError("too_large");
    const saveId = "restore";
    this.saves.set(saveId, {
      saveId,
      campaignId: this.options.campaignId,
      blob: envelope,
      savedAt: new Date().toISOString(),
      savedAtSeq: 0,
      audience: "player",
    });
    try {
      return (await this.layer.loadGame(saveId)).sessionId;
    } catch (error) {
      if (error instanceof SessionStoreError) throw new LoadError(problemFor(error.code));
      throw error;
    } finally {
      this.saves.delete(saveId);
    }
  }

  /** Loads without opening, to label a slot or check a file. */
  async inspect<T>(envelope: string, read: (scene: Scene) => T): Promise<T> {
    const sessionId = await this.restore(envelope);
    try {
      return read(await this.layer.getScene(sessionId));
    } finally {
      await this.layer.deleteSession(sessionId);
    }
  }

  private async replaceOpen(open: Open): Promise<void> {
    if (this.open) await this.layer.deleteSession(this.open.sessionId);
    this.open = open;
  }

  private async flush(open: Open): Promise<void> {
    try {
      open.generation = await this.options.storage.write(open.slotId, open.envelope, open.generation);
      open.status = "saved";
    } catch (error) {
      open.status = error instanceof SlotConflictError ? "conflict" : error instanceof SlotDamagedError ? "damaged" : "failed";
      throw new SaveBlockedError(open.status);
    }
  }

  /** A slot nothing is stored in, so it can be written without replacing anything. */
  private async freeSlot(prefix: string): Promise<string> {
    const taken = new Set((await this.options.storage.list()).map((slot) => slot.slotId));
    let slotId = prefix;
    for (let n = 2; taken.has(slotId); n++) slotId = `${prefix}-${n}`;
    return slotId;
  }

  newGame(seed?: string): Promise<void> {
    return this.exclusive(async () => {
      const { sessionId } = await this.layer.createSession({
        campaignId: this.options.campaignId,
        ...(seed ? { seed } : {}),
      });
      const envelope = await this.envelopeOf(sessionId);
      const slotId = await this.freeSlot(`auto-${header(envelope).state.gameId}`.slice(0, 60));
      const open: Open = { sessionId, slotId, generation: 0, envelope, status: "failed" };
      await this.replaceOpen(open);
      await this.flush(open);
    });
  }

  /**
   * Opens a stored slot. An autosave loaded unchanged keeps its slot. Anything else (a manual
   * save, a previous copy, a migrated or recovered game) continues in a new slot and the original
   * stays. `recovered` is the cause when the slot was damaged and its backup was loaded.
   */
  load(slotId: string, copy: "current" | "previous" = "current"): Promise<{ recovered?: string }> {
    return this.exclusive(async () => {
      const result = await this.options.storage.read(slotId);
      if (result.status === "absent") throw new LoadError("missing");
      if (result.status === "damaged") throw new LoadError("damaged");
      const { record } = result;
      const stored = copy === "current" ? record.current : record.previous;
      if (stored === undefined) throw new LoadError("missing");
      const sessionId = await this.restore(stored);
      const envelope = await this.envelopeOf(sessionId);
      if (result.status === "ok" && copy === "current" && slotId.startsWith("auto-") && !migrated(stored, envelope)) {
        await this.replaceOpen({ sessionId, slotId, generation: record.generation, envelope: stored, status: "saved" });
      } else {
        await this.continueInNewSlot(sessionId, envelope);
      }
      return result.status === "recovered" ? { recovered: result.cause } : {};
    });
  }

  importEnvelope(envelope: string): Promise<void> {
    return this.exclusive(async () => {
      const sessionId = await this.restore(envelope);
      await this.continueInNewSlot(sessionId, await this.envelopeOf(sessionId));
    });
  }

  private async continueInNewSlot(sessionId: string, envelope: string): Promise<void> {
    const slotId = await this.freeSlot(`auto-${header(envelope).state.gameId}`.slice(0, 60));
    const open: Open = { sessionId, slotId, generation: 0, envelope, status: "failed" };
    await this.replaceOpen(open);
    await this.flush(open);
  }

  /** A manual save: its own slot, never overwriting another. */
  saveCopy(): Promise<string> {
    return this.exclusive(async () => {
      const open = this.current();
      const slotId = await this.freeSlot(`manual-${header(open.envelope).state.gameId}`.slice(0, 60));
      await this.options.storage.write(slotId, open.envelope, 0);
      return slotId;
    });
  }

  /** Writes the unsaved envelope again after a failed write. */
  retry(): Promise<void> {
    return this.exclusive(() => this.flush(this.current()));
  }

  /** After a conflict: keep this window's game in a new slot, leaving the other one alone. */
  keepAsNewSlot(): Promise<void> {
    return this.exclusive(async () => {
      const open = this.current();
      open.slotId = await this.freeSlot(`auto-${header(open.envelope).state.gameId}`.slice(0, 60));
      open.generation = 0;
      await this.flush(open);
    });
  }

  /** Submits one engine action and writes the result. No action is taken while unsaved. */
  submit(actionId: string, params?: ActionParams): Promise<SessionActionResult> {
    return this.exclusive(async () => {
      const open = this.current();
      if (open.status !== "saved") throw new SaveBlockedError(open.status);
      const result = await this.layer.submitAction(open.sessionId, actionId, params);
      if (!result.ok) return result;
      open.envelope = await this.envelopeOf(open.sessionId);
      // A failed write is reported through `status`; the result still describes what happened.
      await this.flush(open).catch(() => undefined);
      return result;
    });
  }

  /**
   * The weekly reports of the open game, rebuilt by replaying its own seed and log, so history
   * needs no second store. `undefined` when it is unavailable: the game was migrated, or the
   * replay does not arrive at the loaded state (rules changed under an unchanged version).
   */
  history(): Week[] | undefined {
    const { envelope } = this.current();
    const { state, replayCompatible, campaignId } = header(envelope);
    if (!replayCompatible) return undefined;
    const { engine } = this.options;
    const log = state.actionLog.map((entry) => JSON.stringify(entry));
    let cache = this.replayed;
    if (!cache || cache.seed !== state.seed || cache.log.some((entry, i) => entry !== log[i])) {
      const start = engine.createGame({ campaignId, seed: state.seed }).value;
      if (!start) return undefined;
      cache = { seed: state.seed, log: [], state: start, weeks: [] };
    }
    for (const [i, entry] of state.actionLog.entries()) {
      if (i < cache.log.length) continue;
      if (entry.actionId === undefined) return undefined;
      const result = engine.previewAction(cache.state, entry.actionId, entry.params);
      if (!result.ok || !result.value) return undefined;
      if (entry.actionId === "end_week") {
        cache.weeks.push({
          changes: result.changes.filter((change) => change.visible),
          messages: result.messages.filter((message) => message.visible),
        });
      }
      cache.state = result.value;
      cache.log.push(log[i]!);
    }
    this.replayed = cache;
    return comparable(cache.state) === comparable(state) ? [...cache.weeks] : undefined;
  }
}

/** A state with its keys in one order and without its random id. */
function comparable(state: object): string {
  return JSON.stringify({ ...state, gameId: "" }, (_key, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );
}

function migrated(before: string, after: string): boolean {
  const a = header(before);
  const b = header(after);
  return a.campaignVersion !== b.campaignVersion || a.kindVersion !== b.kindVersion;
}
