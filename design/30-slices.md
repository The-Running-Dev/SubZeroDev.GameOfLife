# Slices

Derived from [`10-design.md`](10-design.md) and [`20-contract.md`](20-contract.md). The systems
sliced here are the **spec-set checker**, the **marker vocabulary** the corpus carries for it, the
repository-local migration of the installed **design-state mechanism**, and — since the 2026-08-30
design and contract passes — the **content path**: the campaign sources, the exporter, the clean
check, and the pinned engine they are authored against. The engine is still not sliced here. The
game's *content* now is, because this repository owns it.

**System 1's riskiest assumption was the restricted grammar.** `90-decisions.md` (2026-08-20,
restricted grammar) bets that PowerShell pattern-matching can extract the corpus's 154 top-level
declarations out of 72 TypeScript fences *and decide closure* without a TypeScript compiler, and it
accepts a Node runtime as the reversal if that bet fails. S1 does nothing else, so the bet is
settled in the first slice against the real 104 KB `04-engine-specification.md` rather than
discovered in the fourth.

Its second bet is that a **declared** mirror obligation plus derived closure produces a check worth
reading — `90-decisions.md` (2026-08-20, mirror obligations declared / closure). S3 proves it on
the exact defect the brief names, by removing `wisdom` again and watching the check fail.

**System 2's riskiest assumption is that the pinned engine's published surface can express what
`03` §16.1 asks for, and it has already failed once.** `10-design.md` § *Control flow* path 6
records the failure: a completion requirement in `03` §16.3 needs a condition over a collection,
and the condition language implements only scalar fields. `03` §11.3 asks for the same thing
again, of every event. So the authoring slices are ordered to meet that surface early — S15 takes
the largest single system in `03`, and S16 takes the condition-bearing content — rather than
discovering in the eighth slice how much of the corpus the surface cannot carry. What it cannot
carry is omitted visibly and named (CP10); it is never approximated.

**S12 lands before any authoring slice, and that ordering is deliberate.** It is one test file and
a fraction of a session, and every campaign source written after it is written under the guard
instead of audited for compliance afterwards — which matters because CP1 is the one invariant in
either system whose violation looks exactly like success.

One thing a reader should know before working through the set:

- **S6 lands with the gate red and S7 clears it.** The concept check counts what the brief's
  fourth condition is missing before anyone starts closing it, which is deliberate: a count
  produced after the fixing has begun is not a measurement.

`/track` should be run after this document is reviewed. **Do not open issues from here.**

## How this document is kept

**A slice's full body lives here only until it lands.** Once its issue is closed the body is
retired to the index under `## Landed`, which keeps the name, the issue number, and the commit the
body was last complete at. Nothing is lost — `git show <sha>:design/30-slices.md` returns it, and
the issue's agent block still pins `design/30-slices.md § S<n> @ <sha>` for its own criteria.

