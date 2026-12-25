import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanEnv, copyScripts, DUMP_END, executable } from "./helpers/installation-scripts";

// `gawd uppdatera <older version>` (scripts/nav.sh): the api only migrates
// forwards, and an older program starts against a newer database without a
// word. The command compares first and stops with nothing changed.
//
// nav.sh, backup-db.sh and restore-db.sh run for real here, in a directory of
// the test's, with real git and curl against file:// — only docker is a stand-in
// (DOCKER below): a database is a file with its newest migration, and `up`
// migrates like the api's start does.

const root = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const JOURNAL = "packages/db/drizzle/meta/_journal.json";

const OLD = 1790000000000;
const MIDDLE = 1791000000000;
const NEW = 1792000000000;
// The published versions, with their newest migration (null: no journal).
const VERSIONS: Record<string, number | null> = {
  "0.8.9": null,
  "0.9.0": OLD,
  "0.9.1": MIDDLE,
  "0.9.2": MIDDLE,
  "0.9.3": null,
  "0.10.0": NEW,
};

const DOCKER = `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "$FAKE/calls"
last=""; db=""; previous=""
for arg in "$@"; do
  [ "$previous" != -d ] || db=$arg
  previous=$arg
  last=$arg
done
newest() { awk -F '\\t' '/^COPY / { rows = /drizzle/; next } rows && NF == 3 { print $3 }' | tail -1; }
case " $* " in
  # What backup-db.sh asks. It gets its answer also when nav.sh's own questions
  # do not: a server that is down stops the backup, and so every update.
  *datistemplate*) (cd "$FAKE/db" && ls) ;;
  *public.users*) echo t ;;
  *" psql "*)
    [ ! -e "$FAKE/psql-fails" ] || { echo "psql: error: connection refused" >&2; exit 2; }
    case "$last" in
      *pg_database*) (cd "$FAKE/db" && ls | grep '^foretag_' || true) ;;
      *"max(created_at)"*) cat "$FAKE/db/$db" 2> /dev/null || { echo "ERROR: relation does not exist" >&2; exit 1; } ;;
      *"DROP SCHEMA"*) rm -f "$FAKE/db/$db" ;;
      *) newest > "$FAKE/db/$db" ;;
    esac ;;
  *" pg_dump "*)
    [ ! -e "$FAKE/pg_dump-fails" ] || exit 1
    printf 'CREATE TABLE drizzle.__drizzle_migrations ();\\nCOPY drizzle.__drizzle_migrations (id, hash, created_at) FROM stdin;\\n'
    printf '1\\tabc\\t1780000000000\\n2\\tdef\\t%s\\n\\\\.\\n' "$(cat "$FAKE/db/$last")"
    printf 'COPY public.articles (id, name, weight) FROM stdin;\\n1\\tx\\t9999999999999\\n\\\\.\\n'
    cat "$FAKE/dump-end" ;;
  *" up -d "* | *" restart "*)
    program=$(sed -n 's/.*"when": \\([0-9]*\\).*/\\1/p' ${JOURNAL} 2> /dev/null | tail -1 || true)
    for file in "$FAKE"/db/*; do
      if [ "\${program:-0}" -gt "$(cat "$file")" ]; then echo "$program" > "$file"; fi
    done ;;
  # What the new version's api says about its companies; nothing from a
  # version before them.
  *" wget "*) cat "$FAKE/health" 2> /dev/null || true ;;
  *" ps -q "*) echo "id-$last" ;;
  *" config --images "*) echo "ghcr.io/example/gawd-api:test" ;;
  *" inspect -f "*) echo healthy ;;
esac
`;

const dirs: string[] = [];
let releases = "";

const gitEnv: NodeJS.ProcessEnv = { ...cleanEnv(), GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const git = (cwd: string, ...args: string[]) => {
  const result = spawnSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
    cwd,
    encoding: "utf8",
    env: gitEnv,
  });
  expect(result.status, `git ${args.join(" ")}: ${result.stderr}`).toBe(0);
  return result.stdout.trim();
};

