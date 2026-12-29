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

The `windows` job in `.github/workflows/client.yml` automates the rest, including both buttons of the close
question (pressed by the test, not clicked by a person). The four checks below need a person, and are
**unverified** until someone records them.

Build a release copy of the commit being accepted on a Windows PC with Git, Node 24, .NET 10 and the WebView2
runtime. In PowerShell:

```powershell
git clone --recurse-submodules https://github.com/The-Running-Dev/SubZeroDev.GameOfLife.git
cd SubZeroDev.GameOfLife
git checkout <commit>
git submodule update --init --recursive
npm run setup
npm ci
npm --prefix client ci
npm --prefix client run build
dotnet build host/src/FastLane.Host -c Release
.\host\src\FastLane.Host\bin\Release\net10.0-windows\LifeInTheFastLane.exe
```

For the web client, in a second window: `npm --prefix client run preview`, then open <http://localhost:4173>.

| Check | Steps | Evidence to keep |
|---|---|---|
| A full game by hand | In the web client, press "New game" and play to the ending: each week plan actions, answer any event, press "End week". Note anything unclear or wrong. Do it with the keyboard only and at 390 px width too. Screenshot the first week, a mid-game week, an event and the ending | The screenshots, the seed if one was typed, and the exported save |
| Export dialog | In the app press "Export", choose a folder and save. In the web client press "Import a save" and pick that file. Then repeat in the app and press Cancel | Screenshot of the dialog and of the same week in the web client |
| Import dialog | In the web client press "Export". In the app go to the title screen, press "Import a save" and pick that file. Then repeat and press Cancel | Screenshot of the dialog and of the imported game |
| Truly offline | Close the app. Turn the network adapter off (Settings, Network and internet). Launch, play a week, close, launch again, press "Continue" | Screenshot showing the adapter off and week 2 |
| Developer tools | In the release build press F12 and Ctrl+Shift+I, and right-click the page | Screenshot showing nothing opened |

Saves are in `%LOCALAPPDATA%\LifeInTheFastLane\saves`; rename that folder first to start clean without losing it.
