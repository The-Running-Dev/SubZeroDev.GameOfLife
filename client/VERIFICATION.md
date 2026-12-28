# Browser and Windows verification (S27.3, S28.1, S35)

Items are those of `design/40-initial-release.md` §7. This says what was checked; it accepts nothing.

**Checked:** commit `3d0a8f3`, engine `3a990ab` (not yet merged), CI run
[52346955444](https://github.com/The-Running-Dev/SubZeroDev.GameOfLife/actions/runs/52346955444).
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
| Slowest single action | 310 ms | 239 ms |
| Reload and open a saved game | 105–320 ms | not recorded |
| Write a finished year's save, 20 writes | median ≤ 1 ms, worst 9 ms | median 11 ms, worst 35 ms |

Screenshots from the Windows job are in its `windows-acceptance` artifact; from the next run the browser
job keeps its own as `browser-acceptance`.
