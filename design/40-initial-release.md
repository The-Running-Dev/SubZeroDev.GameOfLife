# Initial release — the reconciled design

What the first playable Life in the Fast Lane contains, what has to change to get there, and the order the
work goes in. It reconciles the specs in `docs/docs/games/` with what the engine does today. Where this file
and `03-game-design.md` differ, this file describes the initial release only; `03` stays the full design.

## Inputs

| Input | Revision |
|---|---|
| GameOfLife `main` | `63efd08a1fed414a42ca4a40729fed105cfdfcba` |
| Engine pin today | `b7f9925f260959ec02fa874555a45482eb63ab49` (`v0.14.0`) |
| GameEngine `main`, the base for engine work | `d8712e724ba07dfdf928a9c859084d297906c77f` (0.21.0) |
| Ogre snapshot | SHA-256 `489344c1…3ae990`, source commit `cea77e440f0ead4dff30b3bee59fb6620c456bb9` |
| Hollow Moon (reference for §5, private repository) | `625be0e692ba612a5b092818a74523b03d74364e` |

The published campaign cannot be played today: no location lists `travel`, `career.highestTierAchieved` is
never written so the scenario goal cannot complete, and a hired player is paid without working. All checks
pass regardless, because no test plays the campaign through the engine.

## 1. Scope

**One scenario, "Stable Life":** 52 weeks, 14 time units a week, the §16.2 map, two career paths that each
reach `skilled` or better (food service and clerical), courses, four housing tiers, items, events with
choices, save and load, on the web and on Windows. All content and art is new.

**Not in it:** rival, investments and savings accounts, salary negotiation, weekly economy movement,
layoffs, skill checks, businesses, projects, opportunities, the Bulgaria pack, accounts, cloud sync,
translation, sound, offline PWA.

The specs' own definition of done (`life-in-the-fast-lane.md`) also asks for a text client, MCP play, all
twenty acceptance criteria of `04` §19 and a culture pack. This release does not claim that milestone.

## 2. Mechanics against Ogre

