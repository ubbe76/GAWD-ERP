import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { DUMP_END } from "./helpers/installation-scripts";
import { FIRST, publishVersion, standInInstallation, until, type Facts, type StandInInstallation } from "./helpers/stand-in-installation";

// `gawd titta` (scripts/lib/titta.sh): an old backup is opened beside gawd, to
// look at. The scripts run for real, on a terminal where that matters; docker
// is a stand-in (helpers/stand-in-docker-titta.sh), where a container and a
// network are files. What is tested is that gawd is left alone, that the copy
// cannot be reached or seen by more than it should, and above all that it is
// gone afterwards, whatever ended it.
//
// With real containers: scripts/lib/prova-drift.sh.

const installations: StandInInstallation[] = [];
const terminals: Terminal[] = [];
const installation = (...args: Parameters<typeof standInInstallation>) => {
  const made = standInInstallation(...args);
  // The computer that runs the tests may be short of memory itself.
  made.env.NAV_MEMINFO = join(made.home, "meminfo");
  installations.push(made);
  return made;
};
afterAll(async () => {
  // A terminal that closes makes the script put away the copy: wait for it,
  // or it writes in the folder that is being removed.
  for (const terminal of terminals) terminal.close();
  await Promise.all(terminals.map((terminal) => terminal.done));
  for (const made of installations) made.remove();
});

const OLD: Facts = { id: "id-verkstad", users: 2, name: "Verkstad AB", changed: "2026-10-01 01:58" };
const FILE = "erp-2026-10-01_0230.sql.gz";
const OPEN = "Tryck Enter när du är klar.";
const GONE = "Kopian är borttagen.";

const there = (made: StandInInstallation) =>
  ["containers", "networks"].flatMap((kind) => {
    const directory = join(made.fake, "titta", kind);
    return existsSync(directory) ? readdirSync(directory).sort() : [];
  });
const EVERYTHING = ["gawd-titta-api", "gawd-titta-db", "gawd-titta-web", "gawd-titta", "gawd-titta-stangt"];
const container = (made: StandInInstallation, name: string) => readFileSync(join(made.fake, "titta/containers", name), "utf8");
// The process that waits for Enter.
const scriptOf = (made: StandInInstallation) => Number(/^label=(\d+) /m.exec(container(made, "gawd-titta-web"))![1]!);
// What a container was given with -e; it stays when the container is gone.
const environment = (made: StandInInstallation, name: string) =>
  Object.fromEntries(
    readFileSync(join(made.fake, "titta/environment", name), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)])
  );
const called = (made: StandInInstallation, pattern: RegExp) => made.calls().filter((call) => pattern.test(` ${call} `));

// Nothing of the copy is left, and gawd is as it was.
const expectTidy = (made: StandInInstallation) => {
  expect(there(made)).toEqual([]);
  expect(made.locked()).toBe(false);
  expect(made.databases()).toEqual(["erp"]);
  expect(made.database("erp")).toContain("users=3");
  expect(made.api()).toBe("running");
};

