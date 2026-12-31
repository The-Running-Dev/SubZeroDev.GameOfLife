# Initial release — the reconciled design

What the initial release of Goose in the Bus Lane contains, what has to change to get there, and the order the
work goes in. It reconciles the specs in `docs/docs/games/` with what the engine does today. Where this file
and `03-game-design.md` differ, this file describes the initial release only; `03` stays the full design.

It is delivered in two stages. The **first slice** is a solo playable game on web and Windows. The **initial
release** is that plus the AI rival and the rest of §5's release list. The first slice is not the release, and
it is not Classic mode.

## Inputs

| Input | Revision |
|---|---|
| GameOfLife `main` | `63efd08a1fed414a42ca4a40729fed105cfdfcba` |
| Engine pin today | `b7f9925f260959ec02fa874555a45482eb63ab49` (`v0.14.0`), outdated and not to be fixed |
| GameEngine `main` when the design was written | `d8712e724ba07dfdf928a9c859084d297906c77f` (0.21.0) |
| GameEngine `main` with E1–E12 and E14–E22 (PR 837, merged), the implementation baseline | `e04e9c883f604feaea0bddaf35fb5f4eee40247a` (package version 0.21.0) |
| ServiceContract `main` with the matching campaign schema (PR 37, merged) | `0a7199c3403b122fdd3877894fd5c2de52eab3bb` |
| Latest GameEngine release | `v0.21.0` = `4a29aa53a51f6a00309c739f0768dfb65b93e60b`, three commits behind `main`, without S208 content adoption |
| Ogre snapshot | SHA-256 `489344c1…3ae990`, source commit `cea77e440f0ead4dff30b3bee59fb6620c456bb9` |
| Hollow Moon (reference for §5, private repository) | `625be0e692ba612a5b092818a74523b03d74364e` |

The published campaign cannot be played today: no location lists `travel`, `career.highestTierAchieved` is
never written so the scenario goal cannot complete, and a hired player is paid without working. All checks
pass regardless, because no test plays the campaign through the engine.

The pin moves first, in its own commit: submodule to the implementation baseline above or a later qualified
`main` commit, `package-lock.json` corrected (it still says 0.12.0), content regenerated, `npm run check` run. It
moves again to each merged engine fix. Both upstream pull requests have merged and their portable campaign schemas
were verified as identical. Smaller engine fixes follow in a separate pull request.

## 1. Scope

**One scenario, "Stable Life":** 52 weeks, 14 time units a week, the §16.2 map, two career paths that each
reach `skilled` or better (food service and clerical), courses, four housing tiers, items, events with
choices, save and load, on the web and on Windows. All content and art is new.

**The first complete release requires the AI rival.** It is deferred only from the first slice; it is not an
optional enhancement, and only the owner can change that. **Initial release adds:** the AI rival and Classic mode, a savings account with withdrawal, and the items
marked *Release* in §5.

## 2. Mechanics against Ogre

Item numbers are those of the Ogre analysis, kept with its per-item reasoning and acceptance criteria in
[`41-ogre-analysis.md`](41-ogre-analysis.md). Its calls stand except where this table says otherwise.

| Items | Call | Where it lands |
|---|---|---|
| O1, O3, O4, O10, O11, O23, O29 | Keep the spec | engine today, E6, content |
| O2 immediate actions | **Changed:** keep the weekly plan. Feedback comes from a per-entry preview | E7, client |
| O5, O6, O8, O9, O17, O21, O28 (visible costs, reasons, forecast, ledger, progress) | Adopt | E7, E10, client |
| O7 three meters, O12 lottery, O14 mugging everything, O16 newspaper, O18 single ladder | Reject | |
| O13 investments, O15 economy trend | Defer | |
| O19 layoffs and raises | **Changed:** defer both. Job risk comes from missed work | E2 |
| O20 clothing for a job | Adopt, as content: an `exists` condition on `player.inventory` | content |
| O22, O24, O31, O36, O39 | Defer | |
| O25 purchases trigger events, O26 every event has a free choice, O38 first-step hint | Adopt | content, client |
| O27, O33, O34, O37, O40 (Ogre writing and art, client-side save repair, online play, page-text translation) | Reject | |
| O30 rival | **Required for the release**, deferred from the first slice; the first slice's mode is `challenge` | §4 |
| O32 autosave, O35 keyboard and phone layout | Adopt | client |

## 3. Engine changes (GameEngine)

Owned and contracted by GameEngine (`design/20-contract.md` §7.15, §7.16 and §9), which decides exact behaviour
and types. These changes merged in `e04e9c8`; the tables record what was asked for and why. Every new campaign field
is optional and absent means today's behaviour, **including the defect fixes**. Every state change is visible and
carries a reason. New fields pass through the builder, Tier 1 validation and the portable format, whose canonical
schema is ServiceContract's. Each defect gets a regression test that fails before the fix.