const writeVersion = (dir: string, version: string, newest: number | null) => {
  copyScripts(dir, ["nav.sh", "backup-db.sh", "restore-db.sh"]);
  // What update_archive looks for in a version it can go to.
  writeFileSync(join(dir, "scripts", "installera-mac.sh"), "");
  writeFileSync(join(dir, ".gitignore"), ".env\n");
  writeFileSync(join(dir, ".env.example"), "NAV_VERSION=\nNAV_BACKUP_DIR=\n");
  writeFileSync(join(dir, "VERSION"), version);
  rmSync(join(dir, "packages"), { recursive: true, force: true });
  if (newest !== null) {
    mkdirSync(join(dir, "packages/db/drizzle/meta"), { recursive: true });
    const entries = [1780000000000, newest].map((when, idx) => ({ idx, version: "7", when, tag: `000${idx}_x`, breakpoints: true }));
    writeFileSync(join(dir, JOURNAL), JSON.stringify({ version: "7", dialect: "postgresql", entries }, null, 2));
  }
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
    git(origin, "archive", "--prefix=GAWD-ERP/", "-o", join(releases, `v${version}.tar.gz`), `v${version}`);
  }
  writeFileSync(join(releases, "latest.json"), '{\n  "tag_name": "v0.10.0"\n}\n');
});
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

type Kind = "git" | "arkiv";

const install = (kind: Kind, version: string, databases: Record<string, number | null>) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "gawd-uppdatera-")));
  dirs.push(home);
  const dir = join(home, "Nav-ERP");
  const bin = join(home, "bin");
  const fake = join(home, "docker");
  const backups = join(home, "backups/nav-erp");
  mkdirSync(bin);
  mkdirSync(join(fake, "db"), { recursive: true });
  if (kind === "git") {
    git(home, "clone", "--quiet", "--depth", "1", "--branch", `v${version}`, `file://${releases}/origin`, dir);
  } else {
    writeVersion(dir, version, VERSIONS[version]!);
  }
  writeFileSync(join(dir, ".env"), `NAV_VERSION=${version}\nJWT_SECRET=hemlig\n`);
  for (const [name, newest] of Object.entries(databases)) {
    if (newest !== null) writeFileSync(join(fake, "db", name), `${newest}\n`);
  }
  writeFileSync(join(fake, "calls"), "");
  writeFileSync(join(fake, "dump-end"), DUMP_END);
  executable(join(bin, "docker"), DOCKER);
  // `sudo` and `sg docker -c` just run the command.
  executable(join(bin, "sudo"), '#!/usr/bin/env bash\nexec "$@"\n');
  executable(join(bin, "sg"), '#!/usr/bin/env bash\nexec bash -c "$3"\n');
  symlinkSync(join(dir, "scripts/nav.sh"), join(bin, "gawd"));

  const env = {
    ...gitEnv,
    HOME: home,
    PATH: `${bin}:${process.env.PATH}`,
    FAKE: fake,
    NAV_LINK_DIRS: bin,
    NAV_ARCHIVE_URL: `file://${releases}/{ref}.tar.gz`,
    NAV_RELEASES_API: `file://${releases}/latest.json`,
    // The waits for a company to open, made short.
    NAV_LOOK_EVERY: "0.1",
    NAV_FAILED_PATIENCE: "1",
    NAV_OPEN_LIMIT: "5",
  };
  const shell = (line: string, input = "") => {
    const result = spawnSync("bash", ["-c", line], { cwd: home, encoding: "utf8", env, input });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
  };
  return {
    dir,
    fake,
    backups,
    shell,
    calls: () => readFileSync(join(fake, "calls"), "utf8"),
    database: (name: string) => Number(readFileSync(join(fake, "db", name), "utf8")),
    version: () => readFileSync(join(dir, "VERSION"), "utf8"),
    // Everything an update changes.
    state: () => ({
      version: readFileSync(join(dir, "VERSION"), "utf8"),
      env: readFileSync(join(dir, ".env"), "utf8"),
      directories: readdirSync(home).sort(),
      copies: existsSync(backups) ? readdirSync(backups) : [],
      databases: Object.fromEntries(readdirSync(join(fake, "db")).map((name) => [name, readFileSync(join(fake, "db", name), "utf8")])),
    }),
  };
};
type Installation = ReturnType<typeof install>;

