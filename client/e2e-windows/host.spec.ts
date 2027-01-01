/**
 * Windows acceptance (design/40-initial-release.md §7), against the built application on real
 * Windows. Set FASTLANE_EXE to a host built with `-p:TestBuild=true`.
 * Not covered here, and left to a person: a machine with its network adapter off.
 */
import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { suiteScript } from "../e2e/bundle.js";
import { replay, type Recorded } from "../e2e/replay.js";
import type { Borrowing } from "../e2e/borrowing.js";
import { oddCents } from "../e2e/cents.js";
import { playParity } from "../e2e/parity.js";
import { comparable as savedBytes } from "../test/parity.js";
import { fill, planned, type Limit } from "../e2e/limit.js";
import { CASES, money, type Recorded as TheftCases, type Twins } from "../e2e/thefts.js";

const exe = process.env["FASTLANE_EXE"];
test.skip(process.platform !== "win32" || !exe, "needs Windows and FASTLANE_EXE");

const PORT = 9333;
let app: ChildProcess | undefined;
let browser: Browser | undefined;

/** These tests read the text screens; the pixel looks have a test of their own below. */
const textScreens = (page: Page): Promise<void> => page.evaluate(() => localStorage.setItem("goose.ui.skin.v1", "standard"));

async function launch(data: string): Promise<Page> {
  const started = await start(data, PORT);
  app = started.process;
  browser = started.browser;
  return started.page;
}

async function start(data: string, port: number, env: Record<string, string> = {}, text = true): Promise<{ process: ChildProcess; browser: Browser; page: Page }> {
  const app = spawn(exe!, [], {
    env: { ...process.env, FASTLANE_DATA_DIR: data, FASTLANE_DEBUG_PORT: String(port), ...env },
    stdio: "ignore",
  });
  let browser: Browser | undefined;
  try {
    await expect(async () => {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    }).toPass({ timeout: 45_000 });
  } catch (error) {
    const log = await readFile(path.join(data, "startup.log"), "utf8").catch(() => "(no startup.log)");
    throw new Error(`The app never opened its debug port. Exit code: ${app.exitCode}.\n${log}`, { cause: error });
  }
  let page: Page | undefined;
  await expect(async () => {
    page = browser!.contexts()[0]!.pages().find((p) => p.url().startsWith("https://fastlane.local/"));
    expect(page).toBeDefined();
  }).toPass({ timeout: 30_000 });
  await expect(page!.getByRole("heading", { name: "Goose in the Bus Lane" })).toBeVisible();
  if (text) await textScreens(page!);
  return { process: app, browser: browser!, page: page! };
}

/** Kills the process outright: the harshest way a session can end. */
async function kill(): Promise<void> {
  await browser?.close().catch(() => undefined);
  if (app && app.exitCode === null) {
    const gone = new Promise((resolve) => app!.once("exit", resolve));
    spawn("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "ignore" });
    await gone;
  }
  app = undefined;
  // The WebView2 browser process outlives the app by a moment and still holds the port and the
  // profile. Starting again before it is gone fails with "the requested resource is in use".
  await expect.poll(() => browserProcesses(PORT), { timeout: 30_000 }).toBe(0);
}

/** How many WebView2 processes were started with this debug port. */
async function browserProcesses(port: number): Promise<number> {
  const query = `@(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object CommandLine -like '*--remote-debugging-port=${port}*').Count`;
  const { stdout } = await promisify(execFile)("powershell", ["-NoProfile", "-Command", query]);
  return Number(stdout.trim());
}

test.afterEach(kill);

interface Slot {
  slotId: string;
  generation: number;
  current: string;
}

async function slots(data: string): Promise<Slot[]> {
  const folder = path.join(data, "saves");
  const names = (await readdir(folder)).filter((name) => name.startsWith("auto-") && name.endsWith(".json"));
  return Promise.all(names.map(async (name) => JSON.parse(await readFile(path.join(folder, name), "utf8")) as Slot));
}

/** The same choices in either client. */
async function play(page: Page): Promise<void> {
  await page.getByText("Game seed (optional)").click();
  await page.getByRole("textbox").fill("parity-1");
  await page.getByRole("button", { name: "New game" }).click();
  const where = page.getByRole("region", { name: "Where to go" });
  const week = page.getByRole("region", { name: "This week" });
  await where.getByRole("button", { name: /^Market/ }).click();
  await expect(week).toContainText("Travel to Market");
  await week.getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();
  await where.getByRole("button", { name: /^Home/ }).click();
  await expect(week).toContainText("Travel to Home");
}

/** Game state without the random game id. */
const comparable = (envelope: string): string =>
  JSON.stringify(JSON.parse(envelope).state).replace(/"gameId":"[^"]+"/, '"gameId":"x"');

const scratch = () => mkdtemp(path.join(tmpdir(), "fastlane-"));

test("plays offline, survives being killed and resumes the exact game", async () => {
  const data = await scratch();
  let page = await launch(data);
  await page.context().setOffline(true);
  await play(page);
  await page.screenshot({ path: "test-results/windows-game.png" });
  const [saved] = await slots(data);
  await kill();

  // An interrupted write leaves a temporary file behind; it must be ignored.
  await writeFile(path.join(data, "saves", `${saved!.slotId}.0.tmp`), "{ half a sa");
  page = await launch(data);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("region", { name: "This week" })).toContainText("Travel to Home");
  expect((await slots(data))[0]).toEqual(saved);
});