**An engine change never alters the outcome of an unchanged campaign and action log.** Historical fixtures and
snapshots are not edited to make a change pass. A change that cannot sit behind a campaign field raises the kind
version with a migration.

| Id | Change | Why |
|---|---|---|
| E1 | Under `corrections: "apply"`, hire and promotion set `career.highestTierAchieved`; a promotion emits a change and a message (defect fix). Also gated by it: the overdue total below, and `goals[].progressNotes` with current and target values. A skill or reputation never gained reads as 0 only where the read failed before | tier goals cannot complete; promotion is silent |
| E2 | `employmentRules { commitsTime, payRequiresAttendance, allowJobChange, enforceTermination }` | jobs reserve no time, pay without work, cannot be left for another, never end |
| E3 | `ItemDefinition.consumable { group, needDeltas }`; the oldest of each group is used up each week | one grocery purchase feeds the player forever |
| E4 | `needThresholds[] { need, atOrBelow \| atOrAbove, needDeltas?, committedTimeUnits? }` | an empty need has no consequence |
| E5 | `eventEffects: "once"`: need effects change base needs once; `money`, `skill` and `relationship` rewards apply | event effects are permanent and no event reward applies |
| E6 | `rentShortfall: "arrears"`: cash stops at 0, only the unpaid part is overdue. `finances.overdueBalanceCents` tracks the total under `corrections: "apply"` | missed rent is charged twice; the field is never written |
| E7 | `SimulationView.planning`: per-entry preview, totals, options with reasons, week forecast | a client would have to re-derive rules; `previewAction("end_week")` reveals the week's random events |
| E8 | `checks: "roll"`: event, maintenance and hiring checks and `promotionPaths.baseChance` are rolled | declared checks never run |
| E9 | `rewards: "all"`: every reward type applies wherever declared; accepting a job offer or promotion changes the job | most reward types never apply; accepting an opportunity only removes it |
| E10 | `planValidation: "strict"`: `plan.add` refuses what the post-plan state would refuse, with that reason | invalid and unaffordable actions are accepted until the week ends |
| E11 | `housingEffects: "weekly"`: the home's recovery, happiness and health modifiers apply | better housing only costs more |
| E12 | `debtInterestBasisPointsPerWeek` | borrowing is free |
| E14 | `traitEffects: "apply"` | backgrounds grant traits that do nothing |
| E15 | `locationGatedActions?: ("eat" \| "rest")[]`: a listed action is refused with `wrong_location` away from a location that lists it, and planning omits it when none does | `eat` and `rest` work anywhere, and `eat` is free |

There is no E13. E2: with `commitsTime` the job's weekly hours are committed at the start of the week, and `work`
becomes a free once-a-week attendance mark at the workplace, the pattern courses already use. A termination rule
that holds adds a warning; more than `warningsBeforeTermination` ends the job; a clean week resets the count.

| Id | Change | Why |
|---|---|---|
| E16 | Planning and chance, below | a preview that hides the roll cannot also promise what the roll will allow |
| E17 | The employment week, below | a change of job mid-week paid one job's work at another's rate |
| E18 | `minimumFreeTimeUnits?` and whole commitments, below | a full-time job plus exhaustion took all 14 units, so the player could never rest |
| E19 | under `rentShortfall: "arrears"`, a week-end item running cost takes cash only to 0 and adds the rest to `finances.debtCents`, as its own change | running costs took cash below zero |
| E20 | The forecast runs the week's own end, below | it left out running costs, deterioration and breakage |
| E21 | Under `planValidation: "strict"`, `plan.add` authorises a target that exists now or in the post-plan preview | an offered option for something an earlier entry creates was refused |
| E22 | Under `rewards: "all"`, every reward is checked by type, below | invalid quantities, levels and modifiers were accepted |

E8: chance = 50 + skill or attribute value − difficulty + weighted modifiers, clamped to the definition's bounds
(5 and 95 by default). Planning shows the chance, never the roll.

### Planning and chance (E16)

Two planned actions draw while the plan runs: `maintain_item` with a skill check, and `negotiate_job_terms`.
Event, hiring and promotion checks roll after the plan, at week end.

1. **The preview assumes every draw in the plan fails.** It is deterministic and reveals no roll. An entry that
   draws carries `successChance`, and the client says that the preview shows the failed case.
2. **`plan.add` under `planValidation: "strict"` validates against that preview.** An action that only a lucky
   roll would make possible is refused.
3. **`end_week` first checks the whole plan against the preview.** If an entry is `ok: false` (a `plan.remove`
   broke it), the week is refused, naming the entry. No draw is made and nothing changes.
4. **Then the plan runs with real draws.** An entry that no longer validates, which only a draw differing from
   the preview can cause, is skipped: no time, no money, a visible reason. The week still resolves.
