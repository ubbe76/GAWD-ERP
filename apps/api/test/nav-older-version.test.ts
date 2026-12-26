import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanEnv, executable, readScript } from "./helpers/installation-scripts";
import { FIRST, publishVersion, standInInstallation, until, writeVersion, type Facts } from "./helpers/stand-in-installation";

// `gawd uppdatera <older version>` (scripts/nav.sh): the api only migrates
// forwards, and an older program starts against a newer database without a
// word. The command compares first and stops with nothing changed.
//
// nav.sh, backup-db.sh and restore-db.sh run for real here, with real git and
// curl against file:// — only docker is a stand-in, where a database is a file
// with its newest migration in it, and the api migrates it when it starts.

const JOURNAL = new URL("../../../packages/db/drizzle/meta/_journal.json", import.meta.url);

const OLD = 1790000000000;
const MIDDLE = 1791000000000;
const NEW = 1792000000000;
// The published versions, with their newest migration (null: no list of them).
const VERSIONS: Record<string, number | null> = {
  "0.8.9": null,
  "0.9.0": OLD,
  "0.9.1": MIDDLE,
  "0.9.2": MIDDLE,
  "0.9.3": null,
  "0.10.0": NEW,
};

const dirs: string[] = [];
let releases = "";

const gitEnv = { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const git = (cwd: string, ...args: string[]) => {
  const result = spawnSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
    cwd,
    encoding: "utf8",
    env: { ...cleanEnv(), ...gitEnv },
  });
  expect(result.status, `git ${args.join(" ")}: ${result.stderr}`).toBe(0);
};

beforeAll(() => {
  releases = realpathSync(mkdtempSync(join(tmpdir(), "gawd-versioner-")));
  dirs.push(releases);
  const origin = join(releases, "origin");
  mkdirSync(origin);
  git(origin, "init", "--quiet");
  for (const [version, newest] of Object.entries(VERSIONS)) {
    writeVersion(origin, version, newest);
    git(origin, "add", "-A");
    git(origin, "commit", "--quiet", "-m", version);
    git(origin, "tag", `v${version}`);
    publishVersion(releases, version, newest);
  }
  writeFileSync(join(releases, "latest.json"), '{\n  "tag_name": "v0.10.0"\n}\n');
});
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

type Kind = "git" | "arkiv";

// A database, or a backup of one, whose newest migration is this (null: none).
const at = (newest: number | null): Facts => (newest === null ? FIRST : { ...FIRST, extra: [`newest=${newest}`] });

const install = (kind: Kind, version: string, newest: number | null) => {
  const made = standInInstallation(
    { erp: at(newest) },
    {
      version,
      place: (dir) => {
        if (kind === "git") git(releases, "clone", "--quiet", "--depth", "1", "--branch", `v${version}`, `file://${releases}/origin`, dir);
        else writeVersion(dir, version, VERSIONS[version]!);
      },
    }
  );
  dirs.push(made.home);
  Object.assign(made.env, gitEnv, {
    NAV_ARCHIVE_URL: `file://${releases}/{ref}.tar.gz`,
    NAV_RELEASES_API: `file://${releases}/latest.json`,
  });
  // The clock stands still until something sleeps, and then a minute has gone.
  writeFileSync(join(made.home, "minuter"), "0");
  executable(join(made.bin, "date"), `#!/usr/bin/env bash\nexec /bin/date -d "2026-12-28 07:15:30 UTC + $(cat "${made.home}/minuter") minutes" "$@"\n`);
  executable(join(made.bin, "sleep"), `#!/usr/bin/env bash\necho $(($(cat "${made.home}/minuter") + 1)) > "${made.home}/minuter"\n`);
  return {
    ...made,
    newest: () => Number(/^newest=(\d+)$/m.exec(made.database("erp")!)?.[1]),
    version: () => readFileSync(join(made.dir, "VERSION"), "utf8"),
    // Everything an update changes: the lock is among the files, and a half
    // new version among the directories.
    state: () => ({
      version: readFileSync(join(made.dir, "VERSION"), "utf8"),
      env: readFileSync(join(made.dir, ".env"), "utf8"),
      directories: readdirSync(made.home).filter((name) => name.startsWith("Nav-ERP")).sort(),
      files: made.files(),
      database: made.database("erp"),
      api: made.api(),
    }),
  };
};
type Installation = ReturnType<typeof install>;

