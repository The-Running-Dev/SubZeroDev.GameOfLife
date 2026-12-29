# Game client

One TypeScript and Vite web app, served to browsers as static files and bundled into the Windows host
(`../host/`). It runs the engine in the page over `../content/stable-life.json` and holds no game rules.

| Command (in `client/`) | Does |
|---|---|
| `npm ci` | Install. Run `npm run setup` at the repository root first, which builds the engine |
| `npm run dev` | Local development server |
| `npm run build` | Static files in `dist/` |
| `npm test` | Save and session tests |
| `npm run test:e2e` | Browser tests at desktop and phone sizes, with an accessibility scan |
| `npm run test:windows` | Windows acceptance; needs Windows and `FASTLANE_EXE` |

`src/platform/` has no game specifics (session, save storage, host bridge), so it can be extracted if a
second game needs it. `src/ui/` is this game's presentation.

## Saves that change or cannot be written

A write or a deletion names exactly what was read, so a slot that was changed, re-created or damaged since
is left alone. While the open game is not saved, leaving it asks first, and closing the tab or the window
warns as far as the platform allows. A save that cannot be read is listed as such and never written.

## Damaged saves

A damaged slot is never rewritten. It is reported on the title screen across restarts, its backup (the
previous envelope) loads into a new slot, and removing it moves its contents to a quarantine that nothing
deletes (an IndexedDB store in a browser, `saves/quarantine/` on Windows).

## Save size

Measured 2026-12-28 on engine e04e9c8 and unchanged on 3a990ab, whole years clicked through in Chromium: the largest envelope was
46,692 characters (a year of 411 actions that tries everything), a won year was 42,273 at most across both career paths, a year lost at week 52 was 40,011, and the slowest single
action, including the save, took under 300 ms. The limit is 2 Mi characters, about 45 times the largest,
because the action log also grows each time a plan is changed. The host enforces the same number.

Nothing over the limit is written, so whatever is saved can be loaded. A step that would take the save past
it is not taken: the game stays at its last save, which can still be exported, copied and reopened. The
screen warns from nine tenths of the limit. A game stops at week 52 and a full one uses about a fortieth
of the limit, so reaching it takes many thousands of plan changes. A new game's seed is at most 200
characters; a longer one is refused, not cut. Windows
write time for a won year was 12 ms median and 36 ms at worst in CI on 2026-12-29.