const CHANGING = / (up|stop|pull|build|restart|down|pg_dump) /;
const expectUntouched = (installation: Installation, before: ReturnType<Installation["state"]>) => {
  expect(installation.state()).toEqual(before);
  expect(installation.calls().split("\n").filter((call) => CHANGING.test(` ${call} `))).toEqual([]);
};
// The lines the message says to run.
const commandsIn = (text: string) => [...text.matchAll(/^ {3}(sudo .+)$/gm)].map((match) => match[1]!);

describe.each<Kind>(["git", "arkiv"])("gawd uppdatera <version> (%s)", (kind) => {
  it("stops before anything has changed when the database is newer than the version", () => {
    const installation = install(kind, "0.9.1", { erp: MIDDLE });
    const before = installation.state();
    const run = installation.shell("gawd uppdatera 0.9.0");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Version 0.9.0 är för gammal för databasen, som en nyare version av gawd har ändrat. Ingenting är uppdaterat.");
    expect(run.stderr).toContain("Allt som skrivits in i gawd efter säkerhetskopian försvinner.");
    expect(run.output).not.toContain("Säkerhetskopierar databasen först");
    // One company: nothing about which.
    expect(run.output).not.toContain("Det gäller:");
    expectUntouched(installation, before);
  });

  it("goes to an older version with the same database, and to a newer one", () => {
    const installation = install(kind, "0.9.2", { erp: MIDDLE });
    const down = installation.shell("gawd uppdatera 0.9.1");
    expect(down.status, down.output).toBe(0);
    expect(installation.version()).toBe("0.9.1");
    expect(installation.state().env).toContain("NAV_VERSION=0.9.1");
    const up = installation.shell("gawd uppdatera 0.10.0");
    expect(up.status, up.output).toBe(0);
    expect(installation.version()).toBe("0.10.0");
    expect(installation.database("erp")).toBe(NEW);
    // The copy is taken before the new version starts.
    const calls = installation.calls();
    expect(calls.indexOf("pg_dump")).toBeGreaterThan(calls.indexOf("max(created_at)"));
    expect(calls.indexOf("up -d")).toBeGreaterThan(calls.indexOf("pg_dump"));
  });

  it("stops for a second company's newer database, and names it", () => {
    const installation = install(kind, "0.9.1", { erp: OLD, foretag_a1: OLD, foretag_b2: MIDDLE });
    const before = installation.state();
    const run = installation.shell("gawd uppdatera 0.9.0");
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/^Det gäller: foretag_b2$/m);
    const restores = commandsIn(run.stderr).filter((line) => line.includes("restore-db.sh"));
    expect(restores).toHaveLength(1);
    expect(restores[0]).toContain(`sudo env ERP_DB_NAME=foretag_b2 "${installation.dir}/scripts/restore-db.sh" "${installation.backups}/foretag_b2-`);
    expectUntouched(installation, before);
  });

  it.each([
    ["Postgres does not answer", { erp: MIDDLE }, true],
    ["there is no migration table", { erp: null }, false],
  ])("without an answer (%s) goes up but not down", (_why, databases, psqlFails) => {
    const installation = install(kind, "0.9.2", databases);
    if (psqlFails) writeFileSync(join(installation.fake, "psql-fails"), "");
    // pg_dump still works, so the backup is not what stops it.
    const before = installation.state();
    const down = installation.shell("gawd uppdatera 0.9.0");
    expect(down.status).toBe(1);
    expect(down.stderr).toContain("Databasen går inte att läsa, så det går inte att se om den passar version 0.9.0.");
    expect(down.stderr).toContain("Ingenting är uppdaterat.");
    expectUntouched(installation, before);
    if (!psqlFails) writeFileSync(join(installation.fake, "db", "erp"), "0\n");
    // 0.10.0 is newer than 0.9.2, though not in alphabetical order.
    const up = installation.shell("gawd uppdatera 0.10.0");
    expect(up.status, up.output).toBe(0);
    expect(installation.version()).toBe("0.10.0");
  });

  it("goes up but not down to a version without a journal", () => {
    const installation = install(kind, "0.9.2", { erp: MIDDLE });
    const before = installation.state();
    const down = installation.shell("gawd uppdatera 0.8.9");
    expect(down.status).toBe(1);
    expect(down.stderr).toContain("Version 0.8.9 saknar listan över databasens ändringar");
    expectUntouched(installation, before);
    const up = installation.shell("gawd uppdatera 0.9.3");
    expect(up.status, up.output).toBe(0);
    expect(installation.version()).toBe("0.9.3");
  });

  it("goes to the latest release also when the installed version is no number and Postgres does not answer", () => {
    const installation = install(kind, "0.9.2", { erp: MIDDLE });
    writeFileSync(join(installation.dir, ".env"), "NAV_VERSION=provgren\n");
    writeFileSync(join(installation.fake, "psql-fails"), "");
    // A named version might be a step back.
    expect(installation.shell("gawd uppdatera 0.9.1").status).toBe(1);
    expect(installation.version()).toBe("0.9.2");
    const run = installation.shell("gawd uppdatera");
    expect(run.status, run.output).toBe(0);
    expect(installation.version()).toBe("0.10.0");
  });

  it("changes nothing when the backup fails", () => {
    const installation = install(kind, "0.9.1", { erp: MIDDLE });
    writeFileSync(join(installation.fake, "pg_dump-fails"), "");
    const before = installation.state();
    const run = installation.shell("gawd uppdatera 0.10.0");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Säkerhetskopian misslyckades — ingenting är uppdaterat.");
    // backup-db.sh has made its empty directory.
    expect({ ...installation.state(), directories: [] }).toEqual({ ...before, directories: [] });
    expect(existsSync(`${installation.dir}.ny`)).toBe(false);
    expect(installation.calls()).not.toContain("up -d");
  });

  it("goes back with exactly the lines it shows", () => {
    const installation = install(kind, "0.9.0", { erp: OLD });
    expect(installation.shell("gawd uppdatera 0.9.1").status).toBe(0);
    expect(installation.database("erp")).toBe(MIDDLE);

    const stopped = installation.shell("gawd uppdatera 0.9.0");
    expect(stopped.status).toBe(1);
    const lines = commandsIn(stopped.stderr);
    expect(lines).toEqual([
      `sudo docker compose --project-directory "${installation.dir}" stop api web`,
      "sudo gawd säkerhetskopia",
      expect.stringMatching(new RegExp(`^sudo "${installation.dir}/scripts/restore-db.sh" "${installation.backups}/erp-[0-9_-]+\\.sql\\.gz"$`)),
      "sudo gawd uppdatera 0.9.0",
    ]);
    for (const line of lines) {
      const run = installation.shell(line, "ÅTERSTÄLL\n");
      expect(run.status, `${line}\n${run.output}`).toBe(0);
    }
    expect(installation.version()).toBe("0.9.0");
    expect(installation.database("erp")).toBe(OLD);
    // Step 2's copy, taken within the same minute as the others, is still there.
    const copies = readdirSync(installation.backups).map((name) => gunzipSync(readFileSync(join(installation.backups, name))).toString());
    expect(copies.filter((copy) => copy.includes(String(MIDDLE)))).toHaveLength(1);
    expect(copies.filter((copy) => copy.includes(String(OLD)))).toHaveLength(2);
  });

  it("stops again when gawd has started between the restore and the update", () => {
    const installation = install(kind, "0.9.0", { erp: OLD });
    expect(installation.shell("gawd uppdatera 0.9.1").status).toBe(0);
    const [stop, , restore] = commandsIn(installation.shell("gawd uppdatera 0.9.0").stderr);
    expect(installation.shell(stop!).status).toBe(0);
    expect(installation.shell(restore!, "ÅTERSTÄLL\n").status).toBe(0);
    expect(installation.database("erp")).toBe(OLD);
    expect(installation.shell("gawd starta").status).toBe(0);
    expect(installation.database("erp")).toBe(MIDDLE);
    expect(installation.shell("gawd uppdatera 0.9.0").status).toBe(1);
    expect(installation.version()).toBe("0.9.1");
  });

  it("saves every newer database, not only the first company's, before its copy is read in", () => {
    const installation = install(kind, "0.9.1", { erp: OLD, foretag_a1: OLD, foretag_b2: OLD });
    for (const name of ["erp", "foretag_b2"]) {
      expect(installation.shell(`ERP_DB_NAME=${name} gawd säkerhetskopia`).status).toBe(0);
      writeFileSync(join(installation.fake, "db", name), `${MIDDLE}\n`);
    }
    for (const line of commandsIn(installation.shell("gawd uppdatera 0.9.0").stderr)) {
      const run = installation.shell(line, "ÅTERSTÄLL\n");
      expect(run.status, `${line}\n${run.output}`).toBe(0);
    }
    expect(installation.version()).toBe("0.9.0");
    for (const name of ["erp", "foretag_b2"]) {
      expect(installation.database(name)).toBe(OLD);
      const newer = readdirSync(installation.backups).filter(
        (file) => file.startsWith(`${name}-`) && gunzipSync(readFileSync(join(installation.backups, file))).toString().includes(String(MIDDLE))
      );
      // Without ERP_DB_NAME the first line saves every company.
      expect(newer.length, name).toBeGreaterThanOrEqual(1);
    }
  });

  it("shows the newest copy that fits, and saving the database first does not clear it away", () => {
    const installation = install(kind, "0.9.1", { erp: OLD });
    const copy = (newest: number, name: string, daysOld: number) => {
      writeFileSync(join(installation.fake, "db", "erp"), `${newest}\n`);
      const before = existsSync(installation.backups) ? readdirSync(installation.backups) : [];
      expect(installation.shell("ERP_BACKUP_RETENTION_DAYS=9999 gawd säkerhetskopia").status).toBe(0);
      const made = readdirSync(installation.backups).find((file) => !before.includes(file))!;
      renameSync(join(installation.backups, made), join(installation.backups, name));
      const time = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
      utimesSync(join(installation.backups, name), time, time);
    };
    // No nightly backup here, so nothing has cleared the old ones away.
    copy(OLD, "erp-2026-01-01_0230.sql.gz", 60);
    copy(OLD, "erp-2026-01-21_0230.sql.gz", 40);
    copy(MIDDLE, "erp-2026-01-31_0230.sql.gz", 30);
    const lines = commandsIn(installation.shell("gawd uppdatera 0.9.0").stderr);
    expect(lines[2]).toContain('/erp-2026-01-21_0230.sql.gz"');
    for (const line of lines) {
      const run = installation.shell(line, "ÅTERSTÄLL\n");
      expect(run.status, `${line}\n${run.output}`).toBe(0);
    }
    expect(installation.version()).toBe("0.9.0");
    expect(installation.database("erp")).toBe(OLD);
  });

  it("keeps old copies through step 2 when the one to read in is older than four weeks, in its one line", () => {
    const installation = install(kind, "0.9.1", { erp: OLD, foretag_b2: OLD });
    expect(installation.shell("gawd säkerhetskopia").status).toBe(0);
    const old = readdirSync(installation.backups).find((file) => file.startsWith("foretag_b2-"))!;
    const time = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000);
    utimesSync(join(installation.backups, old), time, time);
    for (const name of ["erp", "foretag_b2"]) writeFileSync(join(installation.fake, "db", name), `${MIDDLE}\n`);
    const lines = commandsIn(installation.shell("gawd uppdatera 0.9.0").stderr);
    // One line saves every company; one line per company reads its copy in.
    expect(lines.filter((line) => line.includes("säkerhetskopia"))).toEqual(["sudo env ERP_BACKUP_RETENTION_DAYS=9999 gawd säkerhetskopia"]);
    expect(lines.filter((line) => line.includes("restore-db.sh"))).toHaveLength(2);
    expect(lines.some((line) => line.includes("återställ"))).toBe(false);
  });

  it("keeps the previous version's images and says which company when one does not open after the update", () => {
    const installation = install(kind, "0.9.0", { erp: OLD, foretag_b2: OLD });
    const health = (b2: string) =>
      writeFileSync(join(installation.fake, "health"), `{"status":"ok","version":"0.9.1","companies":[{"code":"1","state":"open"},{"code":"b2","state":"${b2}"}]}`);
    health("failed");
    const run = installation.shell("gawd uppdatera 0.9.1");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Version 0.9.1 är installerad, men företag b2 gick inte att öppna med den. De andra företagen är igång.");
    expect(run.stderr).toContain("Se varför med: sudo gawd loggar api");
    expect(run.stderr).toContain(`säkerhetskopian från före uppdateringen ligger i ${installation.backups}`);
    expect(run.stdout).not.toContain("gawd är uppdaterat");
    expect(installation.calls()).not.toMatch(/image (rm|prune)/);
    // The lock is let go of.
    expect(existsSync(join(installation.backups, ".gawd-las"))).toBe(false);

    health("open");
    const up = installation.shell("gawd uppdatera 0.9.2");
    expect(up.status, up.output).toBe(0);
    expect(installation.calls()).toMatch(/image prune/);
  });

  it("does not update while a restore holds the lock", () => {
    const installation = install(kind, "0.9.0", { erp: OLD });
    const lock = join(installation.backups, ".gawd-las");
    mkdirSync(lock, { recursive: true });
    writeFileSync(join(lock, "agare"), `${process.pid}\n\n2026-12-25 02:30\nsudo gawd återställ\n`);
    const before = installation.state();
    const run = installation.shell("gawd uppdatera 0.9.1");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("sudo gawd återställ körs redan, sedan 2026-12-25 02:30. Vänta tills det är klart.");
    expect(installation.state()).toEqual(before);
    expect(installation.calls()).not.toMatch(/pg_dump| up -d /);
  });

  it("says so when no backup is old enough", () => {
    const installation = install(kind, "0.9.1", { erp: MIDDLE });
    // This one has the newer database in it.
    expect(installation.shell("gawd säkerhetskopia").status).toBe(0);
    const run = installation.shell("gawd uppdatera 0.9.0");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`Ingen sådan kopia finns i ${installation.backups}`);
    expect(run.stderr).toContain(`"${installation.backups}/erp-ÅÅÅÅ-MM-DD_TTMM.sql.gz"`);
  });
});