const expectUntouched = (made: Installation, before: ReturnType<Installation["state"]>) => {
  expect(made.state()).toEqual(before);
  expect(made.calls().filter((call) => / (up|stop|pull|build|restart|down) /.test(` ${call} `))).toEqual([]);
};
// The lines the message says to run, and one of them run as it stands.
const linesIn = (text: string) => [...text.matchAll(/^ {3}(sudo .+)$/gm)].map((match) => match[1]!);
const runLine = (made: Installation, line: string) => {
  const run = made.run(`echo ÅTERSTÄLL | ${line}`);
  expect(run.status, `${line}\n${run.output}`).toBe(0);
  return run;
};
const age = (path: string, days: number) => {
  const time = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  utimesSync(path, time, time);
};

describe.each<Kind>(["git", "arkiv"])("gawd uppdatera <version> (%s)", (kind) => {
  it("stops before anything has changed when the database is newer than the version", () => {
    const made = install(kind, "0.9.1", MIDDLE);
    const before = made.state();
    const run = made.run("gawd uppdatera 0.9.0");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Version 0.9.0 är för gammal för databasen, som en nyare version av gawd har ändrat. Ingenting är uppdaterat.");
    expect(run.stderr).toContain("Allt som skrivits in i gawd efter säkerhetskopian försvinner.");
    expect(run.output).not.toContain("Säkerhetskopierar databasen först");
    expectUntouched(made, before);
    expect(made.calls().join("\n")).not.toContain("pg_dump");
  });

  // Someone went back without reading a copy in: the version is older than
  // the database already.
  it("stops also on the way up, when the version is still older than the database", () => {
    const made = install(kind, "0.9.0", NEW);
    const before = made.state();
    const run = made.run("gawd uppdatera 0.9.1");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Version 0.9.1 är för gammal för databasen");
    expectUntouched(made, before);
  });

  it("goes to an older version with the same database, and to a newer one", () => {
    const made = install(kind, "0.9.2", MIDDLE);
    const down = made.run("gawd uppdatera 0.9.1");
    expect(down.status, down.output).toBe(0);
    expect(made.version()).toBe("0.9.1");
    expect(made.state().env).toContain("NAV_VERSION=0.9.1");
    const up = made.run("gawd uppdatera 0.10.0");
    expect(up.status, up.output).toBe(0);
    expect(made.version()).toBe("0.10.0");
    expect(made.newest()).toBe(NEW);
    expect(made.locked()).toBe(false);
    // Compared, saved, started: in that order.
    const calls = made.calls().join("\n");
    expect(calls.indexOf("pg_dump")).toBeGreaterThan(calls.indexOf("max(created_at)"));
    expect(calls.indexOf("up -d")).toBeGreaterThan(calls.indexOf("pg_dump"));
  });

  it("goes up but not down when the database has no answer", () => {
    // No list of migrations in the database.
    const made = install(kind, "0.9.2", null);
    const before = made.state();
    const refusal = "Databasen går inte att läsa, så det går inte att se om den passar version 0.9.0. gawd går inte tillbaka utan att veta det. Ingenting är uppdaterat.";
    const down = made.run("gawd uppdatera 0.9.0");
    expect(down.status).toBe(1);
    expect(down.stderr).toContain(refusal);
    expectUntouched(made, before);
    // Postgres is down: a way up stops too, since there can be no backup.
    made.set("psql-down");
    expect(made.run("gawd uppdatera 0.9.0").stderr).toContain(refusal);
    const stopped = made.run("gawd uppdatera 0.10.0");
    expect(stopped.status).toBe(1);
    expect(stopped.stderr).toContain("Säkerhetskopian misslyckades — ingenting är uppdaterat.");
    expectUntouched(made, before);
    made.unset("psql-down");
    // 0.10.0 is newer than 0.9.2, though not in alphabetical order.
    const up = made.run("gawd uppdatera 0.10.0");
    expect(up.status, up.output).toBe(0);
    expect(made.version()).toBe("0.10.0");
  });

  it("goes up but not down to a version without a list of migrations", () => {
    const made = install(kind, "0.9.2", MIDDLE);
    const before = made.state();
    const down = made.run("gawd uppdatera 0.8.9");
    expect(down.status).toBe(1);
    expect(down.stderr).toBe(
      "Version 0.8.9 saknar listan över databasens ändringar, så det går inte att se om databasen passar den. gawd går inte tillbaka utan att veta det. Ingenting är uppdaterat.\n"
    );
    expectUntouched(made, before);
    const up = made.run("gawd uppdatera 0.9.3");
    expect(up.status, up.output).toBe(0);
    expect(made.version()).toBe("0.9.3");
  });

  it("takes the latest release for a way up when the installed version is no number, but not when it is newer", () => {
    const made = install(kind, "0.9.2", null);
    const installed = (version: string) => writeFileSync(join(made.dir, ".env"), `NAV_VERSION=${version}\n`);
    installed("0.11.0");
    expect(made.run("gawd uppdatera").stderr).toContain("Databasen går inte att läsa, så det går inte att se om den passar version 0.10.0.");
    installed("provgren");
    // A named version might be a step back.
    expect(made.run("gawd uppdatera 0.9.1").status).toBe(1);
    expect(made.version()).toBe("0.9.2");
    const run = made.run("gawd uppdatera");
    expect(run.status, run.output).toBe(0);
    expect(made.version()).toBe("0.10.0");
  });

  it("goes back with exactly the lines it shows, also when they are run within the same minute", () => {
    const made = install(kind, "0.9.0", OLD);
    expect(made.run("gawd uppdatera 0.9.1").status).toBe(0);
    expect(made.newest()).toBe(MIDDLE);

    const stopped = made.run("gawd uppdatera 0.9.0");
    expect(stopped.status).toBe(1);
    const lines = linesIn(stopped.stderr);
    expect(lines).toEqual([
      `sudo docker compose --project-directory "${made.dir}" stop api web`,
      "sudo gawd säkerhetskopia",
      `sudo "${made.dir}/scripts/restore-db.sh" "${made.backups}/erp-2026-12-28_0815.sql.gz"`,
      "sudo gawd uppdatera 0.9.0",
    ]);
    const runs = lines.map((line) => runLine(made, line));
    expect(runs[1]!.stdout).toContain("Det finns redan en säkerhetskopia från den här minuten. Väntar på nästa minut, så att den inte skrivs över…");
    expect(runs[2]!.stdout).toContain("Går du tillbaka till en äldre version av gawd startar du inte gawd nu");
    expect(made.version()).toBe("0.9.0");
    expect(made.newest()).toBe(OLD);
    expect(made.api()).toBe("running");
    // What was there between the two updates is in the file of step 2.
    expect(made.files().map((name) => [name, /newest=(\d+)/.exec(made.contents(join(made.backups, name)))?.[1]])).toEqual([
      ["erp-2026-12-28_0815.sql.gz", String(OLD)],
      ["erp-2026-12-28_0816.sql.gz", String(MIDDLE)],
      ["erp-2026-12-28_0817.sql.gz", String(OLD)],
    ]);
  });
});

