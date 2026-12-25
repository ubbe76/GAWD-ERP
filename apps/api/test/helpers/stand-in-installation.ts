import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { cleanEnv, copyScripts, DUMP_END, executable } from "./installation-scripts";

// An installation of gawd in a directory of the test's, for scripts/nav.sh and
// scripts/lib/aterstall.sh: the real scripts, with stand-in-docker.sh as
// `docker`. A database is a file of facts, and so is a backup of it.

export interface Facts {
  id: string;
  users: number;
  name: string;
  changed?: string;
  // What the test says about it: see stand-in-docker.sh.
  extra?: string[];
}

const factLines = (facts: Facts) =>
  [`id=${facts.id}`, `users=${facts.users}`, `name=${facts.name}`, `changed=${facts.changed ?? "2026-12-24 16:12"}`, ...(facts.extra ?? [])].join("\n") + "\n";

const DOCKER = readFileSync(fileURLToPath(new URL("./stand-in-docker.sh", import.meta.url)), "utf8");

export const FIRST: Facts = { id: "id-verkstad", users: 3, name: "Verkstad AB" };

export function standInInstallation(databases: Record<string, Facts> = { erp: FIRST }, options: { link?: boolean } = {}) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "gawd-aterstall-")));
  const dir = join(home, "Nav-ERP");
  const bin = join(home, "bin");
  const fake = join(home, "docker");
  const backups = join(home, "backups/nav-erp");
  mkdirSync(bin);
  mkdirSync(join(fake, "db"), { recursive: true });
  mkdirSync(backups, { recursive: true });
  copyScripts(dir, ["nav.sh", "backup-db.sh", "restore-db.sh"]);
  writeFileSync(join(dir, ".env"), "NAV_VERSION=0.9.0\nWEB_ORIGIN=http://gawd.example:3000\n");
  for (const [name, facts] of Object.entries(databases)) writeFileSync(join(fake, "db", name), factLines(facts));
  writeFileSync(join(fake, "api-state"), "running\n");
  writeFileSync(join(fake, "api-started"), "1\n");
  writeFileSync(
    join(fake, "api-companies"),
    Object.keys(databases)
      .map((name) => (name === "erp" ? "1 open\n" : name.startsWith("foretag_") ? `${name.slice(8)} open\n` : ""))
      .join("")
  );
  writeFileSync(join(fake, "health-asked"), "");
  writeFileSync(join(fake, "calls"), "");
  writeFileSync(join(fake, "dump-end"), DUMP_END);
  executable(join(bin, "docker"), DOCKER);
  // `sudo` and `sg docker -c` just run the command.
  executable(join(bin, "sudo"), '#!/usr/bin/env bash\nexec "$@"\n');
  executable(join(bin, "sg"), '#!/usr/bin/env bash\nexec bash -c "$3"\n');
  if (options.link !== false) symlinkSync(join(dir, "scripts/nav.sh"), join(bin, "gawd"));

  const env: NodeJS.ProcessEnv = {
    ...cleanEnv(),
    HOME: home,
    PATH: `${bin}:${process.env.PATH}`,
    FAKE: fake,
    FAKE_LOCK: join(backups, ".gawd-las"),
    NAV_LINK_DIRS: bin,
    // The waits of a real run, made short.
    NAV_LOOK_EVERY: "0.1",
    NAV_SHORT_PAUSE: "0.1",
    // In whole seconds, of which the first may be nearly over: 1 could be no
    // patience at all.
    NAV_FAILED_PATIENCE: "2",
    NAV_OPEN_LIMIT: "8",
    NAV_STOP_LIMIT: "2",
    NAV_SWAP_LIMIT: "5",
  };
  const answers = join(home, "svar");
  const withAnswers = (typed: string[] | null): NodeJS.ProcessEnv => {
    if (typed === null) return { ...env, NAV_TTY: join(home, "ingen-terminal") };
    writeFileSync(answers, typed.map((line) => `${line}\n`).join(""));
    return { ...env, NAV_TTY: answers };
  };

  return {
    home,
    dir,
    bin,
    fake,
    backups,
    env,
    // Runs a line as the person would type it. `typed`: what is answered on
    // the terminal, a line per question; null for no terminal at all.
    run(line: string, typed: string[] | null = [], cwd = home) {
      const result = spawnSync("bash", ["-c", line], { cwd, encoding: "utf8", env: withAnswers(typed), timeout: 60_000 });
      return { status: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
    },
    // The same, without waiting for it.
    start(line: string, typed: string[] = []) {
      const child = spawn("bash", ["-c", line], { cwd: home, env: withAnswers(typed), stdio: ["ignore", "pipe", "pipe"] });
      let output = "";
      child.stdout.on("data", (chunk) => (output += String(chunk)));
      child.stderr.on("data", (chunk) => (output += String(chunk)));
      const done = new Promise<{ status: number | null; output: string }>((resolve) => child.on("close", (status) => resolve({ status, output })));
      return { done, output: () => output };
    },
    database: (name: string) => (existsSync(join(fake, "db", name)) ? readFileSync(join(fake, "db", name), "utf8") : null),
    databases: () => readdirSync(join(fake, "db")).sort(),
    setDatabase: (name: string, facts: Facts) => writeFileSync(join(fake, "db", name), factLines(facts)),
    // A backup file with these facts in it; `whole: false` for one cut short.
    copy(name: string, facts: Facts, options: { directory?: string; whole?: boolean } = {}) {
      const directory = options.directory ?? backups;
      mkdirSync(directory, { recursive: true });
      const path = join(directory, name);
      writeFileSync(path, gzipSync(factLines(facts) + (options.whole === false ? "" : DUMP_END)));
      return path;
    },
    // What a backup file holds.
    contents: (path: string) => gunzipSync(readFileSync(path)).toString(),
    files: () => readdirSync(backups).sort(),
    // Makes something go wrong (stand-in-docker.sh's files).
    set: (knob: string, content = "") => writeFileSync(join(fake, knob), content),
    unset: (knob: string) => rmSync(join(fake, knob), { force: true }),
    has: (knob: string) => existsSync(join(fake, knob)),
    api: () => readFileSync(join(fake, "api-state"), "utf8").trim(),
    calls: () => readFileSync(join(fake, "calls"), "utf8").split("\n"),
    log: () => (existsSync(join(backups, "aterstallning.log")) ? readFileSync(join(backups, "aterstallning.log"), "utf8") : ""),
    locked: () => existsSync(join(backups, ".gawd-las")),
    remove: () => rmSync(home, { recursive: true, force: true }),
  };
}

export type StandInInstallation = ReturnType<typeof standInInstallation>;

// Waits until `check` is true, looking every 50 ms.
export async function until(check: () => boolean, what: string, limit = 20_000) {
  const end = Date.now() + limit;
  while (!check()) {
    if (Date.now() > end) throw new Error(`waited in vain for: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
