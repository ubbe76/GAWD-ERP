import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { copyScripts } from "./helpers/installation-scripts";

// Installationsskriptet (scripts/installera.sh), kommandot gawd
// (scripts/nav.sh) och de färdigbyggda images (.github/workflows/images.yml),
// the user 2026-12-09: someone new to Linux and Docker should be able to
// install Nav with one command. The scripts were run end to end on a clean
// Ubuntu 24.04 and Debian 12 (systemd containers, see
// .claude/rules/system.md); this guards what ties them together.
//
// The Mac installer (scripts/installera-mac.sh, the user 2026-12-10) runs on
// the Mac's own bash 3.2 and BSD tools, and so do nav.sh and backup-db.sh
// there — the portability guard below keeps GNU-only and bash 4 constructs
// out of them. It was run end to end in a bash 3.2 container with Mac
// command stubs (.claude/rules/system.md).
//
// The Proxmox VE installer (scripts/installera-proxmox.sh, the user
// 2026-12-10) runs on the Proxmox host, creates an LXC container and runs
// installera.sh in it. It was run end to end on Proxmox VE 9.3 installed
// unattended in a KVM machine (.claude/rules/system.md).
//
// The Synology installer (scripts/installera-synology.sh, the user
// 2026-12-10, a DS723+) runs as root over SSH on DSM, with Container
// Manager's Docker, and installs a release archive like the Mac one. DSM
// mixes BusyBox and GNU tools. It was run end to end in a container playing
// a Synology (Docker 24.0.2, BusyBox, DSM's files; .claude/rules/system.md).

const root = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const installer = read("scripts/installera.sh");
const macInstaller = read("scripts/installera-mac.sh");
const proxmoxInstaller = read("scripts/installera-proxmox.sh");
const synologyInstaller = read("scripts/installera-synology.sh");
const nav = read("scripts/nav.sh");
const backup = read("scripts/backup-db.sh");
// What nav.sh sources: gawd återställ, the backup files' age and the lock.
const restoreLib = read("scripts/lib/aterstall.sh");
// gawd titta, which opens an old copy beside gawd.
const lookLib = read("scripts/lib/titta.sh");
// And gawd nödblad, the sheet to print.
const sheetLib = read("scripts/lib/nodblad.sh");
const compose = read("docker-compose.yml");
const workflow = read(".github/workflows/images.yml");
const envExample = read(".env.example");

