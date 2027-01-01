/**
 * The client's only route to a game. It drives the engine's session layer and holds a
 * `sessionId`, never a `GameState`. The durable save is the engine's own `SaveEnvelope`,
 * produced by `saveGame` and restored by `loadGame` (which checks and migrates it).
 *
 * The engine's session records are deliberately not persisted: they hold bare state, which
 * neither migrates nor checks the kind version.
 */
import type { SimulationView, StateChange } from "@the-running-dev/game-engine";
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
import { MAX_ENVELOPE_CHARS, SaveTooLargeError, SlotConflictError, SlotDamagedError, type Revision, type SaveStorage } from "./storage.js";

export { MAX_ENVELOPE_CHARS, SaveTooLargeError };

type SaveRecord = Parameters<SessionPersistence["saves"]["put"]>[0];
type SessionRecordValue = Parameters<SessionPersistence["sessions"]["put"]>[0];

/** The longest seed a new game takes. A save that already has a longer one still loads. */
export const MAX_SEED_CHARS = 200;

export class SeedTooLongError extends Error {
  constructor(length: number) {
    super(`A seed can be at most ${MAX_SEED_CHARS} characters. This one has ${length}.`);
    this.name = "SeedTooLongError";
  }
}

export type LoadProblem = "damaged" | "unreadable_version" | "other_game" | "too_large" | "missing" | "inaccessible";

