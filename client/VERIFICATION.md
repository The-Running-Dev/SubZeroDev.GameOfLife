# Browser and Windows verification (S27.3, S28.1, S35)

Items are those of `design/40-initial-release.md` §7. This says what was checked; it accepts nothing.

**Checked:** commit `5c37197`, engine `a2eaeb4`, a development pin on GameEngine PR 842 which is **not merged**, CI run
[52386243114](https://github.com/The-Running-Dev/SubZeroDev.GameOfLife/actions/runs/52386243114). The measurements
below are from commit `b1d1b6c` and were not taken again.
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
| Save exported here and loaded on Windows | Passed, without the file dialogs | CL4 |
| Conflict and damaged save | Passed | second tab, damaged record and backup cases in `e2e/game.spec.ts` |
| Failed write | Passed | `e2e/game.spec.ts` makes IndexedDB refuse the write: the player is told, the previous save is unchanged, nothing else is accepted, and a retry saves |
| Load time, command time, save size | Recorded | see *Measurements* |
| §7 check 8: a full game played **by hand**, with screenshots | **Not run** | automated play is not this |

## Windows

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | Builds and launches | Passed | `windows` job |
| 2 | Loads its bundled client, no development server | Passed | same; the page is `https://fastlane.local` |
| 3 | A new game starts and can be played | Passed | a whole won year, 378 actions |
| 4 | Save, close and reopen | Passed | the process is killed and started again |
| 5 | The reopened game is byte-identical | Passed | the stored slot is unchanged after Continue; state equality with the web client is item 7 |
| 6 | Damaged, unsupported and interrupted-write cases | Passed | `e2e-windows/host.spec.ts`; `host/tests` (each write step, two processes) |
| 7 | Same seed and actions match the web client; saves load both ways | Passed | CL4 |
| 8 | Plays with networking off | **Unverified** with the adapter off | passes with the page set offline over remote debugging |
| 9 | Outside navigation and requests blocked; bad bridge messages refused | Passed | CL11 |

Also unverified, each with its steps and evidence in [`host/README.md`](../host/README.md#acceptance-by-hand):
the native export and import dialogs, and developer-tools keys and right-click in a release build. So Windows
acceptance is **not complete**.

## Measurements

| Measure | Browser (Linux CI) | Windows CI |
|---|---|---|
| Largest save seen | 46,692 characters (limit 2 Mi, about 45 times that) | 41,832 (won year) |
| Slowest single action | 262 ms | 236 ms |
| Reload and open a saved game | 107–215 ms | not recorded |
| Write a finished year's save, 20 writes | median ≤ 1 ms, worst 15 ms | median 10 ms, worst 21 ms |

Screenshots from the Windows job are in its `windows-acceptance` artifact; the browser
job keeps its own as `browser-acceptance`.

## First independent pass, client findings

C-1 to C-4 and criteria O2, O5, O6, O8, O17, O21, O28, O30 have browser tests in `e2e/findings.spec.ts` or
`e2e/full-game.spec.ts`. O37 is held by a source check in `test/boundaries.test.ts`, not a browser test; values such
as career tiers and qualification levels are still worded from their identifiers. Event choices show time, money
and chance only, and a loss caused by an event does not name the event.