// A function's body, from "name() {" to its closing brace at column 0.
const body = (script: string, name: string) => {
  const start = script.indexOf(`${name}() {`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  return script.slice(start, script.indexOf("\n}\n", start));
};

// A script's lines without the comment lines, numbered.
const code = (script: string) =>
  script
    .split("\n")
    .map((line, index) => ({ line, number: index + 1 }))
    .filter(({ line }) => !line.trim().startsWith("#"));
// What macOS's bash 3.2 and BSD tools lack — and the tools where GNU and
// BSD (or BusyBox) differ.
const FORBIDDEN: Array<[RegExp, string]> = [
  [/declare -A|local -A|typeset -A/, "associative array (bash 4)"],
  [/\$\{[A-Za-z_][A-Za-z0-9_]*(,,|\^\^|,|\^)\}/, "case modification ${x,,} (bash 4)"],
  [/\b(mapfile|readarray|coproc)\b/, "bash 4 builtin"],
  [/\|&/, "|& (bash 4)"],
  [/;;&|;&\s*$/, "case fall-through (bash 4)"],
  [/\blocal -n\b|declare -n/, "nameref (bash 4.3)"],
  [/\bsed -i\b/, "sed -i (GNU and BSD differ)"],
  [/\bstat -c\b/, "stat -c (GNU)"],
  [/\bdate -I/, "date -I (GNU)"],
  [/\breadlink -f\b/, "readlink -f (GNU, old macOS)"],
  [/\bsort -V\b/, "sort -V"],
  [/\b(getent|runuser|useradd|apt-get|systemctl)\b/, "Linux only"],
];
const forbiddenIn = (path: string, script: string, allowed: RegExp[] = []) => {
  const found: string[] = [];
  for (const { line, number } of code(script)) {
    if (allowed.some((pattern) => pattern.test(line))) continue;
    for (const [pattern, what] of FORBIDDEN) if (pattern.test(line)) found.push(`${path}:${number} ${what}: ${line.trim()}`);
  }
  return found;
};

describe("installationsskriptet", () => {
  it("names the images the workflow publishes, at the version in .env", () => {
    for (const image of ["api", "web"]) {
      expect(compose).toContain(`image: ghcr.io/ubbe76/nav-erp-${image}:\${NAV_VERSION:-latest}`);
      expect(existsSync(new URL(`apps/${image}/Dockerfile`, root))).toBe(true);
    }
    expect(workflow).toMatch(/image: \[api, web\]/);
    expect(workflow).toContain("nav-erp-${{ matrix.image }}");
    expect(workflow).toContain("file: apps/${{ matrix.image }}/Dockerfile");
    expect(workflow).toMatch(/platform: \[linux\/amd64, linux\/arm64\]/);
    // A version tag publishes; latest only for a release without suffix.
    expect(workflow).toMatch(/tags: \["v\*"\]/);
    expect(workflow).toContain("latest=auto");
    expect(compose).toContain('"${WEB_PORT:-3000}:3000"');
  });

  it("lets the api migrate an empty database before compose gives up on it", () => {
    const api = compose.slice(compose.indexOf("\n  api:"), compose.indexOf("\n  web:"));
    expect(api).toMatch(/healthcheck:[\s\S]*start_period: 10m/);
  });

  it("writes only keys .env.example documents — the same on Linux and the Mac", () => {
    const keys = (script: string) => [...script.matchAll(/^set_env ([A-Z_]+) /gm)].map((m) => m[1]!);
    const written = keys(installer);
    expect(written).toEqual(
      expect.arrayContaining([
        "POSTGRES_PASSWORD",
        "JWT_SECRET",
        "SECRETS_KEY",
        "SETUP_CODE",
        "WEB_ORIGIN",
        "COOKIE_SECURE",
        "WEB_PORT",
        "API_PORT",
        "POSTGRES_PORT",
        "NAV_VERSION",
      ])
    );
    expect(new Set(keys(macInstaller))).toEqual(new Set(written));
    // The Synology's backups go beside the installation, on the volume.
    expect(new Set(keys(synologyInstaller))).toEqual(new Set([...written, "NAV_BACKUP_DIR"]));
    for (const key of [...written, "NAV_BACKUP_DIR"]) expect(envExample).toMatch(new RegExp(`^${key}=`, "m"));
  });

  it("publishes the database and the API on the loopback at the ports .env names", () => {
    // Another PostgreSQL (Homebrew on a Mac) on 5432 would stop the start —
    // the installers pick free ports and write them.
    expect(compose).toContain('"127.0.0.1:${POSTGRES_PORT:-5432}:5432"');
    expect(compose).toContain('"127.0.0.1:${API_PORT:-4000}:4000"');
    for (const script of [installer, macInstaller, synologyInstaller]) {
      expect(script).toContain("POSTGRES_PORT=$(free_port 5432)");
      expect(script).toContain("API_PORT=$(free_port 4000)");
    }
  });

  it.each([
    ["installera.sh", installer],
    ["installera-mac.sh", macInstaller],
    ["installera-synology.sh", synologyInstaller],
  ])("%s never touches an existing installation's .env", (_name, script) => {
    const check = script.indexOf('if [ -f "$NAV_DIR/.env" ]; then');
    const copy = script.indexOf('cp "$NAV_DIR/.env.example" "$NAV_DIR/.env"');
    expect(check).toBeGreaterThan(0);
    expect(copy).toBeGreaterThan(check);
    expect(script.slice(check, script.indexOf("\nfi\n", check))).toContain("exit 0");
  });

  it.each([
    ["installera.sh", installer],
    ["installera-mac.sh", macInstaller],
    ["installera-proxmox.sh", proxmoxInstaller],
    ["installera-synology.sh", synologyInstaller],
  ])("%s asks on the terminal, not on stdin (curl … | bash), and gives commands no input", (_name, script) => {
    const reads = script.split("\n").filter((line) => /\bread\b/.test(line) && !line.trim().startsWith("#"));
    expect(reads.length).toBeGreaterThan(0);
    for (const line of reads) expect(line).toContain("< /dev/tty");
    expect(script).toContain('if ! "$@" < /dev/null >> "$LOG" 2>&1; then');
  });

  it("reads os-release in a subshell — it defines VERSION", () => {
    expect(installer).not.toMatch(/^\. \/etc\/os-release/m);
    expect(installer).toMatch(/eval "\$\(\n\s+# shellcheck disable=SC1091\n\s+\. \/etc\/os-release/);
  });

  it("checks for the images rather than trusting docker compose pull", () => {
    for (const script of [installer, macInstaller, synologyInstaller, nav]) {
      expect(script).toContain("docker compose config --images api web");
      expect(script).toContain("up -d --no-build");
    }
  });

  it.each(["scripts/installera.sh", "scripts/installera-mac.sh", "scripts/installera-proxmox.sh", "scripts/installera-synology.sh", "scripts/nav.sh"])(
    "%s is executable bash that parses",
    (path) => {
    const text = read(path);
    expect(text.startsWith("#!/usr/bin/env bash\n")).toBe(true);
    expect(text).toContain("set -euo pipefail");
    expect(statSync(new URL(path, root)).mode & 0o111).not.toBe(0);
    const syntax = spawnSync("bash", ["-n", new URL(path, root).pathname], { encoding: "utf8" });
    expect(syntax.status, syntax.stderr).toBe(0);
    }
  );

  it("gawd answers every command its help names", () => {
    const help = body(nav, "cmd_hjalp");
    const commands = [...help.matchAll(/\$NAV_CMD ([a-zåäö-]+)/g)].map((m) => m[1]!);
    expect(new Set(commands)).toEqual(
      new Set([
        "status",
        "uppdatera",
        "säkerhetskopia",
        "återställ",
        "titta",
        "loggar",
        "starta",
        "stoppa",
        "omstart",
        "kod",
        "adress",
        "version",
        "exempeldata",
        "börja-om",
        "extern",
        "nödblad",
      ])
    );
    const dispatch = nav.slice(nav.lastIndexOf('case "${1:-hjälp}" in'));
    for (const command of commands) expect(dispatch).toMatch(new RegExp(`(^|\\n)\\s+(\\S+ \\| )*${command}( \\||\\))`));
  });
});

// The user 2026-12-24: the account is called gawd in new installations. One
// made before keeps naverp — its cron, files and backups belong to it.
describe("servicekontot", () => {
  const dir = mkdtempSync(join(tmpdir(), "nav-account-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  // The script's own lines, with a directory of the test's as /home.
  const start = installer.indexOf("\nNAV_USER=");
  const lines = installer.slice(start, installer.indexOf("\nREPO_URL=", start)).replaceAll("/home/", `${dir}/`);
  const chosen = () => {
    const result = spawnSync("bash", ["-c", `set -euo pipefail\n${lines}\necho "$NAV_USER $NAV_DIR"`], { encoding: "utf8" });
    expect(result.status, result.stderr).toBe(0);
    return result.stdout.trim();
  };

  it("is gawd in a new installation, also next to an account naverp without one", () => {
    expect(chosen()).toBe(`gawd ${dir}/gawd/Nav-ERP`);
    mkdirSync(join(dir, "naverp"), { recursive: true });
    expect(chosen()).toBe(`gawd ${dir}/gawd/Nav-ERP`);
  });

  it("stays naverp where gawd is installed under it, so a second run finds that installation", () => {
    mkdirSync(join(dir, "naverp", "Nav-ERP"), { recursive: true });
    writeFileSync(join(dir, "naverp", "Nav-ERP", ".env"), "NAV_VERSION=0.8.56\n");
    expect(chosen()).toBe(`naverp ${dir}/naverp/Nav-ERP`);
    expect(installer.indexOf('if [ -f "$NAV_DIR/.env" ]; then')).toBeLessThan(installer.indexOf("useradd"));
  });

  it("has the same name in the installers, the README and the manual", () => {
    expect(proxmoxInstaller).toContain("/home/gawd/Nav-ERP/.env");
    expect(read("README.md")).toContain("sudo usermod -aG docker gawd");
    const manual = read("docs/manual/drift-utveckling.md");
    // Not `cd /home/gawd/Nav-ERP && …`: Ubuntu's home directories are closed
    // to other accounts, so an administrator's cd is refused.
    expect(manual).not.toMatch(/^cd \/home\//m);
    for (const command of ["sudo docker compose --project-directory /home/gawd/Nav-ERP down", "sudo crontab -u gawd -r", "sudo userdel --remove gawd"]) {
      expect(manual).toContain(command);
    }
  });
});

// The dumps are not encrypted and hold everything in gawd. The user 2026-12-27:
// a new installation should have them locked from the start.
describe("mappen med säkerhetskopiorna", () => {
  const dir = mkdtempSync(join(tmpdir(), "nav-backups-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  // Each installer's own lines, from the one that makes the directory.
  it.each([
    ["installera.sh", installer, 'as_user mkdir -p "$NAV_HOME/backups/nav-erp"', "\nCRON_LINE=", "backups/nav-erp"],
    ["installera-mac.sh", macInstaller, 'mkdir -p "$LAUNCH_AGENTS"', "\n# Loads a job", "backups/nav-erp"],
    ["installera-synology.sh", synologyInstaller, 'mkdir -p "$BACKUP_DIR"', "\nrun ", "synology-backups"],
  ])("%s locks it to the account that runs gawd", (name, script, from, to, made) => {
    const home = join(dir, name);
    mkdirSync(home);
    const start = script.indexOf(from);
    expect(start).toBeGreaterThan(0);
    const lines = script.slice(start, script.indexOf(to, start));
    const result = spawnSync("bash", ["-c", `set -euo pipefail\numask 022\nas_user() { "$@"; }\n${lines}`], {
      encoding: "utf8",
      env: { ...process.env, HOME: home, NAV_HOME: home, LAUNCH_AGENTS: join(home, "agents"), BACKUP_DIR: join(home, "synology-backups") },
    });
    expect(result.status, result.stderr).toBe(0);
    expect((statSync(join(home, made)).mode & 0o777).toString(8)).toBe("700");
  });

  it("is made and locked by hand too, before the line in crontab that writes its log there", () => {
    const line = "mkdir -p ~/backups/nav-erp && chmod 700 ~/backups/nav-erp";
    for (const path of ["README.md", "docs/manual/drift-utveckling.md"]) {
      const text = read(path);
      expect(text.indexOf(line), path).toBeGreaterThan(0);
      expect(text.indexOf(line), path).toBeLessThan(text.indexOf("30 2 * * * /home/gawd/Nav-ERP/scripts/backup-db.sh"));
    }
  });

  it("is left as it is where gawd is installed already", () => {
    for (const script of [nav, backup, restoreLib]) expect(script).not.toMatch(/chmod/);
  });
});

describe("exempeldata och börja om (gawd)", () => {
  // The user 2026-12-10: exempeldata out of the web app, into a command.
  const build = read("apps/api/build.mjs");
  const dockerfile = read("apps/api/Dockerfile");

  it("runs the api image's own command, which build.mjs bundles next to the server", () => {
    expect(build).toMatch(/entryPoints: \{[^}]*\bexempeldata: "src\/cli\/exempeldata\.ts"/);
    expect(build).toContain('outdir: "dist"');
    expect(existsSync(new URL("apps/api/src/cli/exempeldata.ts", root))).toBe(true);
    expect(dockerfile).toContain("COPY --from=build /app/apps/api/dist ./apps/api/dist");
    expect(dockerfile).toContain("node apps/api/dist/server.js");
    expect(body(nav, "cmd_exempeldata")).toContain("docker compose exec -T api node apps/api/dist/exempeldata.js");
  });

  it("empties the database only after RADERA on the terminal and a backup", () => {
    const reset = body(nav, "cmd_borja_om");
    const typed = reset.indexOf('[ "$answer" = RADERA ] || die');
    const backedUp = reset.indexOf('"$NAV_DIR/scripts/backup-db.sh" || die');
    const emptied = reset.indexOf("docker compose down -v");
    expect(reset).toContain("IFS= read -r answer < /dev/tty");
    expect(typed).toBeGreaterThan(0);
    expect(backedUp).toBeGreaterThan(typed);
    expect(emptied).toBeGreaterThan(backedUp);
    // The only `down -v` in the scripts.
    for (const script of [installer, macInstaller, synologyInstaller, nav.replace(reset, ""), backup, restoreLib, lookLib]) expect(script).not.toContain("down -v");
  });

  it("removes the previous versions' images after an update, never the running ones", () => {
    expect(body(nav, "cmd_uppdatera")).toContain("prune_old_images");
    const prune = body(nav, "prune_old_images");
    expect(prune).toContain('keep=" $(docker compose config --images api web');
    expect(prune).toContain(`*" $image "*) ;;`);
  });
});

describe("installationen på Mac", () => {
  // The scripts a Mac runs: its own bash 3.2 and BSD userland. Comment lines
  // are skipped; nav.sh's Linux-only lines: switching to the owner with runuser (behind
  // its check), the git checkout's release lookup and Linux's advice when
  // Docker does not answer. And the two helpers that only the root branch
  // behind that check calls, and root's look for another account's settings
  // for the copy outside the server, behind a check of its own.
  const LINUX_ONLY_IN_NAV = [
    /^\s+command -v getent > \/dev\/null 2>&1 \|\| return 0$/,
    /^\s+done < <\(getent passwd\)$/,
    /^\s+if command -v runuser > \/dev\/null 2>&1; then$/,
    /^\s+exec runuser /,
    /^owner_home\(\) \{ getent passwd /,
    /^as_owner\(\) \{ runuser -u /,
    /sort -V/,
    /Starta det med: sudo systemctl start docker"$/,
  ];

  it.each([
    ["scripts/installera-mac.sh", macInstaller],
    ["scripts/nav.sh", nav],
    ["scripts/backup-db.sh", backup],
    ["scripts/lib/aterstall.sh", restoreLib],
    ["scripts/lib/titta.sh", lookLib],
    ["scripts/lib/nodblad.sh", sheetLib],
    // One of the lines nav.sh shows for going back a version.
    ["scripts/restore-db.sh", read("scripts/restore-db.sh")],
  ])("%s uses only what macOS's bash 3.2 and BSD tools have", (path, script) => {
    const allowed: Record<string, RegExp[]> = {
      "scripts/nav.sh": LINUX_ONLY_IN_NAV,
      // A line of the sheet, for the person to type on a new Synology.
      "scripts/lib/nodblad.sh": [/^\s+printf ".*\\n {6}sudo sed -i 's\/\^SECRETS_KEY=/],
    };
    expect(forbiddenIn(path, script, allowed[path] ?? [])).toEqual([]);
  });

  it("keeps nav.sh's Linux-only lines behind their checks", () => {
    const switched = /if command -v runuser > \/dev\/null 2>&1; then\n([\s\S]*?)\n\s+exec runuser /.exec(nav);
    expect(switched).not.toBeNull();
    // Between the check and the switch: only the look at the file named to
    // `återställ` or `titta`, which the owner may not be able to read.
    expect(switched![1]!.split("\n").map((line) => line.trim())).toEqual([
      'case "${1:-}" in',
      'återställ | aterstall | titta) if [ $# = 2 ]; then refuse_unreadable_copy "$1" "$2"; fi ;;',
      "esac",
    ]);
    // The helpers with Linux's commands are used by that look alone.
    const callers = code(nav).filter(({ line }) => /\b(as_owner|owner_home)\b/.test(line) && !/^(as_owner|owner_home)\(\)/.test(line));
    const look = body(nav, "refuse_unreadable_copy");
    for (const { line } of callers) expect(look.includes(line) || line.includes("exec runuser "), line).toBe(true);
    const latest = body(nav, "latest_release");
    expect(latest.indexOf("if [ -d .git ]; then")).toBeGreaterThanOrEqual(0);
    expect(latest.indexOf("if [ -d .git ]; then")).toBeLessThan(latest.indexOf("sort -V"));
    expect(latest.indexOf("sort -V")).toBeLessThan(latest.indexOf("else"));
  });

  it("never runs git on a Mac — without Xcode's tools the git command opens an installation dialog", () => {
    const gitLines = (script: string) => code(script).filter(({ line }) => /(^|[\s;&|(])git\s/.test(line));
    expect(gitLines(macInstaller)).toEqual([]);
    // nav.sh: git only in the checkout's function and behind [ -d .git ].
    const checkout = body(nav, "update_checkout");
    const latest = body(nav, "latest_release");
    const gitPart = latest.slice(latest.indexOf("if [ -d .git ]; then"), latest.indexOf("else"));
    const lines = nav.split("\n");
    for (const { line, number } of gitLines(nav)) {
      // The line itself or one of the two before it tests [ -d .git ].
      const behindCheck = lines.slice(Math.max(0, number - 3), number).some((near) => near.includes("-d .git"));
      expect(checkout.includes(line) || gitPart.includes(line) || behindCheck, line).toBe(true);
    }
    expect(nav).toMatch(/if \[ -d \.git \]; then\n\s+update_checkout "\$target"\n\s+else\n\s+update_archive "\$target"/);
    expect(nav).toMatch(/if \[ -z "\$tag" \] && \[ -d \.git \]; then\n\s+tag=\$\(git describe/);
  });

  it("updates only to a version that has the Mac installer, keeping the directory's name", () => {
    expect(macInstaller).toContain('[ -f "$NAV_DIR/scripts/installera-mac.sh" ] ||');
    const update = body(nav, "update_archive");
    expect(update).toContain("local installer=installera-mac.sh platform=Mac");
    expect(update).toContain('if [ ! -f "$new/scripts/$installer" ]; then');
    // The compose project — and its database volume — follow the
    // directory's name; the shell must leave the directory that moved.
    expect(nav).toContain('mv "$NAV_DIR" "$old"\n  mv "$new" "$NAV_DIR"\n  # This shell stood in the directory that moved.\n  cd "$NAV_DIR"');
  });

  it("starts Docker Desktop at login and backs up nightly with launchd, Docker on its PATH", () => {
    expect(macInstaller).toContain("<string>/usr/bin/open</string>");
    expect(macInstaller).toContain("<string>$NAV_DIR/scripts/backup-db.sh</string>");
    expect(macInstaller).toMatch(/<key>PATH<\/key>\n\s+<string>\/usr\/local\/bin:\$HOME\/\.docker\/bin:/);
    expect(macInstaller).toMatch(/<key>Hour<\/key>\n\s+<integer>2<\/integer>\n\s+<key>Minute<\/key>\n\s+<integer>30<\/integer>/);
    // A Mac has no sg; Docker Desktop's socket is the user's own (and root,
    // on a Synology, needs no group).
    expect(backup).toContain('if [ "$(id -u)" != 0 ] && command -v sg > /dev/null 2>&1; then');
  });

  it("refuses root and accepts Docker's terms only with the user's own yes", () => {
    expect(macInstaller).toMatch(/\[ "\$\(id -u\)" != 0 \] \|\| \{/);
    const install = macInstaller.slice(macInstaller.indexOf('step "Docker Desktop"'), macInstaller.indexOf("--accept-license"));
    expect(install).toContain("have_tty || die");
    expect(install).toContain('confirm "Godkänner du villkoren och vill installera Docker Desktop nu?" ja ||');
  });
});

describe("installationen på Proxmox VE", () => {
  const create = proxmoxInstaller.slice(proxmoxInstaller.indexOf('pct create "$CTID"'), proxmoxInstaller.indexOf('ok "LXC $CTID'));

  it("creates an unprivileged container that can run Docker and starts with the host — after a yes", () => {
    expect(create).toContain("--unprivileged 1 --features nesting=1,keyctl=1");
    expect(create).toContain("--onboot 1 --timezone host");
    // The web interface's Console opens a root shell in the container.
    expect(create).toContain("--cmode shell");
    expect(proxmoxInstaller).toContain('confirm "Skapa LXC:n och installera gawd?" ja || die');
    expect(proxmoxInstaller.indexOf('confirm "Skapa LXC:n och installera gawd?" ja || die')).toBeLessThan(
      proxmoxInstaller.indexOf('pct create "$CTID"')
    );
  });

  it("runs installera.sh in the container without questions, on a Debian it supports", () => {
    expect(proxmoxInstaller).toContain("https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera.sh");
    expect(proxmoxInstaller).toContain('pct push "$CTID" "$installer" /root/installera-nav.sh');
    expect(proxmoxInstaller).toContain("installer_args=(--ja)");
    expect(proxmoxInstaller).toMatch(/^DEBIAN_RELEASES="13 12"$/m);
    expect(installer).toContain("debian | raspbian) DOCKER_DIST=debian; DOCKER_CODENAME=$OS_CODENAME ;;");
    // A clean environment: the host's locale is usually missing in the container.
    expect(body(proxmoxInstaller, "in_ct")).toContain("env -i PATH=");
    // pct exec, pct enter and the Console have no /usr/local/bin on their PATH.
    expect(proxmoxInstaller).toContain("in_ct ln -sf /usr/local/bin/gawd /usr/sbin/gawd");
    expect(proxmoxInstaller).toContain("in_ct ln -sf /usr/local/bin/nav /usr/sbin/nav");
  });

  it("stops only when the storage lacks room for Nav itself — a thin storage may hold less than the disk's size", () => {
    expect(proxmoxInstaller).toMatch(/^MIN_FREE_GB=6$/m);
    expect(proxmoxInstaller).toContain('[ "$free_gb" -ge "$MIN_FREE_GB" ] ||');
    expect(proxmoxInstaller).toMatch(/if \[ "\$free_gb" -lt "\$DISK_GB" \]; then\n\s+warn /);
  });

  it("shows gawd without sudo where there is none — the container has no sudo", () => {
    expect(installer).toMatch(/NAV_CMD="sudo gawd"\nif ! command -v sudo > \/dev\/null 2>&1; then\n\s+NAV_CMD="gawd"/);
    expect(nav).toMatch(/ADMIN="sudo "\n\s+command -v sudo > \/dev\/null 2>&1 \|\| ADMIN=""/);
    expect(nav).toContain('NAV_CMD="$ADMIN$COMMAND"');
    // Every line nav.sh and its restore show is built from that, never a
    // literal "sudo gawd": an installation made by hand has no such command.
    // The one exception puts NAV_CMD where the api's lines say "sudo gawd"
    // (offsite-setup.test.ts runs it without sudo and without the link).
    const REPLACES = 'text=${text//sudo gawd/"$NAV_CMD"}';
    expect(body(nav, "show_offsite_lines")).toContain(`    ${REPLACES}\n`);
    for (const script of [nav, restoreLib, lookLib]) {
      expect(
        code(script)
          .filter(({ line }) => /sudo (gawd|nav)\b/.test(line) && line.trim() !== REPLACES)
          .map(({ line }) => line.trim())
      ).toEqual([]);
    }
    const literal = installer.split("\n").filter((line) => /sudo (gawd|nav|-iu)/.test(line) && !line.trim().startsWith("#"));
    expect(literal).toEqual(['NAV_CMD="sudo gawd"']);
    // The copy outside the server and the sheet to print are commands of gawd's.
    expect(installer).toContain("      $NAV_CMD extern sätt-upp\n");
    expect(installer).toContain("      $NAV_CMD nödblad\n");
    expect(installer).not.toContain("offsite-backup-setup.sh");
  });

  // Why the copy is needed, in a sentence anyone understands. What the law
  // asks for is in the manual, which says no more than is known.
  it.each([
    ["scripts/installera.sh", installer, "servern"],
    ["scripts/installera-mac.sh", macInstaller, "Macen"],
    ["scripts/installera-synology.sh", synologyInstaller, "NAS:en"],
  ])("%s says why a copy somewhere else is needed, without quoting the law", (_, script, machine) => {
    expect(script).toContain(`  - Säkerhetskopiorna ligger på ${machine}. Brinner den eller blir den stulen är\n    de borta, bokföringen också.`);
    expect(script).not.toMatch(/Bokföringslagen kräver/);
  });
});

describe("installationen på Synology", () => {
  it("runs only on DSM 7.2 or later, as root", () => {
    expect(synologyInstaller).toContain("[ -f /etc.defaults/VERSION ] && [ -d /usr/syno ] || {");
    expect(synologyInstaller).toContain('[ "$(id -u)" = 0 ] || {');
    expect(synologyInstaller).toContain('if [ "$DSM_MAJOR" -lt 7 ] || { [ "$DSM_MAJOR" = 7 ] && [ "$DSM_MINOR" -lt 2 ]; }; then');
    // nav.sh knows a Synology by the same files.
    expect(nav).toContain("[ -f /etc.defaults/VERSION ] && [ -d /usr/syno ] && IS_SYNOLOGY=1");
  });

  it("uses only what both BusyBox and GNU tools have", () => {
    expect(forbiddenIn("scripts/installera-synology.sh", synologyInstaller)).toEqual([]);
    // DSM's netstat and ss differ between versions; the kernel's table does not.
    expect(body(synologyInstaller, "port_busy")).toContain("files=/proc/net/tcp");
  });

  it("installs on a volume and keeps the backups there — root's home is on DSM's system partition", () => {
    expect(synologyInstaller).toContain("for share in /volume[0-9]*/docker; do");
    expect(synologyInstaller).toContain("NAV_DIR=$DOCKER_SHARE/nav-erp");
    expect(synologyInstaller).toMatch(/case "\$NAV_DIR" in\n\s+\/volume\[0-9\]\*\/\?\*\) ;;/);
    expect(synologyInstaller).toContain('set_env NAV_BACKUP_DIR "$BACKUP_DIR"');
    // nav.sh and backup-db.sh read the same key; nav.sh names no other place.
    expect(nav).toContain("BACKUP_DIR=$(env_value NAV_BACKUP_DIR 2> /dev/null || true)");
    expect(backup).toContain(`sed -n 's/^NAV_BACKUP_DIR=//p' "$REPO_DIR/.env"`);
    // The first line is root's view of the same place, before it has become
    // the owner: where a file the owner cannot read is to be put.
    expect(code(nav).filter(({ line }) => line.includes("backups/nav-erp")).map(({ line }) => line.trim())).toEqual([
      "backups=${backups:-$(owner_home)/backups/nav-erp}",
      "BACKUP_DIR=${BACKUP_DIR:-$HOME/backups/nav-erp}",
    ]);
  });

  it("shows the nightly backup as a DSM scheduled task that runs nav backup", () => {
    expect(synologyInstaller).toContain("bash $NAV_DIR/scripts/nav.sh backup");
    expect(nav).toMatch(/\n\s+säkerhetskopia \| sakerhetskopia \| backup\) cmd_sakerhetskopia ;;/);
    expect(synologyInstaller).toContain('run "Ta den första säkerhetskopian" "$NAV_DIR/scripts/backup-db.sh"');
  });

  it("links an older Container Manager's docker-compose v2 as the plugin, in the installer and in nav", () => {
    expect(body(synologyInstaller, "link_compose_plugin")).toBe(body(nav, "link_compose_plugin"));
    expect(body(nav, "link_compose_plugin")).toContain("/usr/local/lib/docker/cli-plugins/docker-compose");
    expect(body(nav, "need_docker")).toContain('if [ "$IS_SYNOLOGY" = 1 ] && ! docker compose version > /dev/null 2>&1; then');
  });

  it("reads health from the container — an older Compose's ps takes no template", () => {
    expect(body(synologyInstaller, "health_of")).toContain("docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}'");
    expect(body(nav, "health_of")).toContain("docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}'");
    for (const script of [synologyInstaller, nav]) expect(script).not.toContain("--format '{{.Health}}'");
  });

  it("never builds on the NAS and updates only to a version with the Synology installer", () => {
    expect(synologyInstaller).not.toMatch(/docker compose build/);
    expect(synologyInstaller).toContain('[ -f "$NAV_DIR/scripts/installera-synology.sh" ] ||');
    expect(body(nav, "update_archive")).toMatch(/if \[ "\$IS_SYNOLOGY" = 1 \]; then\n\s+installer=installera-synology\.sh/);
  });
});

describe("gawd adress", () => {
  it("shows the address, or writes a new one and recreates the services that read it", () => {
    expect(nav).toContain('adress) shift; cmd_adress "${1:-}" ;;');
    const address = body(nav, "cmd_adress");
    const written = address.indexOf("set_env_value WEB_ORIGIN");
    const recreated = address.indexOf("docker compose up -d --no-build");
    expect(address).toContain("env_value WEB_ORIGIN");
    expect(written).toBeGreaterThan(0);
    expect(recreated).toBeGreaterThan(written);
    expect(address.indexOf("wait_healthy")).toBeGreaterThan(recreated);
  });
});

describe("kommandot gawd, förut nav", () => {
  // The user 2026-12-22: the command is gawd (from 0.8.53); nav stays as an
  // alias. nav.sh runs here against its own link directory (NAV_LINK_DIRS).
  const dirs: string[] = [];
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });
  const installation = () => {
    const dir = mkdtempSync(join(tmpdir(), "gawd-kommando-"));
    dirs.push(dir);
    const bin = join(dir, "bin");
    mkdirSync(bin);
    const script = join(dir, "Nav-ERP", "scripts", "nav.sh");
    // With scripts/lib, which nav.sh sources.
    copyScripts(join(dir, "Nav-ERP"), ["nav.sh"]);
    writeFileSync(join(dir, "Nav-ERP", ".env"), "NAV_VERSION=0.8.53\n");
    symlinkSync(script, join(bin, "nav"));
    return { bin, script };
  };
  const help = (bin: string, name: string) => {
    const run = spawnSync(join(bin, name), ["hjälp"], { encoding: "utf8", env: { ...process.env, NAV_LINK_DIRS: bin } });
    expect(run.status, run.stderr).toBe(0);
    return run.stdout;
  };

  it("adds gawd to an installation that has only nav, and both names work", () => {
    const { bin, script } = installation();
    const first = help(bin, "nav");
    expect(readlinkSync(join(bin, "gawd"))).toBe(realpathSync(script));
    expect(first).toMatch(/^gawd — sköt gawd\|ERP/);
    expect(first).toMatch(/^ {2}(sudo )?gawd status /m);
    expect(first).not.toMatch(/\bnav (status|uppdatera)/);
    expect(help(bin, "gawd")).toBe(first);
    expect(help(bin, "nav")).toBe(first);
  });

  it("leaves another program called gawd alone, and then shows nav", () => {
    const { bin } = installation();
    writeFileSync(join(bin, "gawd"), "something else");
    const shown = help(bin, "nav");
    expect(readFileSync(join(bin, "gawd"), "utf8")).toBe("something else");
    expect(shown).toMatch(/^nav — sköt gawd\|ERP/);
    expect(shown).not.toContain("Kommandot heter numera gawd");
  });

  // root may write anywhere.
  it.skipIf(process.getuid?.() === 0)("shows the line to run where the user may not add the link (a Mac)", () => {
    const { bin, script } = installation();
    chmodSync(bin, 0o555);
    try {
      const shown = help(bin, "nav");
      expect(shown).toMatch(/^nav — sköt gawd\|ERP/);
      expect(shown).toContain(`sudo ln -s "${realpathSync(script)}" ${bin}/gawd`);
    } finally {
      chmodSync(bin, 0o755);
    }
  });

  it("links both names in every installer", () => {
    for (const script of [installer, macInstaller, synologyInstaller]) {
      expect(script).toContain('ln -sf "$NAV_DIR/scripts/nav.sh" /usr/local/bin/gawd');
      expect(script).toContain('ln -sf "$NAV_DIR/scripts/nav.sh" /usr/local/bin/nav');
    }
  });

  it("shows nav for an installation from before gawd, which the installers may meet", () => {
    expect(installer).toContain("[ -L /usr/local/bin/gawd ] || NAV_CMD=${NAV_CMD/gawd/nav}");
    expect(macInstaller).toContain("[ ! -L /usr/local/bin/gawd ] || NAV=gawd");
    expect(synologyInstaller).toContain('[ ! -L /usr/local/bin/gawd ] || NAV="sudo gawd"');
  });
});
