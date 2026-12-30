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
const percent = (n, of) => `${Math.round((1000 * (n ?? 0)) / of) / 10}`;
console.log("| Cell (campaign, career, strategy, setting) | Games | Wins % | Fails % | Warned % | Dismissed % | Certificate % | Stress 80+ % | Warning spells: cleared / left / dismissed / open |");
console.log("|---|---|---|---|---|---|---|---|---|");
for (const cell of [...cells].sort()) {
  const r = read(cell);
  const share = (n) => percent(n, r.games);
  const s = r.spells;
  console.log(`| ${cell.split(":").slice(0, 4).join(", ")} | ${r.games} | ${share(r.ends.goals_met)} | ${share(r.ends.failed)} | ${share(r.warned)} | ${share(r.dismissed)} | ${share(r.certified)} | ${share(r.stress80)} | ${s.cleared ?? 0} / ${s.left ?? 0} / ${s.dismissed ?? 0} / ${s["open-at-end"] ?? 0} |`);
}