test("CL4: matches the web client and loads its save, both ways", async () => {
  const web = await chromium.launch();
  const webPage = await web.newPage();
  await webPage.goto("http://localhost:4173");
  await textScreens(webPage);
  await play(webPage);
  const download = webPage.waitForEvent("download");
  await webPage.getByRole("button", { name: "Export" }).click();
  const fromWeb = await readFile(await (await download).path(), "utf8");

  const data = await scratch();
  let page = await launch(data);
  await play(page);
  const [windows] = await slots(data);
  expect(comparable(windows!.current)).toBe(comparable(fromWeb));
  await kill();

  // Web to Windows: the exported envelope, placed where an import would put it.
  const other = await scratch();
  page = await launch(other);
  await kill();
  const record = { slotFormat: 1, slotId: "auto-imported", generation: 1, current: fromWeb, savedAt: new Date().toISOString() };
  await writeFile(path.join(other, "saves", "auto-imported.json"), JSON.stringify(record));
  page = await launch(other);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("region", { name: "This week" })).toContainText("Travel to Home");

  // Windows to web: import the file the application wrote.
  const target = await (await web.newContext()).newPage();
  await target.goto("http://localhost:4173");
  await textScreens(target);
  const chooser = target.waitForEvent("filechooser");
  await target.getByRole("button", { name: "Import a save" }).click();
  await (await chooser).setFiles({ name: "save.json", mimeType: "application/json", buffer: Buffer.from(windows!.current) });
  await expect(target.getByRole("region", { name: "This week" })).toContainText("Travel to Home");
  await web.close();
});

/** Answers the native file dialog the application is showing: a path typed and accepted, or cancelled. */
function fileDialog(answer: "Accept" | "Cancel", file?: string, screenshot?: string): Promise<void> {
  const script = fileURLToPath(new URL("./file-dialog.ps1", import.meta.url));
  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-ProcessId", String(app!.pid), "-Answer", answer,
    ...(file ? ["-Path", file] : []), ...(screenshot ? ["-Screenshot", path.resolve(screenshot)] : [])];
  return promisify(execFile)("powershell", args).then(() => undefined, (error: Error & { stdout?: string }) => {
    throw new Error(`${answer} in the file dialog: ${error.stdout || error.message}`);
  });
}

test("exports through the native save dialog, and cancelling writes nothing", async () => {
  test.setTimeout(150_000);
  const data = await scratch();
  const page = await launch(data);
  await play(page);
  const folder = await scratch();
  const file = path.join(folder, "exported.json");

  await page.getByRole("button", { name: "Export" }).click();
  await fileDialog("Cancel");
  expect(await readdir(folder)).toEqual([]);

  await mkdir("test-results", { recursive: true });
  await page.getByRole("button", { name: "Export" }).click();
  await fileDialog("Accept", file, "test-results/windows-save-dialog.png");
  const [slot] = await slots(data);
  await expect.poll(() => readFile(file, "utf8").then(comparable, () => "")).toBe(comparable(slot!.current));
});

test("imports through the native open dialog a file the web client exported, and cancelling changes nothing", async () => {
  test.setTimeout(150_000);
  const web = await chromium.launch();
  const webPage = await web.newPage();
  await webPage.goto("http://localhost:4173");
  await textScreens(webPage);
  await play(webPage);
  const download = webPage.waitForEvent("download");
  await webPage.getByRole("button", { name: "Export" }).click();
  const file = path.join(await scratch(), "from-web.json");
  await (await download).saveAs(file);
  await web.close();

  const data = await scratch();
  const page = await launch(data);
  const title = page.getByRole("button", { name: "Import a save" });
  await title.click();
  await fileDialog("Cancel");
  await expect(title).toBeVisible();
  expect(await readdir(path.join(data, "saves")).catch(() => [])).toEqual([]);

  await mkdir("test-results", { recursive: true });
  await title.click();
  await fileDialog("Accept", file, "test-results/windows-open-dialog.png");
  await expect(page.getByRole("region", { name: "This week" })).toContainText("Travel to Home");
  const [slot] = await slots(data);
  expect(comparable(slot!.current)).toBe(comparable(await readFile(file, "utf8")));
});