describe("gawd uppdatera <version> på en Mac", () => {
  it("shows the lines without sudo", () => {
    const installation = install("arkiv", "0.9.1", { erp: MIDDLE });
    executable(join(installation.dir, "../bin/uname"), "#!/usr/bin/env bash\necho Darwin\n");
    const run = installation.shell("gawd uppdatera 0.9.0");
    expect(run.status).toBe(1);
    expect(run.stderr).not.toContain("sudo");
    expect(run.stderr).toContain(`\n   docker compose --project-directory "${installation.dir}" stop api web\n`);
    expect(run.stderr).toContain("\n   gawd uppdatera 0.9.0\n");
  });
});

describe("the check's own parts", () => {
  const nav = read("scripts/nav.sh");
  const setting = (name: string) => new RegExp(`^${name}="(.+)"$`, "m").exec(nav)![1]!;

  it("asks the database what runMigrations writes there", async () => {
    const client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
    try {
      const [migrated] = await client.unsafe(setting("MIGRATED_SQL"));
      const { entries } = JSON.parse(read(JOURNAL)) as { entries: { when: number }[] };
      expect(Number(Object.values(migrated!)[0])).toBe(entries.at(-1)!.when);
      const companies = await client.unsafe(setting("COMPANIES_SQL"));
      for (const { datname } of companies) expect(datname).toMatch(/^foretag_/);
    } finally {
      await client.end();
    }
  });

  it("reads the real journal's newest when", () => {
    const { entries } = JSON.parse(read(JOURNAL)) as { entries: { when: number }[] };
    const start = nav.indexOf("newest_when() {");
    const body = nav.slice(start, nav.indexOf("\n}\n", start) + 3);
    for (const journal of [read(JOURNAL), JSON.stringify({ entries })]) {
      const run = spawnSync("bash", ["-c", `${body}\nnewest_when`], { encoding: "utf8", input: journal });
      expect(run.stdout.trim()).toBe(String(entries.at(-1)!.when));
    }
  });
});