**`/slices` appends new slices under `## Outstanding

The initial release, designed in [`40-initial-release.md`](40-initial-release.md). Section numbers below
are that document's. S24–S30 are the first slice; S31–S33 complete the release. Engine work is sliced in
GameEngine.

## S24 — The game is built against the current engine
Delivers: Content compiles and publishes against today's engine.
Touches: the `engine` pin, `package-lock.json`, `content/`
Depends on: none
Acceptance:
  - S24.1 The submodule is at an exact GameEngine `main` commit and the lockfile matches it.
  - S24.2 `npm run check` passes and the export is regenerated in the same commit.
Out of scope: behaviour changes.

## S25 — A player can leave home and finish the scenario
Delivers: The map, goals, events and headlines of §6 items 1, 7, 8 and 9.
Touches: `src/campaigns/`, `content/`
Depends on: S24
Acceptance:
  - S25.1 A test travels to every location through the engine.
  - S25.2 The scenario holds one goal whose conditions can each be met.
  - S25.3 Every choice event has a free, zero-time option.
Out of scope: anything needing a new engine field.

## S26 — Work, food, money and risk have consequences
Delivers: The rules, needs, time, food, jobs and balance of §6.
Touches: `src/campaigns/`, `content/`, the `engine` pin
Depends on: S25 and engine E1–E12, E14 and E15
Acceptance:
  - S26.1 §7 first-slice checks 1–6 pass as end-to-end tests.
  - S26.2 Each confirmed defect has a test that fails on the old pin and passes on the new.
Out of scope: the rival.

## S27 — The game is playable in a browser
Delivers: The web client of §6, saving through S34.
Touches: `client/`
Depends on: S24, S34 and engine E7
Acceptance:
  - S27.1 §7 checks 7 and 8 pass.
  - S27.2 CL1, CL2, CL6 and CL7 each name a test.
  - S27.3 Every item of §7 browser verification is reported passed, failed or not run, with its evidence.
Out of scope: the Windows host; deploying the site.

## S28 — The game is playable on Windows without a network
Delivers: The Windows host of §6.
Touches: `host/`
Depends on: S27
Acceptance:
  - S28.1 Each of the nine §7 Windows acceptance items passes on real Windows, or is marked unverified with its
    procedure and evidence checklist.
  - S28.2 Bridge tests refuse a wrong origin, version, type, size and slot id.
  - S28.3 Storage tests cover an interrupted write at each step, a damaged main file, a stale generation and two
    processes writing one slot.
  - S28.4 CL3, CL4 and CL11 each name a test.
Out of scope: installer, updater, licensing.

## S29 — The first slice is verified independently
Delivers: A report of every §7 first-slice check by someone who wrote none of it.
Touches: nothing
Depends on: S26, S27, S28
Acceptance:
  - S29.1 Each check is reported passed, failed or not run, with its command and output.
Out of scope: fixing what it finds.

## S30 — Builds are reproducible from a clean checkout
Delivers: Web and host build commands and their CI jobs.
Touches: `.github/workflows/`, `scripts/`
Depends on: S27, S28
Acceptance:
  - S30.1 A clean checkout builds both targets with documented commands.
Out of scope: publishing a release.

## S31 — A player races a rival
Delivers: Classic mode content and the rival's screens.
Touches: `src/campaigns/`, `content/`, `client/`
Depends on: S29 and engine R1–R5
Acceptance:
  - S31.1 The rival tests of §4 pass.
  - S31.2 The solo scenario still passes §7.
Out of scope: multiplayer.

## S32 — The rest of the release plays
Delivers: Savings, negotiation, performance factors, the text and MCP clients, and the Bulgaria pack.
Touches: `src/`, `content/`, `client/`
Depends on: S31 and the engine work for §5's Release rows
Acceptance:
  - S32.1 Each Release row of §5 is present or reported absent.
  - S32.2 §7's initial-release checks pass.
Out of scope: the Later rows of §5.

## S33 — The release is verified independently
Delivers: A report of every §7 check.
Touches: nothing
Depends on: S30, S32
Acceptance:
  - S33.1 Each check is reported passed, failed or not run, with its command and output.
Out of scope: merging, deploying, releasing.

## S34 — A save survives crashes, updates and a second tab
Delivers: The save contract of §6 in `client/src/platform/`, with the browser storage.
Touches: `client/src/platform/`
Depends on: S24
Acceptance:
  - S34.1 One test suite runs against every `SaveStorage` implementation; S28 runs it against the Windows one.
  - S34.2 Two tabs writing one slot: exactly one succeeds and the other is told.
  - S34.3 A damaged, foreign and unreadable-version envelope each report their cause and leave the bytes unchanged.
  - S34.4 A failed write blocks further commands until a retry succeeds.
  - S34.5 A restored game is byte-identical in `serialize()` to the saved one.
  - S34.6 Week-52 envelope sizes are recorded and the limits set from them.
  - S34.7 CL5, CL8, CL9 and CL10 each name a test.
Out of scope: cloud sync, profiles.