// A terminal of its own (a pty) with a line running on it. What is written to
// the driver is typed there; "\x04close" closes the terminal.
const PTY = `
import os, pty, select, signal, sys
pid, fd = pty.fork()
if pid == 0:
    for name in (signal.SIGINT, signal.SIGHUP, signal.SIGTERM):
        signal.signal(name, signal.SIG_DFL)
    os.execvp("bash", ["bash", "-c", sys.argv[1]])
typing = True
while True:
    ready, _, _ = select.select([fd] + ([0] if typing else []), [], [])
    if 0 in ready:
        typed = os.read(0, 4096)
        if not typed:
            typing = False
        elif typed == b"\\x04close":
            os.close(fd)
            break
        else:
            os.write(fd, typed)
    if fd in ready:
        try:
            data = os.read(fd, 4096)
        except OSError:
            break
        if not data:
            break
        os.write(1, data)
_, status = os.waitpid(pid, 0)
sys.exit(os.waitstatus_to_exitcode(status) % 256)
`;
interface Terminal {
  done: Promise<number | null>;
  output: () => string;
  shows: (text: string) => Promise<void>;
  type: (text: string) => void;
  close: () => void;
}
const terminal = (made: StandInInstallation, line: string, cwd = made.home): Terminal => {
  const env = { ...made.env };
  delete env.NAV_TTY;
  const child = spawn("python3", ["-c", PTY, line], { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (chunk) => (output += String(chunk).replaceAll("\r\n", "\n")));
  child.stderr.on("data", (chunk) => (output += String(chunk)));
  child.stdin.on("error", () => {});
  const opened: Terminal = {
    done: new Promise((resolve) => child.on("close", (status) => resolve(status))),
    output: () => output,
    shows: (text) => until(() => output.includes(text), `${JSON.stringify(text)} on the terminal`),
    type: (text) => child.stdin.write(text),
    close: () => child.stdin.write("\x04close"),
  };
  terminals.push(opened);
  return opened;
};
// A copy that is open, on its terminal.
const opened = async (made: StandInInstallation, file = FILE) => {
  if (!existsSync(join(made.backups, file))) made.copy(file, OLD);
  const at = terminal(made, `gawd titta ${file}`);
  await at.shows(OPEN);
  return at;
};
const PASSWORD = /Lösenord {2}(\d{4}-\d{4}-\d{4})\n/;

describe("gawd titta <fil>", () => {
  it("opens the copy beside gawd, says how it is reached, and removes it at Enter", async () => {
    const made = installation();
    const at = await opened(made);
    expect(there(made)).toEqual(EVERYTHING);
    // Not held for the hours it may be open.
    expect(made.locked()).toBe(false);
    at.type("\n");
    expect(await at.done).toBe(0);
    const password = PASSWORD.exec(at.output())![1]!;
    expect(at.output().replaceAll(/\x1b\[\d*m/g, "")).toBe(`gawd fungerar som vanligt medan kopian öppnas. Det tar ungefär en halv minut, längre för en stor eller gammal kopia.
Läser in ${FILE}…
Startar kopian…

✓ Kopian från 2026-10-01 kl. 02.30 är öppen.

  Öppna     http://gawd.example:3001
  E-post    kopia@gawd.se
  Lösenord  ${password}

  Här går det bara att titta: inget sparas, och inget skickas från kopian.
  gawd fungerar som vanligt under tiden.

  Tryck Enter när du är klar. Då tas kopian bort.


✓ Kopian är borttagen.
`);
    expectTidy(made);
    // gawd's own: only asked which images it runs on.
    expect(called(made, /^ compose | exec /).filter((call) => !/gawd-titta|compose (ps -a -q|version)/.test(call))).toEqual([]);
  });

  it("gives the copy its own database, and an api that nothing reaches but its web", async () => {
    const made = installation();
    await opened(made);
    // The one that was read in, and made ready by the program.
    expect(readFileSync(join(made.fake, "titta/database"), "utf8")).toContain("users=2\n");
    expect(readFileSync(join(made.fake, "titta/database"), "utf8")).toContain("viewer=yes");
    expect(readFileSync(join(made.fake, "titta/networks/gawd-titta-stangt"), "utf8")).toContain("internal=yes");
    for (const name of ["gawd-titta-db", "gawd-titta-api"]) {
      expect(container(made, name)).toContain("networks= gawd-titta-stangt \n");
      expect(container(made, name)).toContain("port=\n");
    }
    expect(container(made, "gawd-titta-web")).toContain("networks= gawd-titta gawd-titta-stangt \n");
    const api = environment(made, "gawd-titta-api");
    expect(api).toMatchObject({ GAWD_KOPIA: "2026-10-01 02.30", WEB_ORIGIN: "http://gawd.example:3001", COOKIE_SECURE: "false", TZ: "Europe/Stockholm" });
    expect(api.DATABASE_URL).toMatch(/^postgresql:\/\/erp:[0-9a-f]{32}@gawd-titta-db:5432\/inlasning_erp$/);
    expect(environment(made, "gawd-titta-web")).toEqual({ GAWD_KOPIA: "2026-10-01 02.30", INTERNAL_API_URL: "http://api:4000", TZ: "Europe/Stockholm" });
    expect(container(made, "gawd-titta-api")).toContain("--network-alias api");
  });

  it("uses the images gawd runs on, never fetches one, and lets none of it take all the memory", () => {
    const made = installation();
    made.set("one-off");
    made.copy(FILE, OLD);
    const run = made.run(`gawd titta ${FILE}`);
    expect(run.status, run.output).toBe(0);
    const starts = called(made, /^ (run|create) /);
    expect(starts).toHaveLength(6);
    for (const call of starts) {
      expect(call).toContain("--rm --pull never --oom-score-adj 500 --label gawd.titta=");
      expect(call).toMatch(/ image-(api node|web|postgres)/);
      if (!call.includes("/proc/meminfo")) expect(call).toMatch(/ --memory \d+m /);
      // As in docker-compose.yml.
      if (!call.includes(" image-postgres")) expect(call).toContain("--security-opt no-new-privileges:true --cap-drop ALL");
    }
  });

  it("puts no password and no key in an argument, and makes new ones each time", () => {
    const made = installation();
    made.copy(FILE, OLD);
    const secrets = () => {
      const run = made.run(`gawd titta ${FILE}`);
      expect(run.status, run.output).toBe(0);
      const api = environment(made, "gawd-titta-api");
      const database = environment(made, "gawd-titta-db").POSTGRES_PASSWORD!;
      expect(api.DATABASE_URL).toContain(database);
      expect(api.JWT_SECRET).toMatch(/^[0-9a-f]{64}$/);
      expect(api.SECRETS_KEY).toMatch(/^[0-9a-f]{64}$/);
      return [PASSWORD.exec(run.stdout)![1]!, database, api.JWT_SECRET!, api.SECRETS_KEY!];
    };
    const both = [...secrets(), ...secrets()];
    expect(new Set(both).size).toBe(8);
    const calls = made.calls().join("\n");
    for (const secret of both) expect(calls).not.toContain(secret);
    // The person's password goes to the program that makes the account, not to
    // the api that runs.
    expect(Object.keys(environment(made, "gawd-titta-api"))).not.toContain("GAWD_KOPIA_LOSENORD");
    expect(made.files()).toEqual([FILE]);
  });

  it("is reached from the server alone when gawd has https, and says how from another computer", () => {
    const made = installation();
    writeFileSync(join(made.dir, ".env"), "NAV_VERSION=0.9.0\nWEB_ORIGIN=https://gawd.example.test\n");
    made.copy(FILE, OLD);
    const run = made.run(`gawd titta ${FILE}`);
    expect(run.status, run.output).toBe(0);
    expect(called(made, /^ create /)[0]).toContain(" -p 127.0.0.1:3001-3020:3000 ");
    // This window waits for Enter: the line has to go in another one.
    expect(run.stdout.replace(/ \S+@/, " anna@")).toContain(`
  gawd har https, och därför går kopian bara att öppna från den här servern.
  Sitter du vid en annan dator: låt det här fönstret vara. Öppna ett nytt fönster
  på din dator (PowerShell i Windows, Terminal på en Mac) och kör:

     ssh -L 3001:127.0.0.1:3001 anna@gawd.example.test

  Logga in som vanligt och låt det fönstret också vara öppet. Öppna sedan adressen
  i webbläsaren på din dator.

  Öppna     http://localhost:3001
`);
    expect(environment(made, "gawd-titta-api").WEB_ORIGIN).toBe("http://localhost:3001");
  });

  it.each([
    ["", "", "http://localhost:3001"],
    ["http://192.168.1.10:3000", "", "http://192.168.1.10:3001"],
    ["http://gawd.local", "80", "http://gawd.local:81"],
    ["http://verkstad:8080,http://192.168.1.10:8080", "8080", "http://verkstad:8081"],
    ["http://[fd00::10]:3000", "", "http://[fd00::10]:3001"],
  ])("with WEB_ORIGIN=%s and WEB_PORT=%s it is opened on %s", (origin, port, address) => {
    const made = installation();
    writeFileSync(join(made.dir, ".env"), `NAV_VERSION=0.9.0\nWEB_ORIGIN=${origin}\nWEB_PORT=${port}\n`);
    made.copy(FILE, OLD);
    const run = made.run(`gawd titta ${FILE}`);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain(`  Öppna     ${address}\n`);
    expect(run.stdout).not.toContain("ssh");
  });

  // As Compose takes it.
  it.each([
    ["127.0.0.1:3000", "http://localhost:3000", "127.0.0.1:3001-3020:3000", "http://localhost:3001"],
    ["[::1]:8080", "http://localhost:8080", "[::1]:8081-8100:3000", "http://localhost:8081"],
    ["192.168.1.10:3000", "http://192.168.1.10:3000", "192.168.1.10:3001-3020:3000", "http://192.168.1.10:3001"],
    ["192.168.1.10:3000", "https://gawd.example.test", "127.0.0.1:3001-3020:3000", "http://localhost:3001"],
  ])("with WEB_PORT=%s and WEB_ORIGIN=%s it is reached where gawd is", (port, origin, published, address) => {
    const made = installation();
    writeFileSync(join(made.dir, ".env"), `NAV_VERSION=0.9.0\nWEB_ORIGIN=${origin}\nWEB_PORT=${port}\n`);
    made.copy(FILE, OLD);
    const run = made.run(`gawd titta ${FILE}`);
    expect(run.status, run.output).toBe(0);
    expect(called(made, /^ create /)[0]).toContain(` -p ${published} `);
    expect(run.stdout).toContain(`  Öppna     ${address}\n`);
  });

  it("takes a port that is free, and says so when none is", () => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("titta-taken", "4");
    expect(made.run(`gawd titta ${FILE}`).stdout).toContain("  Öppna     http://gawd.example:3005\n");
    made.set("titta-taken", "20");
    const none = made.run(`gawd titta ${FILE}`);
    expect(none.status).toBe(1);
    expect(none.stderr).toContain("Kopian gick inte att öppna. Den behöver en ledig port mellan 3001 och 3020.");
    expectTidy(made);
  });

  it("takes the time from the file's name, and does without", () => {
    const made = installation();
    made.copy("nav-erp-2026-10-01_0315.sql.gz", OLD);
    expect(made.run("gawd titta nav-erp-2026-10-01_0315.sql.gz").stdout).toContain("Kopian från 2026-10-01 kl. 03.15 är öppen.");
    expect(environment(made, "gawd-titta-web").GAWD_KOPIA).toBe("2026-10-01 03.15");
    made.copy("kopia från i höstas.sql.gz", OLD);
    expect(made.run('gawd titta "kopia från i höstas.sql.gz"').stdout).toContain("✓ Kopian är öppen.");
    expect(environment(made, "gawd-titta-web").GAWD_KOPIA).toBe("1");
  });

  it("finds the file from where the person stands", () => {
    const made = installation();
    const elsewhere = join(made.home, "hämtat");
    made.copy(FILE, OLD, { directory: join(elsewhere, "ner") });
    const run = made.run(`gawd titta ner/${FILE}`, [], elsewhere);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("Kopian från 2026-10-01 kl. 02.30 är öppen.");
  });
});

describe("gawd titta, and how it ends", () => {
  it("removes the copy at Ctrl+C", async () => {
    const made = installation();
    const at = await opened(made);
    at.type("\x03");
    expect(await at.done).toBe(130);
    expect(at.output()).toContain(GONE);
    expectTidy(made);
  });

  // While what was typed before is read away: a read with a time limit, which
  // bash 5.2 does not survive when a trap ends the script inside it.
  it("removes the copy at Ctrl+C just when it has been opened", async () => {
    const made = installation();
    made.copy(FILE, OLD);
    // The removal lasts longer than that limit, as with real containers.
    made.set("titta-slow", "rm -f -v");
    const at = terminal(made, `gawd titta ${FILE}`);
    await at.shows("gawd fungerar som vanligt under tiden.");
    at.type("\x03");
    expect(await at.done).toBe(130);
    expect(at.output()).not.toContain(OPEN);
    expect(at.output()).toContain(GONE);
    expectTidy(made);
  });

  it("removes the copy also when it is killed just after it was told to end", async () => {
    const made = installation();
    const at = await opened(made);
    const script = scriptOf(made);
    made.set("titta-slow", "rm -f -v");
    process.kill(script, "SIGTERM");
    await until(() => made.calls().some((call) => call.startsWith("rm -f -v")), "the removal");
    process.kill(script, "SIGKILL");
    await at.done;
    await until(() => there(made).length === 0, "everything to be gone");
    expectTidy(made);
  });

  it("removes the copy when the terminal is closed", async () => {
    const made = installation();
    const at = await opened(made);
    at.close();
    // The signal, or the end of what it reads: whichever it meets first.
    expect([143, 0]).toContain(await at.done);
    expectTidy(made);
  });

  it.each([
    ["the database is started", "run -d --name gawd-titta-db"],
    ["the copy is read in", "exec -i gawd-titta-db psql"],
    ["the program prepares it", "kopia.js forbered"],
    ["the web is started", "start gawd-titta-web"],
    ["the api is started", "run -d --name gawd-titta-api"],
  ])("removes what there is at Ctrl+C while %s", async (_, call) => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("titta-slow", call);
    const at = terminal(made, `gawd titta ${FILE}`);
    await until(() => made.calls().some((line) => line.includes(call)), call);
    const before = made.calls().filter(Boolean).length;
    at.type("\x03");
    expect(await at.done).toBe(130);
    expect(at.output()).not.toContain(OPEN);
    // It stops there, and does not go on to the next step first.
    expect(made.calls().filter(Boolean).slice(before).filter((line) => / (run|create|start|exec) /.test(` ${line} `))).toEqual([]);
    expectTidy(made);
  });

  it("removes what Docker made just after Ctrl+C, when there was nothing yet", async () => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("titta-late", "/proc/meminfo");
    const at = terminal(made, `gawd titta ${FILE}`);
    await until(() => existsSync(join(made.fake, "titta/interrupt-now")), "the first container");
    at.type("\x03");
    expect(await at.done).toBe(130);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(called(made, /^ rm -f -v /)).toHaveLength(1);
    expectTidy(made);
  });

  it("does not take an Enter that was typed while the copy was opened", async () => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("titta-slow", "kopia.js forbered");
    const at = terminal(made, `gawd titta ${FILE}`);
    await at.shows("Läser in");
    at.type("\n\n");
    await at.shows(OPEN);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(there(made)).toEqual(EVERYTHING);
    at.type("\n");
    expect(await at.done).toBe(0);
    expectTidy(made);
  });

  it("closes a copy that was forgotten", async () => {
    const made = installation();
    made.env.NAV_TITTA_LIMIT = "1";
    const at = await opened(made);
    expect(await at.done).toBe(0);
    expect(at.output()).toContain("Kopian har varit öppen i 8 timmar och stängs nu.");
    expect(at.output()).toContain(GONE);
    expectTidy(made);
  });

  it.each([["gawd titta"], ["gawd status"]])("removes what a killed script left, at the next %s", async (command) => {
    const made = installation();
    const at = await opened(made);
    process.kill(scriptOf(made), "SIGKILL");
    await at.done;
    expect(there(made)).toEqual(EVERYTHING);
    const next = made.run(command === "gawd titta" ? `gawd titta ${FILE}` : command);
    expect(next.status, next.output).toBe(0);
    expect(next.stdout).not.toContain("redan");
    expectTidy(made);
  });

  it("says what removes the rest when Docker does not remove it", async () => {
    const made = installation();
    const at = await opened(made);
    made.set("titta-keeps", "rm -f -v");
    at.type("\n");
    expect(await at.done).toBe(0);
    expect(at.output()).toContain("Kopian gick inte att ta bort helt. Resten tas bort av: sudo gawd status");
    expect(at.output()).not.toContain(GONE);
    made.unset("titta-keeps");
    expect(made.run("gawd status").status).toBe(0);
    expectTidy(made);
  });
});