test("reports a damaged save and recovers from the backup file", async () => {
  const data = await scratch();
  let page = await launch(data);
  await play(page);
  const [saved] = await slots(data);
  await kill();
  const main = path.join(data, "saves", `${saved!.slotId}.json`);
  await writeFile(main, "{ torn");

  page = await launch(data);
  await page.getByRole("button", { name: "Continue" }).click();
  // Said out loud: the backup is loaded into a new slot and the damaged file is left alone.
  await expect(page.getByRole("dialog")).toContainText("Loaded from the backup");
  await page.getByRole("dialog").getByRole("button", { name: "Carry on" }).click();
  await expect(page.getByRole("region", { name: "This week" })).toContainText("Nothing planned yet.");
  expect(await readFile(main, "utf8")).toBe("{ torn");
});

test("CL11: blocks outside requests, navigation and windows, and refuses bad bridge messages", async () => {
  const data = await scratch();
  const page = await launch(data);

  // The page's own policy would stop the request first, so it is switched off to reach the host's.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.setBypassCSP", { enabled: true });
  await page.reload();
  const refused = page.waitForResponse("https://example.com/");
  await page.evaluate(() => void fetch("https://example.com/", { mode: "no-cors" }).catch(() => undefined));
  expect((await refused).status()).toBe(403);
  await page.evaluate(() => void (location.href = "https://example.com/"));
  await page.waitForTimeout(2000);
  expect(page.url()).toBe("https://fastlane.local/index.html");
  await page.evaluate(() => void window.open("https://example.com/"));
  await page.waitForTimeout(1000);
  expect(browser!.contexts()[0]!.pages()).toHaveLength(1);

  const answers = await page.evaluate(async () => {
    const view = (window as unknown as { chrome: { webview: EventTarget & { postMessage(m: string): void } } }).chrome.webview;
    const ask = (message: string) =>
      new Promise<string>((resolve) => {
        view.addEventListener("message", (e) => resolve((e as MessageEvent<string>).data), { once: true });
        view.postMessage(message);
      });
    return [await ask("garbage"), await ask('{"v":2,"id":"x","op":"read","slotId":"../../secret"}'), await ask('{"v":9,"id":"y","op":"list"}')];
  });
  expect(answers.map((a) => (JSON.parse(a) as { error?: { code: string } }).error?.code)).toEqual([
    "bad_request",
    "bad_request",
    "unsupported_version",
  ]);
});

test("S32: the application reaches the save the engine, text client and MCP reach", async () => {
  test.setTimeout(300_000);
  const data = await scratch();
  const page = await launch(data);
  const expected = await playParity(page);
  const [saved] = await slots(data);
  expect(savedBytes(saved!.current)).toBe(expected);
});

test("Classic in the application: the advantages before the start, then the rival", async () => {
  const page = await launch(await scratch());
  await page.getByLabel("Game", { exact: true }).selectOption("Classic: race a rival");
  await page.getByLabel("Difficulty").selectOption("Hard");
  await page.getByLabel("Rival", { exact: true }).selectOption("Vivian Stahl, Already Early");
  await expect(page.getByText("The rival starts with: Cooking +30, Programming +30, Discipline +30.")).toBeVisible();
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByRole("region", { name: "Rival" })).toContainText("Still in the race, and looking pleased about it.");
});

test("the Bulgaria pack in the application reads in euros", async () => {
  const page = await launch(await scratch());
  await page.getByLabel("Setting").selectOption("Sofia, Bulgaria");
  await page.getByRole("button", { name: "New game" }).click();
  await expect(page.getByRole("region", { name: "This week" })).toContainText("€");
});

test("the pixel looks draw in the application, with their artwork", async () => {
  const page = await launch(await scratch());
  await page.evaluate(() => localStorage.removeItem("goose.ui.skin.v1"));
  await page.getByRole("button", { name: "New game" }).click();
  for (const look of ["Classic VGA", "Modern Retro"]) {
    if (look !== "Classic VGA") {
      await page.getByRole("button", { name: "Menu" }).click();
      await page.getByRole("combobox", { name: "Look" }).selectOption({ label: look });
    }
    const art = page.locator("[data-skin] .mr-board image").first();
    await expect(art).toBeAttached();
    // The application serves the pictures itself, under its own content policy.
    const loaded = await art.evaluate(async (element) => (await fetch(element.getAttribute("href")!)).ok);
    expect(loaded).toBe(true);
    await page.screenshot({ path: test.info().outputPath(`${look}.png`) });
  }
});