5. So whether a week is refused never depends on a roll. A performed entry costs what was previewed unless an
   earlier roll changed what it is priced from, and the week report shows what was charged.
6. **Each valid entry says how sure it is.** `certainty` is `conditional` when an earlier entry draws, and
   `guaranteed` otherwise. An entry the preview refuses is `ok: false` and has no `certainty`. This errs toward
   `conditional`. Event, hiring and promotion outcomes arrive at week end and cannot change a plan's validity.
7. **A certain check is not a draw.** The preview's roll is the worst one, so a check shown at 100 succeeds in the
   preview and the forecast, and a plan entry at 100 or 0 makes nothing after it `conditional`. `certainty` is
   about whether an entry will run as previewed, not about whether its check succeeds: that is `successChance`.

### The employment week (E17)

**A week is paid by the job held when it started, at that job's rate then.** Every change of job takes effect
after that week's pay. This covers a hire from an application, a promotion, an accepted `job_offer` or
`promotion` opportunity, and it applies to every actor.

Order at week end:

1. Attendance, performance, warnings and termination are judged on the held job.
2. The held job is paid at its rate for the week, if attendance allows. A dismissal for cause also pays
   `severanceWeeks` times that rate.
3. Job changes take effect. The new job starts with no warnings and full attendance, is not judged this week, and
   raises `highestTierAchieved` now.

- Committed hours are set at week start from the job then held. A change never alters the current week's hours.
- `work` and overtime count for the held job only. Accepting an offer does not change what `work` means, or
  where, until next week.
- Unemployed at week start means no wage that week, whatever happens in it.
- A dismissal and a change in the same week both happen: the old job ends as dismissed, then the new one starts.
- A chosen change outranks a promotion, and no promotion is rolled. An accepted offer outranks an application
  resolving the same week, and the player is told the application lapsed.
- The flags that record work and overtime are cleared at every week end, employed or not, so nothing carries to
  another job.

How the engine holds a pending change is its choice. If it adds saved state, it raises the kind version and
migrates.

### Commitments and exhaustion (E18)

At week start, **only when a need is past a threshold**, the week keeps `minimumFreeTimeUnits` free. Units are
allocated in this order, each commitment **whole or not at all**:

1. Threshold units plus the net of every effect that commits or frees time, capped at the total less the floor
   when a threshold is passed. A net below zero adds to the room for what follows; committed time is never
   below zero.
2. The job's hours.
3. Each course, in enrollment order.

A job or course that does not fit is not committed: `work`, overtime, `attend_class` and `study` for it are refused
that week (`time_not_committed`), and it counts as missed for pay and attendance. (`e04e9c8` still accepts `study`
then, without progress; the follow-up engine fix refuses it.) So nobody is paid or credited for
hours they did not have. With no threshold passed, the same whole-or-nothing rule applies to the full total.

**Courses start committing next week**, as jobs do (under `corrections: "apply"`; without it, as before).

- In the week of enrolling, `attend_class` and `study` for that course are refused `time_not_committed`. The week is
  not a course week: no progress, no missed session, no failure check. Duration counts from the first committed
  week.
- Withdrawing keeps this week's committed hours and ends credit at once. Enrolling again is a new enrollment with
  the same first week.

### Forecast (E20)

The forecast is a **deterministic baseline**, not a prediction of the week's draws. It runs **the same functions
that end the week** on the previewed state, with every check taking the worst roll (so only a certain one
succeeds) and no random event, opportunity or rival. No client or second code path computes a cost.

It gives wage, severance and whether the player is dismissed, running costs, consumption, housing charge and the
part cash will not cover, late fee, interest, resulting cash, debt and overdue rent, and next week's committed
units. `uncertain` names what the figures cannot anticipate, from `events`, `opportunities`, `checks` and
`rivals`. `events` and `opportunities` appear whenever the campaign has any. The client says the figures assume
none of these, and never presents one as a known result. In `e04e9c8`, `checks` can be listed even when the only
check that ran was certain.

The follow-up engine fix adds two fields, which the client shows once the pin has them: `nextUncommitted`
(`"job"` and `"course:<id>"` entries that will not fit next week) and `wear` (`instanceId`, `condition`,
`broken`).

### Reward values (E22)

| Reward | Required |
|---|---|
| `money` | integer cents |
| `skill` | a named skill, integer 0–100 |
| `attribute`, `reputation` | a known name, integer change |
| `relationship` | an existing NPC, integer change |
| `item` | an existing item, integer quantity of at least 1 |
| `credential` | an existing course, a level other than `none` |
| `opportunity`, `unlock_location`, `unlock_course` | an existing definition |
| `flag`, `counter` | a name; boolean, or integer |
| `modifier` | a writable target, a known operation, a finite value, a positive duration if given |

This covers every source: event outcomes, accepted offers, courses, projects and goals. Effects created by
rewards get unique, deterministic ids, also when one source grants two in a week.