describe("raderna för att gå tillbaka", () => {
  it("stops again when gawd has started between the restore and the update", () => {
    const made = install("arkiv", "0.9.0", OLD);
    expect(made.run("gawd uppdatera 0.9.1").status).toBe(0);
    const [stop, , restore] = linesIn(made.run("gawd uppdatera 0.9.0").stderr);
    runLine(made, stop!);
    runLine(made, restore!);
    expect(made.newest()).toBe(OLD);
    expect(made.run("gawd starta").status).toBe(0);
    expect(made.newest()).toBe(MIDDLE);
    expect(made.run("gawd uppdatera 0.9.0").status).toBe(1);
    expect(made.version()).toBe("0.9.1");
  });

  it("names the newest copy that fits and is whole, and step 2 does not clear it away", () => {
    const made = install("arkiv", "0.9.1", MIDDLE);
    const run = () => linesIn(made.run("gawd uppdatera 0.9.0").stderr);
    // Nothing old enough: the database is newer in this one, and the other is
    // what a restore saved.
    made.copy("erp-2026-12-27_0230.sql.gz", FIRST);
    expect(made.run("gawd säkerhetskopia").status).toBe(0);
    const none = made.run("gawd uppdatera 0.9.0");
    expect(none.status).toBe(1);
    expect(none.stderr).toContain(`Ingen sådan kopia finns i ${made.backups} (de sparas i 30 dagar).`);
    expect(none.stderr).toContain(`"${made.backups}/erp-ÅÅÅÅ-MM-DD_TTMM.sql.gz"`);

    // No nightly backup here, so nothing has cleared the old ones away.
    const dump = (newest: number) => {
      made.setDatabase("dump", at(newest));
      const file = join(made.home, "dump");
      expect(made.run(`docker exec x pg_dump dump > "${file}"`).status).toBe(0);
      rmSync(join(made.fake, "db/dump"));
      return file;
    };
    const place = (newest: number, name: string, days: number, whole = true) => {
      const path = join(made.backups, name);
      expect(made.run(`${whole ? "cat" : "head -n 9"} "${dump(newest)}" | gzip > "${path}"`).status).toBe(0);
      age(path, days);
    };
    place(OLD, "erp-2026-11-01_0230.sql.gz", 57);
    place(OLD, "erp-2026-11-24_0230.sql.gz", 34);
    place(OLD, "erp-2026-11-25_0230.sql.gz", 33, false);
    place(MIDDLE, "erp-2026-11-26_0230.sql.gz", 32);
    place(OLD, "erp-2026-11-27_0230-fore-aterstallning.sql.gz", 31);
    const lines = run();
    expect(lines[1]).toBe("sudo env ERP_BACKUP_RETENTION_DAYS=9999 gawd säkerhetskopia");
    expect(lines[2]).toContain('/erp-2026-11-24_0230.sql.gz"');
    for (const line of lines) runLine(made, line);
    expect(made.version()).toBe("0.9.0");
    expect(made.newest()).toBe(OLD);

    // Within the 30 days with a margin: nothing more to type.
    const recent = install("arkiv", "0.9.1", OLD);
    expect(recent.run("gawd säkerhetskopia").status).toBe(0);
    age(join(recent.backups, "erp-2026-12-28_0815.sql.gz"), 27);
    recent.setDatabase("erp", at(MIDDLE));
    expect(linesIn(recent.run("gawd uppdatera 0.9.0").stderr)[1]).toBe("sudo gawd säkerhetskopia");
  });

  it("are typed as gawd is typed there: a Mac, a server without sudo, a Synology, an installation by hand", () => {
    const made = install("arkiv", "0.9.1", MIDDLE);
    const shown = () => {
      const run = made.run("gawd uppdatera 0.9.0");
      expect(run.status).toBe(1);
      return [...run.stderr.matchAll(/^ {3}(\S.+(?:web|kopia|\.gz"|0\.9\.0))$/gm)].map((match) => match[1]!);
    };
    const lines = (admin: string, command: string) => [
      `${admin}docker compose --project-directory "${made.dir}" stop api web`,
      `${admin}${command} säkerhetskopia`,
      `${admin}"${made.dir}/scripts/restore-db.sh" "${made.backups}/erp-ÅÅÅÅ-MM-DD_TTMM.sql.gz"`,
      `${admin}${command} uppdatera 0.9.0`,
    ];
    expect(shown()).toEqual(lines("sudo ", "gawd"));

    const uname = join(made.bin, "uname");
    executable(uname, "#!/usr/bin/env bash\necho Darwin\n");
    expect(shown()).toEqual(lines("", "gawd"));
    rmSync(uname);

    // Root on a minimal Debian or in a Proxmox container has no sudo.
    const path = made.env.PATH;
    const tools = join(made.home, "utan-sudo");
    mkdirSync(tools);
    expect(made.run(`ln -s /usr/bin/* "${tools}/" && rm -f "${tools}/sudo" "${made.bin}/sudo"`).status).toBe(0);
    made.env.PATH = `${made.bin}:${tools}`;
    expect(shown()).toEqual(lines("", "gawd"));
    made.env.PATH = path;

    // A Synology, told by DSM's own files, keeps the copies on the volume.
    const nav = join(made.dir, "scripts/nav.sh");
    const script = readFileSync(nav, "utf8");
    const isSynology = "[ -f /etc.defaults/VERSION ] && [ -d /usr/syno ] && IS_SYNOLOGY=1";
    expect(script).toContain(isSynology);
    writeFileSync(nav, script.replace(isSynology, "IS_SYNOLOGY=1"));
    writeFileSync(join(made.dir, ".env"), `NAV_VERSION=0.9.1\nNAV_BACKUP_DIR=${made.dir}-backups\n`);
    const synology = lines("sudo ", "gawd").map((line) => line.replace(made.backups, `${made.dir}-backups`));
    expect(shown()).toEqual(synology);
    writeFileSync(nav, script);
    writeFileSync(join(made.dir, ".env"), "NAV_VERSION=0.9.1\n");

    // Without its link the command is the script itself.
    rmSync(join(made.bin, "gawd"));
    executable(join(made.bin, "gawd"), `#!/usr/bin/env bash\nexec "${made.dir}/scripts/nav.sh" "$@"\n`);
    expect(shown()).toEqual(lines("sudo ", `"${made.dir}/scripts/nav.sh"`));
  });
});

describe("en uppdatering som stannar", () => {
  it("leaves nothing half done when the backup fails", () => {
    const made = install("arkiv", "0.9.1", MIDDLE);
    made.set("pg_dump-fails", "erp\n");
    const before = made.state();
    const run = made.run("gawd uppdatera 0.10.0");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Säkerhetskopian misslyckades — ingenting är uppdaterat.");
    expectUntouched(made, before);
  });

  it("does not look at the database while a restore holds the lock", () => {
    const made = install("arkiv", "0.9.1", MIDDLE);
    const lock = join(made.backups, ".gawd-las");
    mkdirSync(lock);
    writeFileSync(join(lock, "agare"), `${process.pid}\n\n2026-12-25 02:30\nsudo gawd återställ\n`);
    const before = made.state();
    const run = made.run("gawd uppdatera 0.9.0");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("sudo gawd återställ körs redan, sedan 2026-12-25 02:30. Vänta tills det är klart.");
    expectUntouched(made, before);
    expect(made.calls().join("\n")).not.toMatch(/psql|pg_dump/);
  });

  it("goes on with its own new version when another update unpacks at the same time, and clears away what a power cut left", async () => {
    const made = install("arkiv", "0.9.1", MIDDLE);
    const mark = (name: string) => join(made.home, name);
    const waitFor = (name: string) => `until [ -e "${mark(name)}" ]; do /bin/sleep 0.05; done`;
    // The other one looks at the lock while it is free, and unpacks while this
    // one saves the database.
    executable(join(made.bin, "curl"), `#!/usr/bin/env bash\nif [ -n "\${OTHER:-}" ]; then : > "${mark("unpacks")}"; ${waitFor("saves")}; fi\nexec /usr/bin/curl "$@"\n`);
    const backup = join(made.dir, "scripts/backup-db.sh");
    writeFileSync(backup, readFileSync(backup, "utf8").replace("set -euo pipefail\n", `set -euo pipefail\n: > "${mark("saves")}"; ${waitFor("stopped")}\n`));
    mkdirSync(`${made.dir}.ny.999999999`);
    mkdirSync(`${made.dir}.ny`);
    const other = made.start(`OTHER=1 gawd uppdatera 0.9.2; : > "${mark("stopped")}"`);
    await until(() => existsSync(mark("unpacks")), "the other update to unpack");
    const run = made.run("gawd uppdatera 0.10.0");
    expect(run.status, run.output).toBe(0);
    expect((await other.done).output).toContain("sudo gawd uppdatera körs redan");
    expect(made.version()).toBe("0.10.0");
    expect(readdirSync(made.home).filter((name) => name.startsWith("Nav-ERP")).sort()).toEqual(["Nav-ERP", "Nav-ERP.forra"]);
  });
});

describe("the check's own parts", () => {
  const nav = readScript("nav.sh");
  const { entries } = JSON.parse(readFileSync(JOURNAL, "utf8")) as { entries: { when: number }[] };

  it("asks the database what runMigrations writes there", async () => {
    const client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
    try {
      const [migrated] = await client.unsafe(/^MIGRATED_SQL="(.+)"$/m.exec(nav)![1]!);
      expect(Number(Object.values(migrated!)[0])).toBe(entries.at(-1)!.when);
    } finally {
      await client.end();
    }
  });

  it("reads the real list's newest migration, however it is laid out", () => {
    const start = nav.indexOf("newest_when() {");
    const body = nav.slice(start, nav.indexOf("\n}\n", start) + 3);
    for (const journal of [readFileSync(JOURNAL, "utf8"), JSON.stringify({ entries })]) {
      const run = spawnSync("bash", ["-c", `${body}\nnewest_when`], { encoding: "utf8", input: journal });
      expect(run.stdout.trim()).toBe(String(entries.at(-1)!.when));
    }
  });
});