describe("while a copy is open", () => {
  const CLOSED_BY = "Den stängs med Enter i terminalen där den öppnades, av sig själv efter 8 timmar, eller nu med: sudo gawd titta --stäng";
  const ELSEWHERE = "Kopian stängdes från en annan terminal och är borttagen.";

  it.each([["--stäng"], ["--stang"]])("is closed from another terminal by gawd titta %s", async (option) => {
    const made = installation();
    const at = await opened(made);
    const run = made.run(`gawd titta ${option}`, null);
    expect(run.status, run.output).toBe(0);
    expect(run.output).toBe("✓ Den öppna kopian stängdes.\n");
    expect(await at.done).toBe(0);
    expect(at.output()).toContain(ELSEWHERE);
    expect(at.output()).not.toContain(GONE);
    expectTidy(made);
    const none = made.run(`gawd titta ${option}`, null);
    expect([none.status, none.output]).toEqual([0, "Ingen kopia är öppen.\n"]);
  });

  // Out of memory, or Docker was restarted.
  it.each([
    ["gawd status", "web"],
    ["gawd titta", "web"],
    ["gawd status", "api"],
  ])("is closed by %s when its %s is gone", async (command, name) => {
    const made = installation();
    const at = await opened(made);
    rmSync(join(made.fake, "titta/containers", `gawd-titta-${name}`));
    const run = made.run(command === "gawd titta" ? `gawd titta ${FILE}` : command);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("✓ Kopian som var öppen hade slutat fungera, och är stängd nu.\n");
    expect(run.output).not.toContain("redan");
    if (command === "gawd titta") expect(run.stdout).toContain("Kopian från 2026-10-01 kl. 02.30 är öppen.");
    expect(await at.done).toBe(0);
    expect(at.output()).toContain(ELSEWHERE);
    expectTidy(made);
  });

  it("is one at a time, and gawd status says where it is", async () => {
    const made = installation();
    const at = await opened(made);
    const second = made.run(`gawd titta ${FILE}`);
    expect(second.status).toBe(1);
    expect(second.stderr).toContain(`En kopia är redan öppen på http://gawd.example:3001. ${CLOSED_BY}\n`);
    expect(made.run("gawd status").stdout).toContain(`Kopian från 2026-10-01 kl. 02.30 är öppen på http://gawd.example:3001. ${CLOSED_BY}\n`);
    expect(there(made)).toEqual(EVERYTHING);
    at.type("\n");
    expect(await at.done).toBe(0);
    expect(made.run("gawd status").stdout).not.toContain("är öppen på");
  });

  it("is closed by gawd stoppa", async () => {
    const made = installation();
    const at = await opened(made);
    const run = made.run("gawd stoppa");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("Den öppna kopian stängdes.");
    expect(await at.done).toBe(0);
    expect(at.output()).toContain(ELSEWHERE);
    expect(there(made)).toEqual([]);
    expect(made.api()).toBe("stopped");
  });

  it("is closed by gawd uppdatera, before the images change", async () => {
    const made = installation();
    publishVersion(join(made.home, "versioner"), "9.9.9", null);
    const at = await opened(made);
    const run = made.run("gawd uppdatera 9.9.9");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("Den öppna kopian stängdes.");
    expect(await at.done).toBe(0);
    expect(there(made)).toEqual([]);
    const calls = made.calls();
    const first = (word: string) => calls.findIndex((call) => call.includes(word));
    expect(first("rm -f -v")).toBeGreaterThan(-1);
    expect(first("rm -f -v")).toBeLessThan(first("pull --quiet"));
  });

  it("is not opened while something else holds the lock, and holds it itself until it is open", async () => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("titta-slow", "kopia.js forbered");
    const at = terminal(made, `gawd titta ${FILE}`);
    await until(() => made.calls().some((call) => call.includes("kopia.js forbered")), "the preparation");
    // Not taken for one that has stopped, either.
    expect(made.run("gawd status").stdout).not.toContain("slutat fungera");
    for (const line of ["gawd uppdatera 9.9.9", "gawd stoppa", `gawd titta ${FILE}`, "gawd titta --stäng"]) {
      const run = made.run(line);
      expect(run.status, line).toBe(1);
      expect(run.stderr, line).toContain("sudo gawd titta");
    }
    await at.shows(OPEN);
    at.type("\n");
    expect(await at.done).toBe(0);
    expectTidy(made);
  });
});

