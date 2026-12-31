# Text client

`npm run text` (from `client/`) plays the published campaigns in a terminal. `help` lists the
commands. It follows `docs/docs/games/05-text-client.md`, which was written against an engine
interface that no longer exists. It drives the engine's session layer through the same
`GameSessions` as the screens, so its saves are the screens' saves.

| 05 names | Here |
|---|---|
| `createGame` | `new <campaign> [seed]` → `createSession` |
| `getTurnContext`, `getPlayerView` | `getScene` (the player view) and `getStrings` |
| `addAction` | `submitAction("plan.add")` |
| `removeAction` | `submitAction("plan.remove")` |
| `createActionPlan` | `submitAction("plan.clear")` |
| `replaceAction`, `reorderActions` | none; `move` removes and adds again |
| `previewPlan`, `validateAction` | `view.planning`, which every read carries |
| `validateActionPlan`, `executeActionPlan`, `endWeek` | `submitAction("end_week")` |
| `respondToEvent` | `respond` → `plan.add` of `respond_to_event` |
| `serialize`, `deserialize`, `migrate` | `saveGame` and `loadGame`, which migrates |

Commands that differ from 05 §4: `move <n> <m>` is plan order, so moving home is `relocate <home>`;
`drop <course>` leaves a course, so `withdraw <amount>` is savings only; added are `search`,
`overtime`, `negotiate`, `borrow`, `invest`, `maintain`, `repair`, `sell`, `remove <n>`,
`campaigns`, `jobs`, `courses`, `work-standing` and `rival`.