E7's shape, as exported by the engine (`SimulationView.planning`, types `SimulationPlanning`, `PlannedEntry`,
`PlanningOption` and `WeekForecast`):

```typescript
interface SimulationPlanning {
  entries: PlannedEntry[];
  plannedTimeUnits: number;
  remainingTimeUnits: number;
  locationId: string;            // after the plan, as is cashCents
  cashCents: number;
  options: PlanningOption[];     // at the post-plan state
  forecast?: WeekForecast;       // absent only when content holds a condition the week's end cannot read
}
interface PlannedEntry {
  index: number; actionType: ActionType; targetId?: string;
  ok: boolean; reasonCode?: string; messageKey?: LocKey;
  timeCost: number; moneyCostCents: number;
  successChance?: number;                       // where the entry has a check
  certainty?: "guaranteed" | "conditional";     // set where ok
}
interface PlanningOption {
  actionType: ActionType; targetId?: string; choiceId?: string;
  available: boolean; reasonCode?: string; messageKey?: LocKey; unmet?: LocKey[];
  successChance?: number;
  timeCost: number; moneyCostCents: number;     // no certainty on an option
}
interface WeekForecast {
  wageCents; housingChargeCents; shortfallCents; interestCents; severanceCents; runningCostCents; lateFeeCents;
  cashCents; debtCents; overdueRentCents; nextCommittedTimeUnits: number;
  consumption: { group: string; definitionId?: string }[];
  dismissed: boolean;
  uncertain: ("events" | "opportunities" | "checks" | "rivals")[];
}
```

It runs the same resolvers on a copy, skips a refused entry, never changes the game, and exposes no hidden value
and no random outcome. The forecast is of the previewed plan, so it too shows the failed case. A client handles an
absent `forecast` by saying none is available.

E1–E7 are also written so the rival can follow: rules take an actor, planning is computed for an `actorId`, new
per-person state sits on `ActorState`, and random streams are keyed per actor.

## 4. The AI rival

Required for the initial release, in its own engine and content slices. What exists today is a seam: rival actors
are created, one strategy applies for the first job, only `apply_for_job` is actor-aware, and most end-of-week
systems serve the player alone. A rival cannot work, pay rent, study or win.

| Id | Engine capability |
|---|---|
| R1 | Every resolver and end-of-week system runs for any actor, with its own time budget, needs, effects, pending events and goals. State the rival needs sits on the actor. If a solo save's shape changes, the kind version rises with a `Kind.migrateState` |
| R2 | Strategies decide from the public view, their own actor and E7's options for that actor, within `planningDepth`. At least two personalities |
| R3 | Contested jobs, promotion slots, course seats and housing (`03` §14.3). `unlockedBy` gating |
| R4 | `classic` mode: a rival's completion ends the game with its own resolution and terminal id; the view shows the rival's public progress |
| R5 | Explicit difficulty selection, the only source of rival advantage |

**Rules of fairness.** The rival uses the same resolvers, costs and checks, and receives only what a client of
that actor would. Its draws use its own agent streams, so adding a rival does not change the player's rolls
where nothing is contested. It gets no money, promotion or immunity that difficulty does not declare.

**Two choices made here.** A contested position goes to the larger success margin, with a tie broken by a seeded
roll from the world stream, as `03` §14.3 says. The engine's current `resolveContest` breaks ties on actor id,
which would settle every tie the same way, so its contract needs amending. If player and rival complete their
goals in the same week, the player wins, in the spirit of `03` §13.2.

**Tests.** Over at least 100 seeds: the rival progresses through work, study and promotion; an idle player
loses to it; a competent scripted player can beat it; every rival action passes the same validation; it never
spends consecutive weeks doing nothing while its goals are unmet; and the same seed and log replay identically.

## 5. Declared but unimplemented mechanics

*Slice* is the first slice, *Release* the initial release, *Later* explicitly deferred beyond it.

| Mechanic | Class | Note |
|---|---|---|
| Checks, all rewards, opportunity acceptance, termination, promotion feedback | Slice | E2, E8, E9 |
| Trait effects, housing modifiers, debt interest | Slice | E14, E11, E12 |
| Contested positions, seats, housing units; `unlockedBy`; difficulties; more rival strategies | Release | R2–R5 |
| Job performance factors (`03` §6.3) | Release | until then performance follows attendance only |
| Savings and withdrawal (vision §4.1 lists savings) | Release | needs a `withdraw_savings` action |
| Negotiation, limited so raises cannot compound weekly | Release | content omits it until limited |
| Text client and MCP play of this campaign; Bulgaria culture pack | Release | required by `goose-in-the-bus-lane.md` |
| Investment returns, performance bonus and commission | Later | no content uses them |
| Economy movement and layoffs (`03` §15) | Later | job risk comes from missed work |
| Skill decay; commute modifiers; damage and maintenance risk; random item breakage | Later | condition still decays and needs maintenance |
| Homelessness after eviction | Later | eviction ends Stable Life |
| More than one random event a week | Later | |
| Projects and businesses content | Later | the engine systems exist |