describe("gawd titta stops, with nothing left,", () => {
  const refused = (made: StandInInstallation, line: string, typed: string[] | null = []) => {
    const run = made.run(line, typed);
    expect(run.status, run.output).toBe(1);
    expect(run.stdout).not.toContain("är öppen");
    expectTidy(made);
    return run;
  };

  it("at a file that is damaged, unpacked, of a whole server or not there", () => {
    const made = installation();
    made.copy("halv.sql.gz", OLD, { whole: false });
    expect(refused(made, "gawd titta halv.sql.gz").stderr).toContain("är inte en hel säkerhetskopia: den är skadad eller avbruten. Ingenting har ändrats.");
    writeFileSync(join(made.backups, "hel.sql"), DUMP_END);
    expect(refused(made, "gawd titta hel.sql").output).toContain(`   sudo gawd titta "${made.backups}/hel.sql.gz"`);
    made.copy("server.sql.gz", { ...OLD, extra: ["\\connect postgres"] });
    expect(refused(made, "gawd titta server.sql.gz").stderr).toContain("är en kopia av en hel databasserver");
    expect(refused(made, "gawd titta borta.sql.gz").stderr).toContain(`Hittar inte filen borta.sql.gz, varken här eller i ${made.backups}.`);
    expect(refused(made, "gawd titta min kopia.sql.gz").stderr).toContain('sudo gawd titta "min kopia.sql.gz"');
    expect(refused(made, "gawd titta --hjälp").stderr).toContain("Okänt val: --hjälp");
    expect(called(made, / (run|create) /)).toEqual([]);
  });

  it("at a copy that is not gawd's, and at one from a newer version", () => {
    const made = installation();
    made.copy("wiki.sql.gz", { ...OLD, extra: ["gawd=no"] });
    expect(refused(made, "gawd titta wiki.sql.gz").stderr).toContain("Kopian kommer inte från gawd.");
    made.copy("ny.sql.gz", { ...OLD, extra: ["newer=yes"] });
    expect(refused(made, "gawd titta ny.sql.gz").stderr).toContain("Kopian kommer från en nyare version av gawd än den som är installerad. Uppdatera gawd och försök igen.");
  });

  it("when only a part of it was read in, though nothing said so", () => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("load-cut");
    expect(refused(made, `gawd titta ${FILE}`).stderr).toContain(`Filen ${FILE} gick inte att läsa in.`);
  });

  it("at too little memory, where Docker is or where the script is", () => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("titta-memory", "512000");
    const docker = refused(made, `gawd titta ${FILE}`);
    expect(docker.stderr).toContain("Det finns för lite ledigt minne på");
    expect(docker.stderr).toContain("det behövs ungefär 700 MB och det finns 500 MB");
    // An LXC: the container sees the whole host, the script what it may use.
    made.unset("titta-memory");
    writeFileSync(join(made.home, "meminfo"), "MemTotal: 2000000 kB\nMemFree: 90000 kB\nMemAvailable: 307200 kB\n");
    expect(refused(made, `gawd titta ${FILE}`).stderr).toContain("det finns 300 MB");
    // An old kernel does not say what is available.
    writeFileSync(join(made.home, "meminfo"), "MemTotal: 2000000 kB\nMemFree: 90000 kB\nBuffers: 10240 kB\nCached: 104320 kB\n");
    expect(refused(made, `gawd titta ${FILE}`).stderr).toContain("det finns 200 MB");
    writeFileSync(join(made.home, "meminfo"), "MemTotal: 2000000 kB\nMemAvailable: 1000000 kB\n");
    expect(made.run(`gawd titta ${FILE}`).status).toBe(0);
    expect(called(made, / --name gawd-titta-db /)).toHaveLength(1);
  });

  it("at too little room on the disk", () => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("df", "Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 77777777 1000 102400 1% /var/lib/postgresql/data\n");
    expect(refused(made, `gawd titta ${FILE}`).stderr).toContain("Det finns för lite ledigt utrymme på disken för att läsa in kopian: det behövs ungefär 200 MB och det finns 100 MB.");
  });

  it.each([[""], ["utan titta"]])("at a version of gawd that cannot (%j)", (knob) => {
    const made = installation();
    made.copy(FILE, OLD);
    made.set("titta-old", knob);
    const run = refused(made, `gawd titta ${FILE}`);
    expect(run.stderr).toContain("Den här versionen av gawd kan inte öppna en kopia att titta i. Uppdatera först: sudo gawd uppdatera");
    expect(run.stderr).not.toMatch(/Cannot find module|Användning/);
  });

  it.each([["db", "Databasen åt kopian startade inte."], ["api", "Kopian stannade medan den startade."], ["web", "Kopian stannade medan den startade."]])(
    "when its %s ends while it starts",
    (name, message) => {
      const made = installation();
      made.copy(FILE, OLD);
      made.set("titta-dies", `gawd-titta-${name}`);
      expect(refused(made, `gawd titta ${FILE}`).stderr).toContain(message);
    }
  );

  it("without a terminal, or with a gawd that was never started", () => {
    const made = installation();
    made.copy(FILE, OLD);
    expect(refused(made, `gawd titta ${FILE}`, null).stderr).toContain("sudo gawd titta har kopian öppen tills du trycker Enter — kör kommandot i en terminal.");
    made.set("no-container");
    expect(refused(made, `gawd titta ${FILE}`).stderr).toContain("gawd har inte startats på");
    expect(called(made, / (run|create) /)).toEqual([]);
  });
});

