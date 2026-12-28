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