const MESSAGES: Record<LoadProblem, string> = {
  damaged: "The save is damaged.",
  unreadable_version: "The save is from a version this build cannot read.",
  other_game: "The save is not for this game.",
  too_large: "The file is too large to be a save.",
  missing: "There is no save there.",
  inaccessible: "The save cannot be read right now.",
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

/** The campaign a save says it is from; `loadGame` then decides whether that is true. */
function campaignOf(envelope: string): string | undefined {
  try {
    const { campaignId } = JSON.parse(envelope) as { campaignId?: unknown };
    return typeof campaignId === "string" ? campaignId : undefined;
  } catch {
    return undefined;
  }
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
  /** What the engine says each offer would leave, by `previewKey`: asked without planning it. */
  previews: Record<string, Preview>;
}

/** The plan as it would stand with one more entry, as the engine works it out. */
export interface Preview {
  /** The entry's own changes: what the action itself does to the state as planned so far. */
  changes: StateChange[];
  /** What this week's end would charge for the home, waivers included. */
  housingChargeCents?: number | undefined;
}

/** The offers whose consequences are only known by asking for them. */
const PREVIEWED = new Set(["socialize", "move_housing"]);
export const previewKey = (option: { actionType: string; targetId?: string }): string => `${option.actionType}:${option.targetId ?? ""}`;

export class SaveBlockedError extends Error {
  constructor(readonly status: Exclude<SaveStatus, "saved">) {
    super(status === "failed" ? "The game is not saved." : "This game can no longer be saved to its slot.");
    this.name = "SaveBlockedError";
  }
}

/** A step that would drop progress that is not saved anywhere, without being told to. */
export class UnsavedError extends Error {
  constructor() {
    super("The game is not saved.");
    this.name = "UnsavedError";
  }
}

export interface Leave {
  /** The player has chosen to lose the unsaved progress. */
  discard?: boolean;
}

type Week = { changes: SessionActionResult["changes"]; messages: SessionActionResult["messages"] };

/** The replay behind `history()`, kept so each repaint only replays what is new. */
interface Replayed {
  /** The campaign and the rules it was replayed under: two games can share a seed and a log. */
  game: string;
  seed: string;
  log: string[];
  state: GameState;
  weeks: Week[];
}

interface Open {
  sessionId: string;
  slotId: string;
  /** What this window last read or wrote in the slot; `null` before its first write. */
  revision: Revision | null;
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
    private readonly options: {
      engine: Engine;
      registry: ContentRegistry;
      storage: SaveStorage;
      campaignId: string;
      onUnsaved?: (value: boolean) => void;
    },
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

  /** Whether closing now would lose progress. */
  get unsaved(): boolean {
    return this.reported;
  }

  private reported = false;

  private report(unsaved: boolean): void {
    if (unsaved === this.reported) return;
    this.reported = unsaved;
    this.options.onUnsaved?.(unsaved);
  }

  private guard({ discard }: Leave): void {
    if (this.status !== "saved" && !discard) throw new UnsavedError();
  }

  /** Leaves the open game. Refuses while it is unsaved. */
  close(leave: Leave = {}): Promise<void> {
    return this.exclusive(async () => {
      this.guard(leave);
      if (this.open) await this.layer.deleteSession(this.open.sessionId);
      this.open = undefined;
      this.replayed = undefined;
      this.report(false);
    });
  }

  get slotId(): string | undefined {
    return this.open?.slotId;
  }

  async snapshot(): Promise<Snapshot> {
    const { sessionId } = this.current();
    const scene = await this.layer.getScene(sessionId);
    return { scene, strings: await this.layer.getStrings(sessionId), previews: await this.previews(sessionId, scene) };
  }

  private async previews(sessionId: string, scene: Scene): Promise<Record<string, Preview>> {
    const found: Record<string, Preview> = {};
    for (const option of (scene.view.kindView as SimulationView).planning?.options ?? []) {
      if (!option.available || !PREVIEWED.has(option.actionType)) continue;
      const result = await this.layer.previewAction(sessionId, "plan.add", { actionType: option.actionType, targetId: option.targetId! });
      const after = result.ok ? (result.scene?.view.kindView as SimulationView | undefined) : undefined;
      const entry = after?.planning.entries.at(-1);
      if (!after || !entry) continue;
      found[previewKey(option)] = { changes: entry.changes, housingChargeCents: after.planning.forecast?.housingChargeCents };
    }
    return found;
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
      campaignId: campaignOf(envelope) ?? this.options.campaignId,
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
    this.replayed = undefined;
    this.report(open.status !== "saved");
  }

  private async flush(open: Open): Promise<void> {
    this.report(true);
    try {
      open.revision = await this.options.storage.write(open.slotId, open.envelope, open.revision);
      open.status = "saved";
    } catch (error) {
      open.status = error instanceof SlotConflictError ? "conflict" : error instanceof SlotDamagedError ? "damaged" : "failed";
    }
    // What is at risk is the game on screen, which may not be the one just written.
    this.report(this.status !== "saved");
    if (open.status !== "saved") throw new SaveBlockedError(open.status);
  }

  /** A slot nothing is stored in, so it can be written without replacing anything. */
  private async freeSlot(prefix: string): Promise<string> {
    const taken = new Set((await this.options.storage.list()).map((slot) => slot.slotId));
    let slotId = prefix;
    for (let n = 2; taken.has(slotId); n++) slotId = `${prefix}-${n}`;
    return slotId;
  }

  /** The campaign of the open game. */
  get campaignId(): string | undefined {
    return this.open && header(this.open.envelope).campaignId;
  }

  newGame(seed?: string, leave: Leave = {}, campaignId = this.options.campaignId): Promise<void> {
    return this.exclusive(async () => {
      this.guard(leave);
      if (seed && seed.length > MAX_SEED_CHARS) throw new SeedTooLongError(seed.length);
      const { sessionId } = await this.layer.createSession({
        campaignId,
        ...(seed ? { seed } : {}),
      });
      await this.continueInNewSlot(sessionId, await this.envelopeOf(sessionId));
    });
  }

  /**
   * Opens a stored slot. An autosave loaded unchanged keeps its slot. Anything else (a manual
   * save, a previous copy, a migrated or recovered game) continues in a new slot and the original
   * stays. `recovered` is the cause when the slot was damaged and its backup was loaded.
   */
  load(slotId: string, copy: "current" | "previous" = "current", leave: Leave = {}): Promise<{ recovered?: string }> {
    return this.exclusive(async () => {
      this.guard(leave);
      const result = await this.options.storage.read(slotId);
      if (result.status === "absent") throw new LoadError("missing");
      if (result.status === "damaged") throw new LoadError("damaged");
      if (result.status === "inaccessible") throw new LoadError("inaccessible");
      const { record, revision } = result;
      const stored = copy === "current" ? record.current : record.previous;
      if (stored === undefined) throw new LoadError("missing");
      const sessionId = await this.restore(stored);
      const envelope = await this.envelopeOf(sessionId);
      if (result.status === "ok" && copy === "current" && slotId.startsWith("auto-") && !migrated(stored, envelope)) {
        await this.replaceOpen({ sessionId, slotId, revision, envelope: stored, status: "saved" });
      } else {
        await this.continueInNewSlot(sessionId, envelope);
      }
      return result.status === "recovered" ? { recovered: result.cause } : {};
    });
  }

  importEnvelope(envelope: string, leave: Leave = {}): Promise<void> {
    return this.exclusive(async () => {
      this.guard(leave);
      const sessionId = await this.restore(envelope);
      await this.continueInNewSlot(sessionId, await this.envelopeOf(sessionId));
    });
  }

  private async continueInNewSlot(sessionId: string, envelope: string): Promise<void> {
    // A save written back by this build can be longer than the one that was read.
    if (envelope.length > MAX_ENVELOPE_CHARS) {
      await this.layer.deleteSession(sessionId);
      throw new LoadError("too_large");
    }
    const slotId = await this.freeSlot(`auto-${header(envelope).state.gameId}`.slice(0, 60));
    const open: Open = { sessionId, slotId, revision: null, envelope, status: "failed" };
    // An unsaved game is only given up once its replacement is safely written.
    const keep = this.status !== "saved";
    if (!keep) await this.replaceOpen(open);
    try {
      await this.flush(open);
    } catch (error) {
      if (keep) await this.layer.deleteSession(sessionId);
      throw error;
    }
    if (keep) await this.replaceOpen(open);
  }

  /** A manual save: its own slot, never overwriting another. */
  saveCopy(): Promise<string> {
    return this.exclusive(async () => {
      const open = this.current();
      const slotId = await this.freeSlot(`manual-${header(open.envelope).state.gameId}`.slice(0, 60));
      await this.options.storage.write(slotId, open.envelope, null);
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
      open.revision = null;
      await this.flush(open);
    });
  }

  /** Whether the open game is within a tenth of the largest save. */
  get nearLimit(): boolean {
    return (this.open?.envelope.length ?? 0) >= MAX_ENVELOPE_CHARS * 0.9;
  }

  /** Submits one engine action and writes the result. No action is taken while unsaved. */
  submit(actionId: string, params?: ActionParams): Promise<SessionActionResult> {
    return this.exclusive(async () => {
      const open = this.current();
      if (open.status !== "saved") throw new SaveBlockedError(open.status);
      const result = await this.layer.submitAction(open.sessionId, actionId, params);
      if (!result.ok) return result;
      const envelope = await this.envelopeOf(open.sessionId);
      if (envelope.length > MAX_ENVELOPE_CHARS) {
        // The action log only grows. Go back to the last save rather than play on unsaved.
        const sessionId = await this.restore(open.envelope);
        await this.layer.deleteSession(open.sessionId);
        open.sessionId = sessionId;
        throw new SaveTooLargeError();
      }
      open.envelope = envelope;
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
    const { state, replayCompatible, campaignId, campaignVersion, kindVersion } = header(envelope);
    if (!replayCompatible) return undefined;
    const { engine } = this.options;
    const log = state.actionLog.map((entry) => JSON.stringify(entry));
    const game = JSON.stringify([campaignId, campaignVersion, kindVersion]);
    let cache = this.replayed;
    if (!cache || cache.game !== game || cache.seed !== state.seed || cache.log.some((entry, i) => entry !== log[i])) {
      const start = engine.createGame({ campaignId, seed: state.seed }).value;
      if (!start) return undefined;
      cache = { game, seed: state.seed, log: [], state: start, weeks: [] };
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