test("the chosen look is still there after the application is closed and started again", async () => {
  const data = await scratch();
  const page = await launch(data);
  await page.evaluate(() => localStorage.removeItem("goose.ui.skin.v1"));
  await page.getByRole("button", { name: "New game" }).click();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("combobox", { name: "Look" }).selectOption({ label: "Modern Retro" });
  await expect(page.locator('[data-skin="modern-retro"]')).toBeVisible();

  // Closed as a player closes it, so that the application writes what it keeps.
  await browser?.close().catch(() => undefined);
  const gone = new Promise((resolve) => app!.once("exit", resolve));
  spawn("taskkill", ["/PID", String(app!.pid)], { stdio: "ignore" });
  await gone;
  app = undefined;
  await expect.poll(() => browserProcesses(PORT), { timeout: 30_000 }).toBe(0);

  const again = await start(data, PORT, {}, false);
  app = again.process;
  browser = again.browser;
  await again.page.getByRole("button", { name: "Continue" }).click();
  await expect(again.page.locator('[data-skin="modern-retro"]')).toBeVisible();
});

test("plays a whole won year in the application", async () => {
  test.setTimeout(300_000);
  const games = JSON.parse(await readFile(new URL("../test-data/games.json", import.meta.url), "utf8")) as Recorded[];
  const game = games.find((g) => g.name === "won")!;
  const data = await scratch();
  const page = await launch(data);
  await page.getByText("Game seed (optional)").click();
  await page.getByRole("textbox").fill(game.seed);
  await page.getByRole("button", { name: "New game" }).click();

  const worst = await replay(page, game);

  await expect(page.getByRole("heading", { name: "You made it. A goose looks over your papers, finds nothing wrong, and is visibly annoyed." })).toBeVisible();
  const [saved] = await slots(data);
  expect({ ...(JSON.parse(saved!.current) as { state: object }).state, gameId: "x" }).toEqual(JSON.parse(game.state));
  console.log(`windows write: ${JSON.stringify(await page.evaluate(await suiteScript(`suite.timeWrites(new suite.Bridge(suite.windowsTransport()), ${JSON.stringify(saved!.current)})`)))}`);
  console.log(`windows won: ${game.actions.length} actions, envelope ${saved!.current.length} chars, slowest action ${worst} ms`);
  await page.screenshot({ path: "test-results/windows-won.png", fullPage: true });
});

