# Rival win rates and the race for the apartment

`npm run balance:rival` with `BALANCE=all` set plays the four Classic campaigns with a scripted
player, 120 games per campaign and seed set (`rival-a`, `rival-b`). The script and what each
column counts are in `tools/balance/rival.balance.ts`.

- `results-d5f1cf3-rent219.txt`: the current engine pin, the apartment at $219 a week in Classic.
- `results-2c9dc12-rent219.txt`: engine 2c9dc12. Every count it holds is the same on d5f1cf3.
- `results-ddb6204-rent219.txt`: engine ddb6204, the apartment at $219 a week in Classic.
- `results-ddb6204-rent260.txt`: the same engine with Stable Life's $260, for comparison.