## 6. Campaign and clients

### Campaign changes

Version `0.2.0`. **A `0.1.0` save is preserved:** `0.2.0` carries a migration from it, and a kept `0.1.0`
envelope loads, plays on and saves again, with `replayCompatible` false. If the engine's migration steps cannot
express what that needs, the engine adds it. It needs a `goal` domain: a save's goals are fixed at creation, so
the three dropped goals have to be removed or they stay active and the game cannot end.

1. **Map.** `travel` on every location. `rest`, `study`, `respond_to_event`, `move_housing`,
   `maintain_item`, `repair_item` at Home. No location lists `eat`, `invest`, `deposit_savings` or
   `negotiate_job_terms` (`deposit_savings` has no withdrawal, so it is a one-way trap).
2. **Rules.** All four `employmentRules`, `attendanceTracking`, `eventEffects: "once"`,
   `rentShortfall: "arrears"`, `corrections: "apply"`, `checks: "roll"`, `rewards: "all"`, `planValidation: "strict"`,
   `housingEffects: "weekly"`, `traitEffects: "apply"`, `locationGatedActions: ["eat", "rest"]`, debt interest, `emptyPlanPolicy: "permit"`.
3. **Needs.** `needDriftPerWeek` starts from `03` §3.3 (health 0, energy −10, happiness −2, satiety −25,
   stress −2). Thresholds: satiety 0 costs 8 health; energy 0 commits 7 units next week; stress 80 or more
   costs 4 health and 4 happiness; happiness 19 or less adds 5 stress.
   **Exhaustion has a cost and a way out:** `minimumFreeTimeUnits: 3`, enough to reach Home from anywhere on the
   map (at most 2) and rest (1). A full-time job does not fit beside the 7 units, so that week's work and wage
   are lost. One rest lifts energy above 0 through that week's drift.
4. **Time.** `actionTimeCosts` of 1 for rest, study, job search, application, exercise and socialising (`03` §2.2).
5. **Food.** Both grocery items become `consumable` in group `food`.
6. **Jobs.** A part-time job on each of the two paths (55% pay, 5 units). Attendance termination rules on every
   job. The work uniform is required by skilled and higher clerical jobs, on application and promotion paths.
7. **Goals.** The scenario and campaign hold only `goal-stable-life`; a goal that stays active keeps a game from
   resolving, so today all four would have to be met. The other three become achievements. The goal is: cash
   $2,000, tier skilled or better, certificate or better, happiness and health 60, `housing.overdueRentCents` 0
   (`finances.overdueBalanceCents` is never written), `finances.debtCents` 0 (or a loan in week 52 wins).
   Failure: eviction stage `evicted`, or health 0.
8. **Events.** At least 12 of the 30 offer a choice (6 today), each with a free, zero-time option. Repeatable
   events have `cooldownWeeks`, without which an event fires once per game. At least 3 are gated on owning an
   item. Checks where a choice should be risky.
9. **Headlines and opportunities.** At least 12 headlines in the voice of `02`, and at least 4 opportunities.
10. **Balance.** §16.4's prices and wages are the starting point. They stay provisional until the scripted
    players of §7 show the scenario is winnable and losable.

The scenario's mode is `challenge`, not `classic`, until the rival is in it.

### Ownership (decided by the owner, 2026-12-28)

This repository owns game content and presentation, the shared client and UI, the web application, the Windows
host, and the game's builds, packaging and distribution. GameEngine owns reusable simulation, runtime, authoring
and client integration. Platform owns shared hosting infrastructure where applicable. No game UI goes into the
engine, the game takes no dependency on Hollow Moon, and the clients get no separate repository. Existing
reusable infrastructure is consumed; anything new and reusable is extracted deliberately.

| Layout | Holds |
|---|---|
| `client/` | game screens and presentation |
| `client/src/platform/` | session, the `persist`/`recover` interface and the host bridge, with no game specifics, so it can be extracted |
| web build | static files; where they are served is a later, separately approved step |
| `host/` | the Windows host |

### What the client does

- One plain TypeScript, Vite and DOM app, no game framework, running the engine in the browser over
  `content/stable-life.json`. Engine `main` and this campaign bundle for a browser and run in Chromium. No server.
- The engine `GameState` is the only game state.
- Holds no rules: actions, costs, reasons and the forecast come from `view().planning`; names and descriptions
  from the campaign strings. Goal thresholds are read from content and compared with view values for display
  only; whether a goal is met is the engine's status.
- Screens: new game and first-step hint, map with destination costs, actions with reasons, plan with per-entry
  results, end-week confirmation from the forecast, weekly report built from state changes and messages,
  events, status and goals, ending.
