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
There is no updater: a newer version is installed by running its installer.

While the page reports an unsaved change, closing the window asks first, with No as the default. A crashed
or killed process cannot be protected, and a Windows sign-out or shutdown may not wait for the answer.

A save file that cannot be opened (held by another program, or access denied) is listed as inaccessible
and is not written or removed. Removing a damaged slot moves it into `saves\quarantine`.

## Installers

`host/installer/Build-Installer.ps1` builds the three packages for one version and checks their contents. It
needs PowerShell 7, the tools above and a checkout of
[SubZeroDev.Automation](https://github.com/The-Running-Dev/SubZeroDev.Automation) at the commit
`.github/workflows/installer.yml` pins. That workflow builds them on every pull request, offers them as
downloads, and installs, plays, upgrades and uninstalls each one on a throwaway account with no network.

| File | What it does |
|---|---|
| `…-Setup.exe` | The usual choice. Installs for your own account into `%LOCALAPPDATA%\SubZeroDev.LifeInTheFastLane`, and adds the WebView2 Runtime if it is missing |
| `….msi` | The same, through Windows Installer. It adds WebView2 **only when run with its windows**; a silent `msiexec /qn` install does not |
| `…-Portable.zip` | Unpack and run `Life in the Fast Lane.exe`. Nothing is installed, so WebView2 must already be there. Saves still go to `%LOCALAPPDATA%\LifeInTheFastLane`, not into the unpacked folder |

- **Windows Server** refuses the MSI for a standard user by policy (error 1625). Use `Setup.exe` there.
- **Unsigned.** Windows shows an unknown publisher warning; SmartScreen needs "More info", then "Run anyway".
  `SHA256SUMS` lists each file's hash.
- **WebView2 and offline use.** The game plays offline. Installing offline works when WebView2 is already
  there, as it is on Windows 11. For a disconnected PC without it, install Microsoft's
  [Evergreen Standalone Installer](https://developer.microsoft.com/microsoft-edge/webview2/#download) first.
- **Upgrade** with the same kind of installer you used before. Close the game first: setup stops a running
  copy, and a change that was not saved is lost. Going from MSI to Setup.exe or back is not supported;
  uninstall first.
- **Uninstall** from Settings, Apps. Your saves stay. After a `Setup.exe` install, give it a few seconds before installing again, because it removes the program folder shortly after it closes.
- **Never choose an install folder that is, or contains, `%LOCALAPPDATA%\LifeInTheFastLane`.** Installing and
  uninstalling replace or delete the whole install folder.

### Publishing

Only with the owner's approval. It needs `releases/<version>/` records (`npm run release:check`), release
notes in `docs/release-notes/`, an active tag ruleset that stops `v*` tags being moved or deleted, and the
tag `v<version>` on a commit of `main`. Then run the *Release check* workflow on that tag with the version and
`publish` ticked. The `release` environment must have a required reviewer, which holds the job until the
owner approves it; the job refuses without one.

## Acceptance by hand

The `windows` job in `.github/workflows/client.yml` automates the rest, including both buttons of the close
question (pressed by the test, not clicked by a person). The checks below need a person, and are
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

The native export and import dialogs are not on this list: `client/e2e-windows/host.spec.ts` drives both,
saving and cancelling, on the CI Windows runner. That is not a check on a physical PC.

| Check | Steps | Evidence to keep |
|---|---|---|
| A full game by hand | In the web client, press "New game" and play to the ending: each week plan actions, answer any event, press "End week". Note anything unclear or wrong. Do it with the keyboard only and at 390 px width too. Screenshot the first week, a mid-game week, an event and the ending | The screenshots, the seed if one was typed, and the exported save |
| Truly offline | Close the app. Turn the network adapter off (Settings, Network and internet). Launch, play a week, close, launch again, press "Continue" | Screenshot showing the adapter off and week 2 |
| Installer | On a PC, or a new Windows account, without your own saves: download `installer-candidate` from the pull request's checks, check the hashes, run `Setup.exe`, note the warnings, play, close, reopen and press "Continue". Run it again over itself with a game in progress, then uninstall and look in `%LOCALAPPDATA%\LifeInTheFastLane` | Screenshots of the warnings, the installed version and the save folder after uninstalling |
| WebView2 added by setup | On a Windows image that lacks the runtime, run `Setup.exe` with the network on | Screenshot of the prompt and of the game. **Unverified:** CI machines already have the runtime |
| Developer tools | In the release build press F12 and Ctrl+Shift+I, and right-click the page | Screenshot showing nothing opened |

Saves are in `%LOCALAPPDATA%\LifeInTheFastLane\saves`; rename that folder first to start clean without losing it.