describe("gawd titta alone", () => {
  it("shows the copies and the line to type, which works", () => {
    const made = installation();
    made.copy(FILE, OLD);
    made.copy("nav-erp-2026-10-02_0315.sql.gz", OLD);
    const shown = made.run("gawd titta", null);
    expect(shown.status, shown.output).toBe(0);
    expect(shown.stdout).toContain(`Säkerhetskopiorna i ${made.backups}:\n  2026-10-02 kl. 03.15`);
    const line = /^ {3}(sudo gawd titta .+)$/m.exec(shown.stdout)![1]!;
    expect(line).toBe("sudo gawd titta nav-erp-2026-10-02_0315.sql.gz");
    expect(called(made, / (run|create) /)).toEqual([]);
    expect(made.run(line).status).toBe(0);
  });

  it("says where older copies may be, when the copy outside the server is set up", () => {
    const made = installation();
    made.copy(FILE, OLD);
    expect(made.run("gawd titta").stdout).not.toContain("utanför servern");
    mkdirSync(join(made.home, ".config/nav-erp-backup"), { recursive: true });
    writeFileSync(join(made.home, ".config/nav-erp-backup/config"), "REMOTES=lager:Nav-ERP\n");
    expect(made.run("gawd titta").stdout).toContain("Äldre kopior kan finnas utanför servern. Visa dem med: sudo gawd extern lista\n");
  });

  it("is mentioned where a person is about to replace gawd by a copy", () => {
    const made = installation();
    made.copy(FILE, FIRST);
    expect(made.run("gawd återställ").stdout).toContain(`Vill du bara titta i en av dem, utan att röra gawd:\n   sudo gawd titta ${FILE}\n`);
  });
});