- A multi-hop destination is several `travel` entries.
- Saves follow the save contract below.
- Playable by keyboard alone and at 390 px width.

### Save contract

**What is saved.** The engine's `SaveEnvelope` string, exactly as `saveGame` produced it. It already carries the
save format and serialization versions, the engine version, kind and campaign identity and versions,
`replayCompatible`, a checksum and the `GameState` with its action log. A client never edits or re-serializes
it, adds no field to it, and holds no other mutable copy of gameplay state. An exported file is that string.

**How the engine is driven.** The client runs `createSessionLayer` with an in-memory `SessionPersistence`. After
every accepted command it calls `saveGame` and writes the resulting envelope. Restoring puts an envelope into
the in-memory save records and calls `loadGame`. The engine's session records are **not** the durable save: they
hold bare state, and `deserialize` neither migrates nor checks the kind version.

**What is stored.** One record per slot, owned by the client:

```ts
interface SlotRecord {
  slotFormat: 1;
  slotId: string;
  generation: number;   // 1 on the first write, +1 on each later one; not used to decide anything
  revision?: string;    // fresh and random on every write; absent from records an earlier build wrote
  current: string;      // SaveEnvelope
  previous?: string;    // the envelope `current` replaced
  savedAt: string;
}

// An opaque string a storage returns for exactly what it read. It identifies the stored bytes, so it changes
// when they change by any route, and no two writes share it, even across a delete and a re-creation.
type Revision = string;

interface SaveStorage {
  list(): Promise<readonly SlotSummary[]>;   // each with its status; one bad slot never fails the list
  read(slotId: string): Promise<ReadResult>;
  write(slotId: string, envelope: string, expected: Revision | null): Promise<Revision>; // null creates
  remove(slotId: string, observed: Revision, mode: "delete" | "quarantine"): Promise<void>;
}

type ReadResult =
  | { status: "ok"; record: SlotRecord; revision: Revision }
  | { status: "recovered"; record: SlotRecord; cause: string; revision: Revision }  // from the backup
  | { status: "damaged"; cause: string; revision: Revision }                        // nothing usable
  | { status: "inaccessible"; cause: string }                                       // the bytes could not be read
  | { status: "absent" };
```

- A `Revision` is compared only by the storage that issued it and is never stored in an envelope or a record.
  A slot id may be used again; its revisions are not.
- `write` is atomic. It refuses with a conflict unless what is stored is exactly what `expected` names, and then
  moves `current` to `previous` in the same step. So a caller only ever replaces bytes it has validated or
  written itself.
- `remove` is atomic and acts only on what `observed` names, so it can never take a later write or a
  replacement. `delete` refuses a damaged slot; `quarantine` moves whatever it holds aside. A confirmation is
  bound to the revision the player was shown, not to one read after they answer.
- A slot that cannot be read is **inaccessible**, not absent: it is listed, it is never written, removed or
  chosen for a new save, and it does not stop the other slots or a new game.
- **Upgrade.** Records without `revision` are read as they are. Nothing is rewritten until the game is next
  saved, and an earlier build ignores the extra field.
- Each game has its own autosave slot, and Continue opens the newest. Manual saves are separate slots.
- Commands and writes run one at a time. No further command is accepted until the last write succeeds. A failed
  write shows "not saved", offers a retry and an export of the unsaved envelope.
- **Unsaved progress is not dropped without being asked.** While the open game is unsaved, the session layer
  refuses to replace or close it (menu, new game, load, import, reload after a conflict) unless the caller says
  to discard it. The player may retry, keep it in a new slot, export it, discard it, or cancel. A failed or
  cancelled step leaves the open game as it was. Closing the page or the window warns as far as the platform
  allows; a killed process or a phone browser discarding a tab cannot be stopped.
- On a conflict (another tab or process wrote, removed or re-created the slot, or its bytes changed) the client
  stops and offers to reload the stored game or to keep its own as a new slot. It never merges and never
  overwrites.

**Loading.** Every envelope, stored or imported, passes a size check and then `loadGame`, which validates shape,
checksum, identities and kind state, and migrates.

| Engine code | The player is told |
|---|---|
| `invalid_state` | the save is damaged |
| `save_requires_migration`, `migration_failed` | the save is from a version this build cannot read |
| `unknown_campaign`, `unknown_kind` | the save is not for this game |

- Bytes that failed to load are never overwritten, moved or deleted unless the player asks. That slot accepts no
  writes. If `previous` loads, the client offers it and continues in a new slot.
- If loading migrated the save, the game continues in a new slot and the original stays. `replayCompatible`
  becomes `false` and stays so.
**Compatibility.** Two different things: whether a saved state can be read (schema), and whether its log still
reproduces it (behaviour). The engine detects a changed kind or campaign version and does **not** check
`engineVersion`. `replayCompatible: true` means no migration was ever applied. It is truthful only because the
engine keeps unchanged campaigns behaving unchanged (§3) and content changes take a new version (below); it is
not itself a proof, which is why history is also checked by replay.

