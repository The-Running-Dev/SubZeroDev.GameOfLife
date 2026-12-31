// Runs every cell of the balance comparison, a few at a time, and prints the tables.
// `npm run balance` runs them all; `npm run balance -- --table` only prints what is on disk.
// `npm run balance -- --quick` plays a fifth of the games into `quick/`, to check before a full run.
import { execFile, execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { promisify } from "node:util";

const root = new URL("../../", import.meta.url);
const quick = process.argv.includes("--quick");
const folder = quick ? "quick" : "results";
const results = new URL(`design/measure/balance/${folder}/`, root);
const run = promisify(execFile);

const CAMPAIGNS = ["stable-life", "sofia"];
const CAREERS = ["food", "clerical"];
/** Strategy and games per cell. The sensible player gets the most, as it is the one quoted. */
const STRESS = [["sensible", 1000], ["never-rests", 200], ["rests-after-warning", 200]];
const MONEY = [["sensible", 1000], ["saves", 200], ["asks", 200], ["borrows", 200]];

const cells = new Set();
const add = (campaign, career, style, setting, games) =>
  cells.add(`${campaign}:${career}:${style}:${setting}:${quick ? games / 5 : games}`);
for (const career of CAREERS) {
  for (const campaign of CAMPAIGNS) {
    for (const setting of ["current", "stress-recovery-5"]) {
      for (const [style, games] of STRESS) add(campaign, career, style, setting, games);
    }
  }
  for (const setting of ["current", "original-groceries"]) {
    for (const [style, games] of MONEY) add("sofia", career, style, setting, games);
  }
  for (const [style, games] of MONEY.slice(1)) add("stable-life", career, style, "current", games);
}

if (!process.argv.includes("--table")) {
  const queue = [...cells];
  const worker = async () => {
    for (let cell = queue.shift(); cell; cell = queue.shift()) {
      await run("npx", ["vitest", "run", "--config", "vitest.balance.config.ts", "cell"], {
        cwd: root, env: { ...process.env, CELL: cell, RESULTS: folder }, shell: process.platform === "win32", maxBuffer: 1 << 26,
      });
      console.log(`done ${cell}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));
  const git = (args) => execSync(`git ${args}`, { cwd: root, encoding: "utf8" }).trim();
  writeFileSync(new URL("BUILD.txt", results),
    `commit ${git("rev-parse HEAD")}\nengine ${git("-C engine rev-parse HEAD")}\n`);
}

const read = (cell) => JSON.parse(readFileSync(new URL(`${cell.replaceAll(":", "_")}.json`, results), "utf8"));
const share = (n, of) => `${n ?? 0} (${Math.round((1000 * (n ?? 0)) / of) / 10}%)`;
console.log(readFileSync(new URL("BUILD.txt", results), "utf8"));
const COLUMNS = ["wins", "fails", "warned", "dismissed", "certified", "stress80", "evicted", "raised", "saved", "borrowed", "mustAnswer", "lastWeekEvent"];
console.log(`| Cell (campaign, career, strategy, setting) | Games | ${COLUMNS.join(" | ")} | Warning spells: cleared / left / dismissed / open |`);
console.log(`|---|---|${COLUMNS.map(() => "---|").join("")}---|`);
for (const cell of [...cells].sort()) {
  const r = read(cell);
  const count = { ...r, wins: r.ends.goals_met, fails: r.ends.failed };
  const s = r.spells;
  console.log(`| ${cell.split(":").slice(0, 4).join(", ")} | ${r.games} | ${COLUMNS.map((c) => share(count[c], r.games)).join(" | ")} | ${s.cleared ?? 0} / ${s.left ?? 0} / ${s.dismissed ?? 0} / ${s["open-at-end"] ?? 0} |`);
}
