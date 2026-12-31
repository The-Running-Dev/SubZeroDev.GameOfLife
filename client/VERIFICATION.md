# Browser and Windows verification (S27.3, S28.1, S35)

Items are those of `design/40-initial-release.md` §7. This says what was checked; it accepts nothing.

| | |
|---|---|
| Tested code | `60bb13b` (GameOfLife PR 163, with `main` `a9ad716`, which has PR 165) |
| Engine | `0e7e88d` (GameEngine `main`, PR 844 merged) |
| CI runs | [52545708169](https://github.com/The-Running-Dev/SubZeroDev.GameOfLife/actions/runs/52545708169) (web and Windows), [52545708852](https://github.com/The-Running-Dev/SubZeroDev.GameOfLife/actions/runs/52545708852) (content: 276 tests, `content/` matching the sources) |
| Results | Web: 84 unit tests and 111 browser tests passed, 9 skipped (phone copies of keyboard and desktop-only tests). Windows: 58 host tests and 25 application tests passed |

A later commit that changes only this report does not change what was tested.

Browser tests run in Chromium on Linux at a desktop and a phone (390 px) viewport. Windows tests run the built
application on a GitHub Windows runner, driven over remote debugging. Nothing below was done by a person.

## Browser

| Item | Result | Evidence |
|---|---|---|
| A complete winning game and a losing one | Passed | `e2e/full-game.spec.ts`: two wins (food service, clerical), a loss at week 52, an eviction, clicked through both viewports. The games are found by a script and replayed |
| Every pending event and choice flow | Passed | `test/record.test.ts` fails if a choice is never reached; the reached games are clicked through |
| Save, reload and replay | Passed | `e2e/game.spec.ts` (reload); `test/session.test.ts` (history replayed from seed and log) |
| Phone and desktop viewport | Passed | both Playwright projects |
| Keyboard only | Passed | a won year by Tab and Enter (`e2e/full-game.spec.ts`, desktop) |
| Visible focus | Passed | `e2e/game.spec.ts` tabs through the title, the week with every section open and the end-week dialog, and requires an outline on each control (desktop). Other dialogs are not walked |
| Named controls and accessibility scan | Passed | axe, no serious or critical finding, on the screens `e2e/game.spec.ts` scans |
| Save exported here and loaded on Windows | Passed | CL4; `e2e-windows/host.spec.ts` imports a web export through the native open dialog |
| Native export and import dialogs, saving and cancelling | Passed on the CI Windows runner, not on a physical PC | `e2e-windows/host.spec.ts` |
| Conflict and damaged save | Passed | second tab, damaged record and backup cases in `e2e/game.spec.ts` |
| A slot deleted and re-created, or spoiled, under an open game | Passed | the shared storage suite, `test/session.test.ts`, `e2e/game.spec.ts` |
| A deletion confirmed after the save changed | Passed | `e2e/game.spec.ts`: nothing is removed and the list is redrawn |
| Leaving with unsaved progress | Passed | `test/session.test.ts`; `e2e/game.spec.ts` (menu, reload of the other window's game, the close warning's event) |
| Failed write | Passed | `e2e/game.spec.ts` makes IndexedDB refuse the write: the player is told, the previous save is unchanged, nothing else is accepted, and a retry saves |
| Load time, command time, save size | Recorded | see *Measurements* |
| §7 check 8: a full game played **by hand**, with screenshots | **Not run** | automated play is not this |

## Windows

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | Builds and launches | Passed | `windows` job |
| 2 | Loads its bundled client, no development server | Passed | same; the page is `https://fastlane.local` |
| 3 | A new game starts and can be played | Passed | a whole won year, 387 actions |
| 4 | Save, close and reopen | Passed | the process is killed and started again |
| 5 | The reopened game is byte-identical | Passed | the stored slot is unchanged after Continue; state equality with the web client is item 7 |
| 6 | Damaged, unsupported and interrupted-write cases | Passed | `e2e-windows/host.spec.ts`; `host/tests` (each write step, two processes) |
| 7 | Same seed and actions match the web client; saves load both ways | Passed | CL4 |
| 8 | Plays with networking off | **Unverified** with the adapter off | passes with the page set offline over remote debugging |
| 9 | Outside navigation and requests blocked; bad bridge messages refused | Passed | CL11 |
| — | Two app instances on one save folder; a file changed on disk | Passed | `e2e-windows/host.spec.ts` |
| — | A locked file and an unreadable entry: other saves and New game still work | Passed | `e2e-windows/host.spec.ts`; access denied by permissions was not set up on Windows |
| — | Closing the window with unsaved progress: No keeps it open, Yes closes it | Passed, pressed by the test | `e2e-windows/host.spec.ts` sends the dialog the message a click sends; no person clicked |

## Thefts, mugging and the microwave

Each case starts from a save and is played in the browser (`e2e/thefts.spec.ts`, `e2e/findings.spec.ts`) and in
the Windows application (`e2e-windows/host.spec.ts`). The theft cases must end in exactly the state the engine
reaches by the same steps, so the two clients agree with each other and with what is stored.

| Case | Save | Shown before choosing |
|---|---|---|
| Theft reported and written off, with enough to recover | real campaign | what comes back, or that nothing does |
| Theft under $8, reported: nothing comes back | real campaign | $2.00 taken, nothing offered back |
| Mugging gone after, recovered and lost | real campaign | $30.00 taken, $30.00 back if it works |
| Theft as the last week ends: taken before the goals are judged | real campaign | no response: the game is over |
| Two pickpockets waiting at once, answered differently | **altered** (below) | $20.00 and $12.00, each on its own card |
| Microwave fixed and put up with | real campaign | the stress each choice costs |

An outstanding response is carried across a page reload, and in Windows across a killed process, both before and
after it is answered. "Go after them" and "Let them keep it" are the mugging choices; their ids are unchanged
(`run-away`, `hand-over-wallet`).

The published campaign cannot make two pickpockets wait at once: nothing schedules one and the cooldown outlasts
a week. That case uses a save altered to hold two already due, so it shows the engine and screens handle it, not
that a player can meet it.

## Borrowing and chances

| Check | Result | Evidence |
|---|---|---|
| The campaign with its borrowing rule and job changes validates and loads | Passed | `src/campaigns` tests; `check:clean` |
| Limit, amount available, counted pay and debt are shown as the engine states them | Passed, browser and Windows | `e2e/borrowing.spec.ts`, `e2e-windows/host.spec.ts`; the client calculates none of them |
| One cent over is refused; all of it is lent; the owed state matches the engine's | Passed, browser and Windows | same, on a save recorded by `test/borrowing.test.ts` |
| Nothing is lent four weeks after the last wage | Passed, browser and Windows | same |
| Repayment restores room; wage history, expiry and interest | Passed, content tests | `src/campaigns/stable-life.borrowing.test.ts`; the replayed years also click repay |
| A chance that may still change is shown "as things stand", on the option and the plan | Passed, browser and Windows | the mugging cases, and a job application (`e2e/application.spec.ts`) on a save **altered** to hold the cooking skill, which no scripted game reaches |
| A planned purchase is named wherever it is offered | Passed | `e2e/findings.spec.ts` |

## Largest save and typed amounts

A save is at most 2,097,152 characters. Sizes near the limit are made with a long seed through the engine's own
session layer (`test/limits.test.ts`).

| Check | Result | Evidence |
|---|---|---|
| One character under the limit and exactly at it are written and load again; one over is refused | Passed | `test/limits.test.ts` |
| No storage writes a save over the limit, and a refused write leaves the save and its backup | Passed, memory, IndexedDB and the Windows bridge | `test/storage-suite.ts`, with a save made of quotes and backslashes |
| The host takes a request at the limit however much escaping grows it, and refuses one character more | Passed | `host/tests` |
| A step that would not fit is refused; the last save stays, and can be exported, copied and reopened | Passed, browser and Windows | `test/limits.test.ts`, `e2e/limit.spec.ts`, `e2e-windows/host.spec.ts` |
| The screen warns from nine tenths of the limit | Passed, browser and Windows | same |
| A seed over 200 characters is refused, not cut; an oversized file is refused | Passed, browser | `e2e/limit.spec.ts` |
| Amounts are read to the cent; a fraction of a cent is refused, not rounded | Passed | `test/amounts.test.ts` |
| Less than a dollar of credit, and borrowing and repaying in odd cents, end in the engine's state | Passed, browser and Windows | `e2e/cents.ts` |

Only borrowing and repayment are reachable in this campaign. A full 52-week game reaches about a fortieth of
the limit. Once at it, smaller plan changes may still fit and are saved; ending the week may not.

## Save compatibility and replay

| Check | Result | Evidence |
|---|---|---|
| Saves made by the previous build (engine `7ab8020`, commit `c2c543d`) load here unchanged | Passed | `test/previous-build.test.ts`, on recorded saves: a 20-week game and one owing more than the new limit |
| Five more weeks from such a save reach the previous build's state | Passed | same; equal apart from the new pay record |
| A 0.1.0 save loads into a new slot, the original stays, no history is offered | Passed | `test/cases.test.ts`, `src/campaigns/stable-life.migration.test.ts`, `stable-life.history.test.ts` |
| A save too old to migrate is refused and left alone | Passed | `test/cases.test.ts` |
| The same seed and actions reach the same state; a save continues identically | Passed | `test/session.test.ts`, `src/campaigns/stable-life.playthrough.test.ts` |
| A week charges the time and money the plan showed, over three played years | Passed | `src/campaigns/stable-life.charged.test.ts` (§7 check 3) |
| A failed maintenance check charges what was shown and leaves the clock | Passed | same file, case P4, on a fixture: the published campaign checks no maintenance |

## Left for a person

Exact steps and the evidence to keep are in [`host/README.md`](../host/README.md#acceptance-by-hand).

1. A complete game played by hand, with screenshots (§7 check 8).
2. Playing with the network adapter off.
3. Developer tools blocked in a release build (keys and right-click).

Windows acceptance is **not complete** until these are recorded.

## Events that arrive in the last week

The flu, the dentist, the boiler, the friend's favour and the fridge take their harm as they fire, so it stands
in the last week (the owner's decision). Other choice events, such as overtime, are never answered there and do
nothing. Stress, and the flu's extra energy from powering through, come with the answer.

**Report and choices (PR 166), tested at `ea9e07e`.** CI runs
[52602994488](https://github.com/The-Running-Dev/SubZeroDev.GameOfLife/actions/runs/52602994488) (web: 100 unit and
121 browser tests passed, 9 skipped; Windows: 58 host and 26 application tests passed) and
[52602995180](https://github.com/The-Running-Dev/SubZeroDev.GameOfLife/actions/runs/52602995180) (content: 326 tests,
`content/` matching the sources). Only this PR's results are in this paragraph; the tables above are PR 163's.

| Item | Result | Evidence |
|---|---|---|
| The week's report names each of the five events and what it costs, in a normal week, in the last week and when it ends the game | Passed, engine | `src/campaigns/stable-life.harm.test.ts` |
| A save from before names the event it owed, and one that arrives afterwards | Passed, engine through the client, browser and Windows (the fridge, then the boiler) | `test/harm.test.ts`, `e2e/harm.spec.ts`, `e2e-windows/host.spec.ts` |
| Both answers to the friend's favour say what they do to Priya | Passed, browser | `e2e/harm.spec.ts` |

Not checked: a person playing it; the last-week and game-ending reports on screen, which use the same dialog as
any week's report.

## Borrowing on an older save

A save made before the limit existed has no record of pay, so it can borrow nothing until wages are paid
again. This is the engine's documented behaviour (its contract §7.17).

## Display limits

O37 (words from keys) is held by source checks in `test/boundaries.test.ts`, not a browser test. A value with no
words of its own is still worded from its identifier. A loss caused by an event is shown on the event's card and
in the week's report; the report line does not name the event.

## Measurements

| Measure | Browser (Linux CI) | Windows CI |
|---|---|---|
| Largest save seen in play | 46,216 characters (limit 2 Mi, about 45 times that) | 42,735 (won year) |
| Slowest single action in play | 409 ms | 1,333 ms |
| Reload and open a saved game | 123–238 ms | not recorded |
| Write a finished year's save, 20 writes | median ≤ 2 ms, worst 7 ms | median 17 ms, worst 22 ms |
| A step on a save at the limit | 421–509 ms | 548–613 ms |

Screenshots from the Windows job are in its `windows-acceptance` artifact; the browser
job keeps its own as `browser-acceptance`.