| Save and build | Loads | Replay and history |
|---|---|---|
| Same campaign version and same rules | byte-identical `serialize()` | replaying seed and log gives the saved state |
| Previous published campaign version, with a migration | migrated, then played by the new rules | not promised; `replayCompatible` is `false` |
| Older than that, newer, or no migration | refused, untouched | none |
| Different rules under the same campaign version | cannot be detected | not supported for published builds; forbidden by the rule below |

- **Release rule.** A build's rules are its engine commit and its exported content. From the first published
  release on, a change to either takes a new campaign version with a migration from the previous one, which may
  have no steps. CI compares the build with the manifest recorded for that version and fails on a difference.
- The repository keeps, for each published version, its manifest, one envelope and one replay log, and CI runs
  them, and `0.1.0`'s envelope. Before the first publication no other save is owed compatibility.
- A migration accepts one predecessor only, so the engine has to support a chain before a third version is
  published.
- **History** (the journal and ledger) is rebuilt by replay only when `replayCompatible` is true, and shown only
  if the replayed state equals the loaded one apart from `gameId`. Otherwise the client says history is
  unavailable, and play is unaffected.
- The cost: every release that changes rules ends replayable history for older saves.

**Recovery is never silent.** A slot is **damaged** when its main record cannot be read or parsed, is not a
valid `SlotRecord`, or is missing while a backup exists. Storage leaves the damaged bytes where they are, refuses
writes to that slot, and reports `recovered` or `damaged` on every later read, across restarts. The player is
told, and told the backup is one write older. Continuing creates a new slot. An envelope rejected inside a
readable record is handled the same way by the client, using `previous`. Removing a damaged slot needs
confirmation and moves its bytes to a quarantine the app never deletes.

**Determinism.** Restoring without migration gives the same `serialize()` output as the state saved.

**Browser storage.** IndexedDB, with the revision check and the write in one `readwrite` transaction, so two
tabs cannot both succeed. The client asks for persistent storage and says that export is the backup.

**Windows storage.** One file per slot under `%LOCALAPPDATA%`, written to a temporary file in the same folder,
flushed, then atomically replaced, keeping a `.bak`. The revision check and replace happen under an exclusive
per-slot lock, which also covers a second instance. A damaged or missing main file with a `.bak` is
reported as `recovered`, and nothing is renamed or rewritten. A leftover temporary file is ignored.

**Sizes.** Envelope size and write time are measured (S35) at week 52 over several complete playthroughs on different
paths, including the busiest plans. Storage and bridge limits are set from those numbers, with their headroom
stated, after the measurement. Hollow Moon's 256 KB is not carried over.

Not stored in the first release: a `ProfileStore`, so achievements are not carried between games.

### Windows host

A trimmed WPF and WebView2 host (.NET 10) serving the same built web app offline, with no game logic. It
follows the patterns Hollow Moon uses. Licensing, updater and native panels are left out. The installer is
packaged with Velopack, which the owner approved on 2026-12-31 for packaging only (see *Installer* below);
the app has no update check, download or `UpdateManager`.

- The app loads only its bundled files, from a virtual host name. No development server.
- Navigation and resource requests outside that origin, new windows, downloads and permission requests are
  blocked. Developer tools and remote debugging are off outside test builds.
- The message bridge accepts messages from that origin only. Each has a protocol version, a request id and a
  known type, and each gets one acknowledgement or typed error. Unknown, malformed or oversized messages are
  refused. The page never supplies a path: slot ids are checked against a fixed pattern.
- The bridge carries `SaveStorage` and nothing else that writes. Envelopes are opaque strings to the host.
  Besides it, the page tells the host whether the open game is unsaved, so closing the window can ask first.
- Export and import go through native file dialogs.

Hollow Moon is private and this repository is public, so the host is **written for this game, not copied**.
Copying its code would publish it, which only the owner can allow.

### Installer

`Setup.exe` (the primary one), a per-user MSI and a portable zip, self-contained for 64-bit Windows, built
with the shared SubZeroDev.Automation release scripts from `.github/release.json`. The app id is
`SubZeroDev.GooseInTheBusLane`. Its install folder is separate from the saves in
`%LOCALAPPDATA%\GooseInTheBusLane`, which no install, upgrade or uninstall step may change. Neither the app id
nor the display name may ever be `GooseInTheBusLane` or `LifeInTheFastLane`: Velopack removes folders of those
names, and they hold saves. When the folder does not exist yet, the first start copies everything from
`%LOCALAPPDATA%\LifeInTheFastLane`, where the game saved under its former name, and never changes that folder.
An interrupted copy is started again, and a folder that already holds anything is never written over. The WebView2
Runtime is a prerequisite that setup adds when it can. Publication is a separate, manual step that needs the
owner's approval and a release tag at the built commit.