test("a release build opens no debug port and ignores the data override", async () => {
  const release = process.env["FASTLANE_RELEASE_EXE"];
  test.skip(!release, "needs FASTLANE_RELEASE_EXE");
  const data = await scratch();
  app = spawn(release!, [], {
    env: {
      ...process.env,
      FASTLANE_DATA_DIR: data,
      FASTLANE_DEBUG_PORT: String(PORT),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}`,
    },
    stdio: "ignore",
  });
  const saves = path.join(process.env["LOCALAPPDATA"]!, "GooseInTheBusLane", "saves");
  await expect(async () => void (await readdir(saves))).toPass({ timeout: 45_000 });
  // The test build opens the port well within this, as the other tests show.
  await new Promise((resolve) => setTimeout(resolve, 15_000));

  expect(app.exitCode).toBeNull();
  await expect(chromium.connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 5_000 })).rejects.toThrow();
  expect(await readdir(data)).toEqual([]);
});

test("S34.1: the Windows storage keeps the storage contract", async () => {
  const page = await launch(await scratch());
  expect(await page.evaluate(await suiteScript("suite.storageSuite(new suite.Bridge(suite.windowsTransport()))"))).toEqual([]);
});

test("refuses a save from a version it cannot read, and leaves the file alone", async () => {
  const data = await scratch();
  let page = await launch(data);
  await play(page);
  const [saved] = await slots(data);
  await kill();
  const file = path.join(data, "saves", `${saved!.slotId}.json`);
  const record = JSON.parse(await readFile(file, "utf8")) as { current: string; previous?: string };
  record.current = record.current.replace('"saveFormatVersion":1', '"saveFormatVersion":9');
  delete record.previous;
  await writeFile(file, JSON.stringify(record));
  const before = await readFile(file, "utf8");

  page = await launch(data);
  await expect(page.getByRole("listitem")).toContainText("from a version this build cannot read");
  await expect(page.getByRole("button", { name: "Continue" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New game" })).toBeVisible();
  expect(await readFile(file, "utf8")).toBe(before);
});

/** Holds a file open with no sharing, as a scanner or another program can, until released. */
async function hold(file: string): Promise<() => Promise<void>> {
  const script = `$f=[IO.File]::Open('${file}','OpenOrCreate','ReadWrite','None'); 'held'; [Console]::In.ReadLine() | Out-Null; $f.Dispose()`;
  const holder = spawn("powershell", ["-NoProfile", "-Command", script], { stdio: ["pipe", "pipe", "inherit"] });
  await new Promise<void>((resolve, reject) => {
    holder.once("exit", (code) => reject(new Error(`could not hold the file: ${code}`)));
    holder.stdout.once("data", () => resolve());
  });
  return () =>
    new Promise((resolve) => {
      holder.once("exit", () => resolve());
      holder.stdin.end("\n");
    });
}

test("F5: a locked or unreadable save does not hide the others, and is not replaced", async () => {
  const data = await scratch();
  let page = await launch(data);
  await play(page);
  const [saved] = await slots(data);
  await kill();
  const file = path.join(data, "saves", `${saved!.slotId}.json`);
  const before = await readFile(file, "utf8");
  await mkdir(path.join(data, "saves", "manual-folder.json"));
  const release = await hold(file);
  try {
    page = await launch(data);
    await expect(page.getByRole("listitem").filter({ hasText: "cannot be read right now" })).toHaveCount(2);
    await expect(page.locator('[data-do="delete"]')).toHaveCount(0);
    await page.getByRole("button", { name: "New game" }).click();
    await expect(page.getByRole("heading", { name: "Week 1 of 52" })).toBeVisible();
    expect((await readdir(path.join(data, "saves"))).filter((n) => n.startsWith("auto-") && n.endsWith(".json"))).toHaveLength(2);
  } finally {
    await release();
  }
  expect(await readFile(file, "utf8")).toBe(before);
});

test("F1, F3: two instances on one folder, and bytes changed on disk, never overwrite", async () => {
  const data = await scratch();
  const page = await launch(data);
  await play(page);
  const second = await start(data, PORT + 1, { FASTLANE_WEBVIEW_DIR: await scratch() });
  try {
    await second.page.getByRole("button", { name: "Continue" }).click();
    const where = (p: Page) => p.getByRole("region", { name: "Where to go" });
    await where(second.page).getByRole("button", { name: /^Market/ }).click();
    await expect(second.page.getByRole("region", { name: "This week" })).toContainText("Travel to Market");
    const [theirs] = await slots(data);

    await where(page).getByRole("button", { name: /^Recreation Area/ }).click();
    await expect(page.getByRole("alert")).toContainText("changed in another window");
    expect((await slots(data))[0]).toEqual(theirs);

    // Spoiled on disk under an unchanged generation.
    const file = path.join(data, "saves", `${theirs!.slotId}.json`);
    const spoiled = JSON.stringify({ ...theirs, current: "not a save" });
    await writeFile(file, spoiled);
    await where(second.page).getByRole("button", { name: /^Home/ }).click();
    await expect(second.page.getByRole("alert")).toContainText("changed in another window");
    expect(await readFile(file, "utf8")).toBe(spoiled);
  } finally {
    await second.browser.close().catch(() => undefined);
    spawn("taskkill", ["/PID", String(second.process.pid), "/T", "/F"], { stdio: "ignore" });
  }
});

/** Presses Yes or No on the application's message box; false when it shows none in time. */
function press(button: "Yes" | "No", waitSeconds = 10): Promise<boolean> {
  const script = fileURLToPath(new URL("./press-dialog.ps1", import.meta.url));
  const run = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script,
    "-ProcessId", String(app!.pid), "-Button", button, "-WaitSeconds", String(waitSeconds)], { stdio: "inherit" });
  return new Promise((resolve, reject) => run.once("exit", (code) =>
    code === 0 || code === 2 ? resolve(code === 0) : reject(new Error(`press ${button}: exit ${code}`))));
}

/** Without /F, taskkill asks the window to close, as its close button does. */
const askToClose = () => spawn("taskkill", ["/PID", String(app!.pid)], { stdio: "ignore" });

test("F4: closing the window with unsaved progress asks first; No keeps it open, Yes closes it", async () => {
  const data = await scratch();
  const page = await launch(data);
  await play(page);
  const [saved] = await slots(data);
  const release = await hold(path.join(data, "saves", `${saved!.slotId}.lock`));
  try {
    await page.getByRole("region", { name: "Where to go" }).getByRole("button", { name: /^Market/ }).click();
    await expect(page.getByRole("alert")).toContainText("Not saved", { timeout: 15_000 });
    askToClose();
    await new Promise((resolve) => setTimeout(resolve, 5000));
    expect(app!.exitCode).toBeNull();

    expect(await press("No")).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect(app!.exitCode).toBeNull();
    // The question has gone, and the game is still there with its unsaved move.
    expect(await press("No", 1)).toBe(false);
    await expect(page.getByRole("region", { name: "This week" })).toContainText("Travel to Market");

    const gone = new Promise((resolve) => app!.once("exit", resolve));
    askToClose();
    expect(await press("Yes")).toBe(true);
    await gone;
    // What was on disk before the move is what remains.
    expect((await slots(data))[0]).toEqual(saved);
  } finally {
    await release();
  }
});

test("F4: closing the window with everything saved just closes", async () => {
  const data = await scratch();
  const page = await launch(data);
  await play(page);
  const gone = new Promise((resolve) => app!.once("exit", resolve));
  spawn("taskkill", ["/PID", String(app!.pid)], { stdio: "ignore" });
  await gone;
});

/** Starts the application on a save recorded from the real campaign, as an import would leave it. */
async function resume(envelope: string): Promise<{ data: string; page: Page }> {
  const data = await scratch();
  await launch(data);
  await kill();
  const record = { slotFormat: 1, slotId: "auto-imported", generation: 1, current: envelope, savedAt: new Date().toISOString() };
  await writeFile(path.join(data, "saves", "auto-imported.json"), JSON.stringify(record));
  const page = await launch(data);
  await page.getByRole("button", { name: "Continue" }).click();
  return { data, page };
}

const recorded = async (): Promise<{ theft: string; microwave: string }> =>
  JSON.parse(await readFile(new URL("../test-data/saves.json", import.meta.url), "utf8")) as { theft: string; microwave: string };

async function answerAndEndWeek(page: Page, choice: string, brings: RegExp): Promise<string> {
  const button = page.getByRole("region", { name: "Event" }).getByRole("listitem").filter({ hasText: choice });
  await expect(button).toContainText(brings);
  await button.getByRole("button").click();
  // A click while the answer is still being saved is ignored, so wait for it to be in the plan.
  await expect(page.getByRole("region", { name: "This week" })).toContainText(brings);
  await page.getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  const report = page.getByRole("dialog");
  await expect(report.getByRole("heading", { name: "What happened" })).toBeVisible();
  return (await report.textContent())!;
}

for (const [choice, brings, returned] of [
  ["Report it", /get back \$\d+\.\d\d/, true],
  ["Write it off", /Nothing is given back\./, false],
] as const) {
  test(`theft in the application: ${choice}, pending across a killed process`, async () => {
    const { theft } = await recorded();
    const first = await resume(theft);
    const event = () => page.getByRole("region", { name: "Event" }).filter({ hasText: "has already been taken" });
    let page = first.page;
    await expect(event()).toContainText(brings);
    await kill();
    page = await launch(first.data);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(event()).toContainText(/\$\d+\.\d\d has already been taken\./);
    const shown = returned ? (await event().textContent())!.match(/get back \$(\d+\.\d\d)/)![1] : undefined;

    const report = await answerAndEndWeek(page, choice, brings);

    const cash = report.match(/Cash\$([\d.]+) → \$([\d.]+)You gained/);
    expect(cash ? (Number(cash[2]) - Number(cash[1])).toFixed(2) : undefined).toBe(shown);
  });
}

for (const [choice, brings] of [
  ["Get it fixed", /Stress \(lower is better\) −2/],
  ["Put up with it", /Stress \(lower is better\) \+3/],
] as const) {
  test(`microwave in the application: ${choice}`, async () => {
    const { microwave } = await recorded();
    const { page } = await resume(microwave);
    await answerAndEndWeek(page, choice, brings);
  });
}

// A save from before harmful events acted at once: the first thing done in it names the event, and so
// does the report of the week that brings another.
test("harm in the application: an older save names what it owes and what arrives", async () => {
  const saves = JSON.parse(await readFile(new URL("../test/fixtures/before-harm.json", import.meta.url), "utf8")) as
    Record<string, { envelope: string }>;
  const { page } = await resume(saves["event-appliance-breaks"]!.envelope);
  const choice = page.getByRole("region", { name: "Event" }).getByRole("listitem").filter({ hasText: "Replace it" });
  await choice.getByRole("button").click();
  await expect(page.getByRole("dialog")).toContainText("The Fridge Passes On: losing it costs you 3 happiness.");
  await page.getByRole("button", { name: "Carry on" }).click();
  await page.getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await expect(page.getByRole("dialog")).toContainText("The Boiler Gives Up: the cold costs you 4 health.");
});

const theftCases = async (): Promise<TheftCases> =>
  JSON.parse(await readFile(new URL("../test-data/thefts.json", import.meta.url), "utf8")) as TheftCases;

/** Ends the process as a crash does, starts it again and takes up the game. */
async function restart(data: string): Promise<Page> {
  await kill();
  const page = await launch(data);
  await page.getByRole("button", { name: "Continue" }).click();
  return page;
}

// The same cases as e2e/thefts.spec.ts, ending in the same state the engine reaches.
for (const theft of CASES) {
  test(`theft case in the application: ${theft.title}`, async () => {
    const { envelope, after, takenCents } = (await theftCases())[theft.name];
    const { data, page: first } = await resume(envelope);
    let page = first;
    const week = () => page.getByRole("region", { name: "This week" });

    if (theft.choice) {
      const event = () => page.getByRole("region", { name: "Event" }).filter({ hasText: "has already been taken" });
      const button = () => event().getByRole("listitem").filter({ hasText: theft.choice });
      const offered = async () => {
        await expect(event()).toContainText(`${money(takenCents)} has already been taken.`);
        if (theft.offersBack) await expect(button()).toContainText(`get back ${money(takenCents)}`);
        else await expect(button()).not.toContainText("get back");
        // Going after them is settled as the week ends, so its odds are not promised.
        if (theft.offersBack) await expect(button()).toContainText("% chance as things stand");
      };
      await offered();
      page = await restart(data);
      await offered();
      await button().getByRole("button").click();
      await expect(week()).toContainText(`: ${theft.choice}`);
      if (theft.offersBack) await expect(week()).toContainText("It may change before the week ends.");
      page = await restart(data);
      await expect(week()).toContainText(`: ${theft.choice}`);
    }

    await week().getByRole("button", { name: "End week" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
    await page.getByRole("button", { name: "Carry on" }).click();

    const record = JSON.parse(await readFile(path.join(data, "saves", "auto-imported.json"), "utf8")) as Slot;
    expect({ ...(JSON.parse(record.current) as { state: object }).state, gameId: "x" }).toEqual(after);
  });
}

test("theft case in the application: two of the same event, each answered by itself", async () => {
  const { envelope, after, takenCents } = JSON.parse(await readFile(new URL("../test-data/twins.json", import.meta.url), "utf8")) as Twins;
  const { data, page: first } = await resume(envelope);
  let page = first;
  const card = (cents: number) => page.getByRole("region", { name: "Event" }).filter({ hasText: `${money(cents)} has already been taken.` });
  const answer = (cents: number, choice: string) => card(cents).getByRole("listitem").filter({ hasText: choice }).getByRole("button");
  const week = () => page.getByRole("region", { name: "This week" });

  await expect(card(takenCents[0])).toHaveCount(1);
  await expect(card(takenCents[1])).toHaveCount(1);
  await answer(takenCents[0], "Report it").click();
  await expect(week()).toContainText("Respond");
  page = await restart(data);
  await week().getByRole("button", { name: "End week" }).click();
  await expect(page.getByRole("dialog")).toContainText("An event is waiting for your answer.");
  await page.getByRole("dialog").getByRole("button").click();
  await answer(takenCents[1], "Write it off").click();
  await expect(week().getByRole("listitem").filter({ hasText: "Respond" })).toHaveCount(2);
  await expect(week().getByRole("listitem").filter({ hasText: ": Report it" })).toHaveCount(1);
  await expect(week().getByRole("listitem").filter({ hasText: ": Write it off" })).toHaveCount(1);

  await week().getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();
  const record = JSON.parse(await readFile(path.join(data, "saves", "auto-imported.json"), "utf8")) as Slot;
  expect({ ...(JSON.parse(record.current) as { state: object }).state, gameId: "x" }).toEqual(after);
});

test("borrowing in the application: the limit, a loan of all of it, and none after four weeks unpaid", async () => {
  const { worked, after, owing, lapsed } = JSON.parse(await readFile(new URL("../test-data/borrowing.json", import.meta.url), "utf8")) as Borrowing;
  const first = await resume(worked.envelope);
  let page = first.page;
  const life = () => page.getByRole("region", { name: "Your life" });
  await expect(life()).toContainText(`Borrowing limit${money(worked.limitCents)}`);
  await expect(life()).toContainText(`Can borrow now${money(worked.availableCents)}`);
  const amount = () => page.locator('[data-amount="borrow_money"]');
  const borrow = () => page.locator('[data-do="plan"][data-type="borrow_money"]');
  await amount().fill(((worked.availableCents + 1) / 100).toFixed(2));
  await borrow().click();
  await expect(page.getByRole("dialog")).toContainText(/borrow|limit|credit|lend/i);
  await page.getByRole("dialog").getByRole("button").click();
  await amount().fill((worked.availableCents / 100).toFixed(2));
  await borrow().click();
  await expect(page.getByRole("region", { name: "This week" })).toContainText(`Borrow ${money(worked.availableCents)}`);
  page = await restart(first.data);
  await page.getByRole("region", { name: "This week" }).getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();
  await expect(life()).toContainText(`Debt${money(owing.debtCents)}`);
  await expect(life()).toContainText(`Can borrow now${money(owing.availableCents)}`);
  const record = JSON.parse(await readFile(path.join(first.data, "saves", "auto-imported.json"), "utf8")) as Slot;
  expect({ ...(JSON.parse(record.current) as { state: object }).state, gameId: "x" }).toEqual(after);
  await kill();

  const second = await resume(lapsed);
  await expect(second.page.getByRole("region", { name: "Your life" })).toContainText("Can borrow now$0.00");
  await expect(second.page.locator('[data-do="plan"][data-type="borrow_money"]')).toHaveAttribute("aria-disabled", "true");
});

/** The state in the imported slot, without its random id. */
const imported = async (data: string): Promise<unknown> => {
  const record = JSON.parse(await readFile(path.join(data, "saves", "auto-imported.json"), "utf8")) as Slot;
  return { ...(JSON.parse(record.current) as { state: object }).state, gameId: "x" };
};

test("borrowing in the application: odd cents are borrowed and repaid exactly", async () => {
  const { worked, cents } = JSON.parse(await readFile(new URL("../test-data/borrowing.json", import.meta.url), "utf8")) as Borrowing;
  const { data, page } = await resume(worked.envelope);
  await oddCents(page, worked.availableCents);
  expect(await imported(data)).toEqual(cents);
});

test("job application in the application: its chance is shown as things stand, on the option and in the plan", async () => {
  const { envelope, after, chance } = JSON.parse(await readFile(new URL("../test-data/application.json", import.meta.url), "utf8")) as {
    envelope: string;
    after: unknown;
    chance: number;
  };
  const { data, page } = await resume(envelope);
  const week = page.getByRole("region", { name: "This week" });
  const apply = page.locator('[data-do="plan"][data-type="apply_for_job"][data-target="job-line-cook"]');
  await page.locator("details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
  await expect(apply).toContainText(`${chance}% chance as things stand`);
  await apply.click();
  await expect(week).toContainText(`${chance}% chance as things stand. It may change before the week ends.`);
  await week.getByRole("button", { name: "End week" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();
  expect(await imported(data)).toEqual(after);
});

test("size limit in the application: a step that would not fit is refused and the last save is kept", async () => {
  const { near } = JSON.parse(await readFile(new URL("../test-data/limit.json", import.meta.url), "utf8")) as Limit;
  const { data, page } = await resume(near);
  const taken = await fill(page);
  expect(taken).toBeGreaterThan(0);
  const [saved] = (await slots(data)).filter((slot) => slot.slotId === "auto-imported");
  expect(saved!.current.length).toBeLessThanOrEqual(2 * 1024 * 1024);

  const reopened = await restart(data);
  await expect(planned(reopened)).toHaveCount(taken);
});

for (const [game, setting, rival] of [
  ["a Classic race", { label: "Game", option: "Classic: race a rival" }, "Gordon Pell, Who Has a Plan"],
  ["the Sofia game", { label: "Setting", option: "Sofia, Bulgaria" }, undefined],
] as const) {
  test(`${game} survives being killed mid-game and plays on`, async () => {
    const data = await scratch();
    let page = await launch(data);
    await page.getByLabel(setting.label, { exact: true }).selectOption(setting.option);
    if (rival) await page.getByLabel("Rival", { exact: true }).selectOption(rival);
    // A random seed sometimes ends week 1 on an event that has to be answered before anything else.
    await page.locator("details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
    await page.locator("#seed").fill("reopen-2");
    await page.getByRole("button", { name: "New game" }).click();

    const where = () => page.getByRole("region", { name: "Where to go" });
    const week = () => page.getByRole("region", { name: "This week" });
    const endWeek = async (next: number) => {
      await week().getByRole("button", { name: "End week" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "End week" }).click();
      await page.getByRole("button", { name: "Carry on" }).click();
      await expect(page.getByRole("heading", { name: new RegExp(`^Week ${next} of`) })).toBeVisible();
    };
    // Sofia's market has a longer name than the one in the default setting.
    await where().getByRole("button", { name: /Market/ }).first().click();
    // A click made while the step is still being saved is ignored; its Remove button says it has landed.
    await expect(planned(page)).toHaveCount(1);
    await endWeek(2);
    await where().getByRole("button", { name: /^Home/ }).click();
    await expect(week()).toContainText("Travel to Home");

    const shown = () => page.getByRole("region", { name: rival ? "Rival" : "Your life" }).innerText();
    const before = await shown();
    const [saved] = await slots(data);
    await kill();

    page = await launch(data);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(week()).toContainText("Travel to Home");
    expect(await shown()).toBe(before);
    if (rival) await expect(page.getByRole("region", { name: "Rival" }).getByRole("heading", { name: rival })).toBeVisible();
    else await expect(page.locator("body")).not.toContainText("$");
    expect((await slots(data))[0]).toEqual(saved);
    await endWeek(3);
  });
}