Item numbers are those of the [Ogre analysis](https://claude.ai/artifact/8WmPXAmzkG1JURxYVTkbgR), which holds
the per-item reasoning and acceptance tests. Its calls stand except where this table says otherwise.

| Items | Call | Where it lands |
|---|---|---|
| O1, O3, O4, O10, O11, O23, O29 | Keep the spec | engine today, E6, content |
| O2 immediate actions | **Changed:** keep the weekly plan. Feedback comes from a per-entry preview | E7, client |
| O5, O6, O8, O9, O17, O21, O28 (visible costs, reasons, forecast, ledger, progress) | Adopt | E7, client |
| O7 three meters, O12 lottery, O14 mugging everything, O16 newspaper, O18 single ladder | Reject | |
| O13 investments, O15 economy trend | Defer | |
| O19 layoffs and raises | **Changed:** defer both. Job risk comes from missed work | E2 |
| O20 clothing for a job | Adopt, as content: an `exists` condition on `player.inventory` | content |
| O22, O24, O31, O36, O39 | Defer | |
| O25 purchases trigger events, O26 every event has a free choice, O38 first-step hint | Adopt | content, client |
| O27, O33, O34, O37, O40 (Ogre writing and art, client-side save repair, online play, page-text translation) | Reject | |
| O30 rival goose | Defer; the scenario mode becomes `challenge` | content |
| O32 autosave, O35 keyboard and phone layout | Adopt | client |

## 3. Engine changes (GameEngine)

Owned and contracted by GameEngine (`design/20-contract.md`); this is the request. Every new campaign field
is optional and absent means today's behaviour, except E1 and E7. No saved-state shape changes, so
`kindVersion` stays. Each new field passes through the builder, Tier 1 validation and the portable format.
Every state change is visible and carries a reason.

| Id | Change | Why |
|---|---|---|
| E1 | Hire and promotion set `career.highestTierAchieved` (defect fix) | tier goals cannot complete |
| E2 | `employmentRules { commitsTime, payRequiresAttendance, allowJobChange, enforceTermination }` | jobs reserve no time, pay without work, cannot be left for another, never end |
| E3 | `ItemDefinition.consumable { group, needDeltas }`; the oldest of each group is used up each week | one grocery purchase feeds the player forever |
| E4 | `needThresholds[] { need, atOrBelow \| atOrAbove, needDeltas?, committedTimeUnits? }` | an empty need has no consequence |
| E5 | `eventEffects: "once"`: need effects change base needs once; `money` and `relationship` rewards apply | event effects are permanent and event money does nothing |
| E6 | `rentShortfall: "arrears"`: cash stops at 0, only the unpaid part is overdue | missed rent is taken from cash and also owed |
| E7 | `SimulationView.planning`: per-entry preview, post-plan totals, options with reasons, week forecast | a client would have to re-derive rules; `previewAction("end_week")` reveals the week's random events |

E2: with `commitsTime` the job's weekly hours are committed at the start of the week, and `work` becomes a
free once-a-week attendance mark at the workplace, the pattern courses already use. A termination rule that
holds adds a warning; more than `warningsBeforeTermination` ends the job; a clean week resets the count.

E7's shape:

```typescript
planning: {
  entries: { index; actionType; targetId?; ok; reasonCode?; messageKey?; timeCost; moneyCostCents }[];
  plannedTimeUnits; remainingTimeUnits; locationId; cashCents;          // after the plan
  options: { actionType; targetId?; choiceId?; available; reasonCode?; messageKey?; unmet?: LocKey[];
             timeCost; moneyCostCents }[];                              // at the post-plan state
  forecast: { wageCents; housingChargeCents; shortfallCents;
              consumption: { group; definitionId? }[] };
}
```

It runs the same resolvers on a copy, skips a refused entry, never runs end-of-week, exposes no hidden value
and no random outcome.

## 4. Campaign changes (GameOfLife)

Version `0.2.0`. No saves of `0.1.0` need preserving, since it cannot be played.

1. **Map.** `travel` on every location. `rest`, `study`, `respond_to_event`, `move_housing`,
   `maintain_item`, `repair_item` at Home. No location lists `eat`, `invest`, `deposit_savings` or
   `negotiate_job_terms` (`deposit_savings` has no withdrawal, so it is a one-way trap).
2. **Rules.** All four `employmentRules`, `attendanceTracking`, `eventEffects: "once"`,
   `rentShortfall: "arrears"`, `emptyPlanPolicy: "permit"`.
3. **Needs.** `needDriftPerWeek` starts from `03` §3.3 (health 0, energy −10, happiness −2, satiety −25,
   stress −5). Thresholds: satiety 0 costs 8 health; energy 0 commits 7 units next week; stress 80 or more
   costs 4 health and 4 happiness; happiness 19 or less adds 5 stress.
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
   item. No `check` fields, which are never rolled.
9. **Headlines.** At least 12, in the voice of `02`.
10. **Balance.** §16.4's prices and wages are the starting point. They stay provisional until the scripted
    players of §6 show the scenario is winnable and losable.

## 5. Client and Windows host

### Placement — needs the owner's decision

`00-brief.md` puts clients in GameEngine and hosting in Platform, permanently out of scope here.

| Option | For | Against |
|---|---|---|
| **A. `client/` and `host/` in GameOfLife** (recommended) | game presentation sits with its content; one PR can change both; no new repository | amends the brief; a content repository gains a web app and a .NET host; reuse by another simulation game means extracting it later |
| B. A simulation client in GameEngine | no change to this brief | game-specific screens and art in a game-agnostic engine |
| C. A new client repository | cleanest boundaries; this brief barely changes | the owner has to create and add it; every change spans three repositories |
| D. SubZeroDev.Platform | it owns hosting | nothing here needs a server; not part of this project |

Amendment for A: replace "the core, the kinds, and the clients live in SubZeroDev.GameEngine" with "the core
and the kinds live in SubZeroDev.GameEngine; this game's own client and local desktop host live here", and
keep server hosting with Platform. The Environment section then names the two added toolchains.

### What the client does (any placement)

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
- Saves: one `persist`/`recover` interface with a browser and a Windows implementation, over engine
  `serialize`/`deserialize` and `migrate`. Autosave after every accepted action; write first, adopt on
  success; keep the previous copy; manual slots; file export and import. A save that fails to load is reported
  and never overwritten. A save records the engine and campaign versions, and a later content update ships a
  migration for it.
- Playable by keyboard alone and at 390 px width.

### Windows host

A trimmed WPF and WebView2 host (.NET 10) serving the same built web app offline, with no game logic. It
follows the patterns Hollow Moon uses: a virtual host name; external requests, navigation, downloads and
permissions blocked; a versioned message bridge with request ids, acknowledgements and size checks; saves
under `%LOCALAPPDATA%` written to a temporary file, flushed, atomically replaced, with a `.bak`. Licensing,
updater, installer framework and native panels are left out.

Hollow Moon is private and this repository is public, so the host is **written for this game, not copied**.
Copying its code would publish it, which only the owner can allow. A single-file HTML build would be a much
cheaper local target, but loses file-backed saves, backups and an application window.

A save exported from one client loads in the other, and the same seed and actions give byte-identical
`serialize()` output. Hollow Moon's host was read and not run, and Windows acceptance for this game cannot run
in a Linux cloud session; it needs a written host procedure or a Windows runner.

## 6. Acceptance for the release

1. Scripted players using only public engine calls on the exported JSON: a win by food service, a win by
   clerical, a loss by eviction, a loss at week 52. No run is won by borrowing or by repeating one action.
2. Every state change in a week's report has a reason, and cash and need differences equal their sum.
3. A mid-week save and reload gives byte-identical `serialize()` output; replaying seed and log does too.
4. A full game played by hand in the built web client, with screenshots.
5. The same seed and log in web and Windows clients give identical state.
6. `npm run check` and `tools/Test-SpecSet.ps1` pass.

## 7. Work order

| Step | Repository | Owns | Waits for |
|---|---|---|---|
| Engine E1–E7 | GameEngine | `src/engine/`, its `design/` and docs | nothing |
| Content | GameOfLife | `src/`, `content/`, `engine` pin, root package files | §4 items 1, 7 (conditions), 8, 9 can start now; the rest need the engine head SHA |
| Web client | by §5 | `client/` | placement decision; E7 for real data |
| Windows host | by §5 | `host/` | web client shell |
| Independent verification | both | nothing; reports only | the three above |

Merge order: this document; engine; GameOfLife re-pinned to the merged engine commit, with content; web
client; Windows host. A pin to an unmerged engine branch is for development only.
