# Windows host

A WPF and WebView2 window around the built web client. It stores saves and opens the two file dialogs;
it holds no game logic. Needs .NET 10 and, at run time, the WebView2 runtime.

```powershell
npm run setup                                  # repository root: builds the engine
npm --prefix client ci
npm --prefix client run build
dotnet test host/tests/FastLane.Host.Core.Tests
dotnet build host/src/FastLane.Host -c Release
```

Saves are in `%LOCALAPPDATA%\LifeInTheFastLane\saves`. Only a `-p:TestBuild=true` build allows developer
tools, remote debugging and the `FASTLANE_DATA_DIR` and `FASTLANE_WEBVIEW_DIR` (browser profile) overrides.
There is no installer or updater.

While the page reports an unsaved change, closing the window asks first, with No as the default. A crashed
or killed process cannot be protected, and a Windows sign-out or shutdown may not wait for the answer.

A save file that cannot be opened (held by another program, or access denied) is listed as inaccessible
and is not written or removed. Removing a damaged slot moves it into `saves\quarantine`.

## Acceptance by hand

The `windows` job in `.github/workflows/client.yml` automates the rest. These need a person, and are
**unverified** until someone records them. Use a release build (no `TestBuild`).

| Check | Steps | Evidence |
|---|---|---|
| Truly offline | Turn the network adapter off, launch, play a week, close, reopen, Continue | Screenshot with the adapter off and week 2 |
| Export dialog | Export, choose a folder, open the file in the web client with "Import a save" | The file, and a screenshot of the imported game |
| Import dialog | Export from the web client, "Import a save" in the app | Screenshot of the imported game |
| Close with unsaved progress | Hold the slot's `.lock` file open in another program, make a move, close the window; answer No, then close again and answer Yes | Screenshot of the question and of the app still open |
| Release developer tools | Press F12 and Ctrl+Shift+I; right-click (CI checks only that no debug port opens) | Screenshot showing nothing opened |
