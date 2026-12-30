# Stress recovery and Sofia's grocery prices: the comparison

`npm run balance` builds each campaign, changes one setting and plays it with a scripted player on
the same seeds (`rate-0` upwards) as the unchanged build. `npm run balance -- --table` prints the
table from `results/` without playing again; `results/BUILD.txt` names the commit and engine.
A full run takes over an hour on four cores. `--quick` plays a fifth of the games into `quick/`.

| Setting | What differs |
|---|---|
| `current` | Nothing: stress falls 2 a week, Sofia's groceries are €55 and €35 |
| `stress-recovery-5` | Stress falls 5 a week. Weights and the warning limit stay as they are now |
| `original-groceries` | Sofia's groceries are €45 and €28 |

The player is a script, not a person. It plans each week's shift, class and rest together. The
strategies are named in `tools/balance/cell.balance.ts`. A warning spell runs from a job's first
warning until the warnings are gone (`cleared`), the job is left, the player is dismissed, or the
game ends with them standing (`open`).

`results/` was played on engine ddb6204 (see `BUILD.txt`). The four sensible 1,000-game runs of
`current` were repeated on 2c9dc12, which changes rivals only, and were identical.