A save exported from one client loads in the other. Hollow Moon's host was read and not run.

## 7. Acceptance

End-to-end tests drive only public engine operations on the exported JSON, or the built clients. Passing unit
tests are not playthrough evidence, and nothing unchecked counts as verified.

**First slice**

1. A new game travels between locations; takes a job, works, is paid; studies and earns a credential; is promoted.
2. Buys, consumes and maintains; pays rent, borrows, repays, misses rent and is evicted.
3. Invalid and unaffordable actions are refused when planned, and a performed entry is charged what was previewed unless an earlier roll
   changed what it is priced from.
4. Events with choices and their rewards, and accepted opportunities, change state as stated.
5. Scripted players win by food service and by clerical work, lose by eviction and lose at week 52, over several
   seeds. No win comes from borrowing or from repeating one action.
6. Every state change in a week's report has a reason, and cash and need differences equal their sum.
7. A mid-week save and reload, and a replay of seed and log, give byte-identical `serialize()` output.
8. A full game played by hand in the web client, with screenshots; keyboard only and at 390 px.
9. The same seed and log give identical state in web and Windows.
10. `npm run check` and `tools/Test-SpecSet.ps1` pass.

**Initial release** adds: the rival tests of §4; the game playable through the text client and MCP with the same
results; the Bulgaria pack loading with no engine change; and the criteria of `04` §19, checked one by one against
the engine as built, with any that no longer apply named for the owner.

### Browser verification

In the built web client, on top of the checks above: a complete winning game and a losing one; every pending
event and choice flow; save, reload and replay; a phone and a desktop viewport; keyboard only, with visible focus,
named controls and an automated accessibility scan with no serious finding; a save exported here and loaded on
Windows; the save contract's conflict, damaged-save and failed-write cases; recorded load time, command time and
save size.

### Windows acceptance

Runs on real Windows with the WebView2 runtime, on a Windows CI runner where possible (a test build may be driven
over remote debugging). A Linux build or cross-compile is not evidence.

1. The application builds and launches.
2. It loads its bundled client with no development server.
3. A new game starts and can be played.
4. Save, close and reopen.
5. The reopened game is byte-identical to the saved one.
6. Damaged, unsupported and interrupted-write cases behave as the save contract says.
7. The same seed and actions match the web client, and saves load both ways.
8. It plays with networking off.
9. Outside navigation and requests are blocked, and bad bridge messages are refused.

Anything that cannot run is reported **unverified**, with a written procedure and a checklist of the evidence to
capture for each item, and Windows acceptance is not called complete.

### Release qualification

A finished verification report says what was checked. **It does not accept anything.** There are two separate
gates, and passing the first does not pass the second.

| Gate | Requires |
|---|---|
| **Solo slice qualified** | the first-slice checks, browser verification and Windows items in this section; the cases in `42-acceptance-cases.md` not marked **(R)**; the *Slice* rows of §5; the Ogre criteria marked for the slice in `41-ogre-analysis.md` |
| **Initial release qualified** | everything above still passing, plus the AI rival and its tests (§4), the *Release* rows of §5, the initial-release checks above, the Ogre criteria marked for release, and the **(R)** cases |

The AI rival blocks the initial release and not the solo slice. A qualified solo slice is never called the
complete release or complete Classic mode.

Within a gate, anything missing, failed, not run or unverified blocks it. Only the owner can waive an item, by
name, and the waiver is recorded in `90-decisions.md` with what is left unproven. Qualification is not approval to
merge, deploy or release.

The stages, in order: design accepted; engine dependencies qualified; solo slice implemented; solo slice verified;
rival and release requirements implemented; initial release verified; owner approval.

## 8. Work order

| Step | Repository | Owns | Waits for |
|---|---|---|---|
| Pin to engine `main` | GameOfLife | `engine` pin, lockfile, `content/` | nothing |
| Engine E1–E12, E14–E22 | GameEngine | `src/engine/`, its `design/` | merged, `e04e9c8` |
| Content | GameOfLife | `src/`, `content/` | the pin |
| Web client | GameOfLife | `client/` | the pin |
| Windows host | GameOfLife | `host/` | web client shell |
| First-slice verification | both | reports only | the four above |
| Rival: R1–R5, then content and UI | GameEngine, GameOfLife | | first-slice qualification, so the rival builds on settled rules |
| Remaining release items (§5) | both | | rival |
| Release verification | both | reports only | everything |

Merge order: this document; engine (merged); GameOfLife re-pinned to the merged engine commit, with content; web client;
Windows host; rival engine; rival content and UI. A pin to an unmerged engine branch is for development only.
Nothing is merged, deployed or released without the owner's approval. The ledger of GameOfLife slices is
`30-slices.md`.
