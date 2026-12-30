# Rival win rates and the housing contest: the measuring script

Not part of any suite. The files are kept as text so that neither the type check nor the tests pick
them up. `results.txt` holds the run behind the S32 figures: engine b165528, 120 games per variant
in each of two seed sets (`rival-a`, `rival-b`).

To repeat it, in a throwaway working copy:

1. Copy `player.ts.txt` over `src/campaigns/stable-life.player.ts`.
2. Copy `measure.ts.txt` to `src/campaigns/zz_lib.ts`.
3. Add `src/campaigns/zz_0.test.ts` to `zz_3.test.ts`, each holding
   `import { measure } from "./zz_lib.js"; measure(N);` with its own `N` from 0 to 3.
4. Run `npx vitest run src/campaigns/zz_`. The lines are appended to `/tmp/con.txt`.

Columns are totals out of 120: `rival` and `player` are wins; `pTook`/`rTook`,
`pEvicted`/`rEvicted`, `pWarned`/`rWarned` and `pLost`/`rLost` count games in which that happened
to the player or the rival. `pRefused` counts games where a home was already taken. `rRefused`
stays 0 unless a temporary line in the engine's planner sets `globalThis.__rRefused`.
