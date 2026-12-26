import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { executable, readScript } from "./helpers/installation-scripts";
import { standInInstallation, type StandInInstallation } from "./helpers/stand-in-installation";

// Nödbladet (`gawd nödblad`, scripts/lib/nodblad.sh) — design 2026-12-26,
// section 9: the sheet that is printed and locked away, with which gawd can be
// brought back on a new server by someone who has nothing but the paper.
// nav.sh runs for real, with stand-ins for docker and rclone.
//
// What it guards: the sheet is on stdout and nowhere else, each storage has
// one line that makes it again with rclone's own values, what cannot be typed
// from paper is said in words, and every command in the steps exists.

const made: StandInInstallation[] = [];
afterAll(() => {
  for (const one of made) one.remove();
});

// rclone's settings are the file $FAKE/rclone.conf, as rclone itself writes
// it. The stand-in answers as rclone 1.60.1 and 1.76.1 do (run for real when
// the sheet was written): `config file` says where the file is also when it
// is locked, `listremotes` and `config show` fail on a locked file, and
// `config show` prints "*** ENCRYPTED ***" in place of every password — so the
// sheet's line can only come from the file.
const RCLONE = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FAKE/rclone-calls"
[ "$1" = --ask-password=false ] || { echo "rclone would ask for a password" >&2; exit 9; }
shift
conf="$FAKE/rclone.conf"
unlocked() {
  ! grep -q '^RCLONE_ENCRYPT_V' "$conf" 2> /dev/null && return 0
  echo "Failed to load config file \"$conf\": unable to decrypt configuration and not allowed to ask for password - set RCLONE_CONFIG_PASS to your configuration password" >&2
  exit 1
}
case "$1 \${2:-}" in
  "config file")
    if [ -e "$conf" ]; then echo "Configuration file is stored at:"; else echo "Configuration file doesn't exist, but rclone will use this path:"; fi
    echo "$conf" ;;
  "listremotes ") unlocked; sed -n 's/^\\[\\(.*\\)\\]$/\\1:/p' "$conf" 2> /dev/null ;;
  "config show")
    echo "[$3]"
    unlocked
    grep -qFx "[$3]" "$conf" 2> /dev/null || { echo "Couldn't find type of fs for \"$3\"" >&2; exit 1; }
    NAME="[$3]" awk '/^\\[/ { inside = ($0 == ENVIRON["NAME"]); next } inside && /^(pass|password|password2|key_file_pass) = ./ { sub(/ = .*/, " = *** ENCRYPTED ***") } inside' "$conf" ;;
  *) echo "unexpected: $*" >&2; exit 2 ;;
esac
`;
// What rclone writes when its settings have a password of their own.
const LOCKED = "# Encrypted rclone configuration File\n\nRCLONE_ENCRYPT_V0:\nAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\n";

const SECRETS_KEY = "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0";
const PASSPHRASE = "ABCD-EFGH-JKMN-PQRS-TUVW-XYZ2-3456-789A-BCDE-FGHJ";
const TOKEN = `{"access_token":"${"y".repeat(120)}","token_type":"Bearer","refresh_token":"${"z".repeat(60)}","expiry":"2026-12-26T12:00:00Z"}`;

const S3 = "type = s3\nprovider = Other\naccess_key_id = AKPROV123\nsecret_access_key = hemlig/nyckel+1\nendpoint = https://s3.lagring.example\nregion = \nacl = private\n";
const SFTP = "type = sftp\nhost = nas.example\nuser = gawd\nport = 2222\nkey_file = /home/naverp/.ssh/id_ed25519\nkey_file_pass = b2JzY3VyZWQ\nshell_type = unix\n";
const DRIVE = `type = onedrive\ndrive_id = b!abc123\ndrive_type = business\ntoken = ${TOKEN}\n`;
const CRYPT = "type = crypt\nremote = moln:hemligt/gawd\npassword = Zm9vYmFy-obscured\nfilename_encryption = standard\n";

// As rclone obscures a password in its file.
const OBSCURED = "P1pkrgS5iCP4Rxtr3q3UKkexlzeQ42Az9V9hLF_g";
// A password, and the newer rclone's order: the type is not always first.
const SFTP_PASSWORD = `pass = ${OBSCURED}\ntype = sftp\nhost = nas.example\nuser = o'brien x\n`;
const SAID_SCRIPT = "ok\tSenaste säkerhetskopia utanför servern: 2026-12-25 kl. 03.16 (lager:Nav-ERP)\n";

const installation = (storages: Record<string, string> | null, remotes = "lager:Nav-ERP") => {
  const one = standInInstallation();
  made.push(one);
  writeFileSync(join(one.dir, ".env"), `NAV_VERSION=0.9.0\nWEB_ORIGIN=http://gawd.example:3000\nSECRETS_KEY=${SECRETS_KEY}\n`);
  executable(join(one.bin, "rclone"), RCLONE);
  const settings = join(one.home, ".config/nav-erp-backup");
  if (storages !== null) {
    mkdirSync(settings, { recursive: true });
    writeFileSync(join(settings, "passphrase"), PASSPHRASE);
    writeFileSync(join(settings, "config"), `REMOTES="${remotes}"\nPASSPHRASE_FILE="${settings}/passphrase"\nDAILY_DAYS=30\n`);
    writeFileSync(
      join(one.fake, "rclone.conf"),
      Object.entries(storages)
        .map(([name, lines]) => `[${name}]\n${lines}\n`)
        .join("")
    );
  }
  const sheet = (line = "gawd nödblad") => {
    const run = one.run(line);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout.split("\n")[0]).toBe("==================== gawd: nödblad ====================");
    expect(run.stdout.trimEnd().split("\n").at(-1)).toBe("==================== slut på nödbladet ====================");
    return run;
  };
  return { ...one, settings, sheet };
};

// The lines of the sheet that are typed on the new server.
const typed = (sheet: string) => [...sheet.matchAll(/^ {6}((?:sudo|curl|nano|gawd) .*)$/gm)].map((match) => match[1]!);
const INSTALL = "curl -fsSL https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera.sh | sudo bash";

describe("gawd nödblad", () => {
  it("has the installation, both keys and one line that makes an S3 storage again", () => {
    const one = installation({ lager: S3 });
    const run = one.sheet();
    expect(run.stdout).toMatch(/^Utskrivet \d{4}-\d{2}-\d{2}\. /m);
    expect(run.stdout).toContain(`  Adress:   http://gawd.example:3000\n  Version:  0.9.0\n  Katalog:  ${one.dir}\n  Konto:    ${userInfo().username}\n`);
    expect(run.stdout).toContain(`    SECRETS_KEY=${SECRETS_KEY}\n`);
    expect(run.stdout).toContain(`  Lösenfrasen:\n    ${PASSPHRASE}\n`);
    expect(run.stdout).toContain("    lagringen lager, mappen Nav-ERP\n");
    expect(run.stdout).toContain(`    Kontot hos lagringstjänsten står på: ______________________________\n    Inloggningen dit finns hos:          ______________________________\n`);
    // Every value as rclone keeps it, the empty one left out, and each one
    // word for the shell.
    expect(run.stdout).toContain(
      "      sudo -u gawd -H rclone config create --no-obscure -- lager s3 provider 'Other' access_key_id 'AKPROV123' secret_access_key 'hemlig/nyckel+1' endpoint 'https://s3.lagring.example' acl 'private'\n"
    );
    // rclone is never left to ask for a password.
    for (const call of readFileSync(join(one.fake, "rclone-calls"), "utf8").trim().split("\n")) expect(call).toMatch(/^--ask-password=false /);
  });

  it("is on stdout and nowhere else: the advice is on stderr, and a file is refused", () => {
    const one = installation({ lager: S3 });
    const before = spawnSync("find", [one.home, "-type", "f", "-newer", join(one.dir, ".env")], { encoding: "utf8" }).stdout;
    const run = one.sheet();
    expect(run.stderr).toBe(
      "\nSå skriver du ut bladet:\n" +
        " 1. Markera allt mellan de två raderna med likhetstecken och kopiera det.\n" +
        " 2. Klistra in det i Anteckningar (inte Word) och skriv ut.\n" +
        " 3. Stäng Anteckningar utan att spara.\n" +
        " 4. Rensa urklippshistoriken: Windows-tangenten + V, sedan Rensa alla.\n" +
        " 5. Förvara bladet inlåst, utanför lokalen där servern står.\n" +
        "Skriv ut ett nytt blad när du har bytt lagring, eller lösenord eller nyckel till\nden, och förstör det gamla.\n"
    );
    expect(run.stderr).not.toContain(SECRETS_KEY);
    expect(run.stdout).not.toContain("Anteckningar");
    // No file anywhere holds a secret that it did not hold before.
    const after = spawnSync("find", [one.home, "-type", "f", "-newer", join(one.dir, ".env")], { encoding: "utf8" }).stdout;
    const written = after.split("\n").filter((path) => path && !before.split("\n").includes(path) && !path.startsWith(one.fake));
    for (const path of written) {
      const content = readFileSync(path, "utf8");
      for (const secret of [SECRETS_KEY, PASSPHRASE, "hemlig/nyckel+1"]) expect(content, path).not.toContain(secret);
    }

    const file = join(one.home, "blad.txt");
    const refused = one.run(`gawd nödblad > "${file}"`);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain("Nödbladet skrivs inte till en fil: där blir nycklarna liggande. Kör sudo gawd nödblad utan > och skriv ut det som visas.");
    expect(readFileSync(file, "utf8")).toBe("");
    // A pipe is fine: that is how it is sent to a printer.
    expect(one.run("gawd nodblad | cat").stdout).toContain(SECRETS_KEY);
  });

  // util-linux's script gives the command a terminal.
  it.skipIf(spawnSync("script", ["--version"]).status !== 0)("waits for Enter at a terminal, and then clears the screen and what has scrolled off it", () => {
    const one = installation({ lager: S3 });
    const run = one.run('script -qec "gawd nödblad" /dev/null', [""]);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain(SECRETS_KEY);
    expect(run.stdout).toContain("Tryck Enter när bladet är utskrivet, så töms skärmen: ");
    expect(run.stdout.endsWith("\u001b[3J\u001b[H\u001b[2J")).toBe(true);
  });

  it("names a new key file for SFTP, with the lines that make it, since the old one stays on the server", () => {
    const one = installation({ nas: SFTP }, "nas:kopior/gawd");
    const { stdout } = one.sheet();
    expect(stdout).toContain("    lagringen nas, mappen kopior/gawd\n");
    expect(stdout).toContain(
      "    Nyckelfilen (/home/naverp/.ssh/id_ed25519) finns bara på servern. Skapa först en ny nyckel:\n" +
        "      sudo -u gawd -H ssh-keygen -t ed25519 -N '' -f /home/gawd/.ssh/gawd-lagring\n" +
        "    och lägg in den hos lagringstjänsten. Det som ska läggas in visas med:\n" +
        "      sudo cat /home/gawd/.ssh/gawd-lagring.pub\n" +
        "    Läggs upp på en ny server med den här raden. Skriv allt på en rad:\n" +
        "      sudo -u gawd -H rclone config create --no-obscure -- nas sftp host 'nas.example' user 'gawd' port '2222' key_file '/home/gawd/.ssh/gawd-lagring' shell_type 'unix'\n"
    );
    // The password of the old key file opens nothing.
    expect(stdout).not.toContain("key_file_pass");
    expect(stdout).not.toContain("b2JzY3VyZWQ");
  });

  // `config show` gives "*** ENCRYPTED ***" for it, with which the line would
  // make a storage that cannot sign in.
  it("has a password as rclone's file holds it, whatever order and other lines the file has", () => {
    const one = installation({ nas: `# flyttad 2026\n${SFTP_PASSWORD}port = \n; gammal = rad\n`, wd: "type = webdav\nurl = https://moln.example/dav\npass = abc_DEF-123\n" }, "nas:kopior wd:gawd");
    const { stdout } = one.sheet();
    expect(stdout).toContain(`      sudo -u gawd -H rclone config create --no-obscure -- nas sftp pass '${OBSCURED}' host 'nas.example' user 'o'\\''brien x'\n`);
    expect(stdout).toContain("      sudo -u gawd -H rclone config create --no-obscure -- wd webdav url 'https://moln.example/dav' pass 'abc_DEF-123'\n");
    expect(stdout).not.toContain("ENCRYPTED");
    expect(stdout).not.toContain("flyttad");
    expect(stdout).not.toContain("gammal");
    // The stand-in does mask them, as rclone does.
    const shown = spawnSync(join(one.bin, "rclone"), ["--ask-password=false", "config", "show", "nas"], { encoding: "utf8", env: one.env });
    expect(shown.stdout).toContain("pass = *** ENCRYPTED ***\n");
    expect(shown.stdout).not.toContain(OBSCURED);
  });

  // Seen in rclone 1.60.1 and 1.76.1: secret_access_key a"b`c.
  it("leaves out the quotes that rclone's file puts around a value", () => {
    const one = installation({ lager: 'type = s3\nsecret_access_key = """a"b`c"""\nregion = "norr"\n' });
    expect(one.sheet().stdout).toContain("      sudo -u gawd -H rclone config create --no-obscure -- lager s3 secret_access_key 'a\"b`c' region '\"norr\"'\n");
  });

  it("leaves a sign-in token out, makes the line end without a web browser, and says how to sign in again", () => {
    const one = installation({ moln: DRIVE }, "moln:gawd");
    const { stdout } = one.sheet();
    // Without the token and without --non-interactive, rclone waits for a web
    // browser on the server.
    expect(stdout).toContain(
      "      sudo -u gawd -H rclone config create --no-obscure --non-interactive -- moln onedrive drive_id 'b!abc123' drive_type 'business'\n" +
        "    Inloggningen står inte här. Raden ovan svarar med en text inom { }, som inte\n" +
        "    betyder något här. Logga sedan in på nytt med:\n" +
        "      sudo -u gawd -H rclone config reconnect moln:\n" +
        "    Svara n på frågan om webbläsare. Då visas en rad som börjar med rclone authorize.\n" +
        "    Kör den på en dator som har webbläsare och rclone, och klistra in svaret på servern.\n"
    );
    expect(stdout).not.toContain("access_token");
    expect(stdout).not.toContain("yyyy");
  });

  it("brings along the storage that another one is built on, once", () => {
    const one = installation({ skyddad: CRYPT, moln: DRIVE, lager: S3, annan: "type = alias\nremote = lager:arkiv\n" }, "skyddad:gawd moln:gawd-oskyddad");
    const { stdout } = one.sheet();
    expect(stdout).toContain("      sudo -u gawd -H rclone config create --no-obscure -- skyddad crypt remote 'moln:hemligt/gawd' password 'Zm9vYmFy-obscured' filename_encryption 'standard'\n");
    expect(stdout).toContain("    skyddad bygger på lagringen moln, som också ska läggas upp:\n\n  Lagringen moln\n");
    expect(stdout.match(/^ {2}Lagringen /gm)).toEqual(["  Lagringen ", "  Lagringen "]);
    // The ones the copy does not use are not on the sheet.
    expect(stdout).not.toContain("AKPROV123");
    expect(stdout).not.toContain("alias");
  });

  it("quotes a name and a value that the shell would read as something else", () => {
    const one = installation({ "min.lagring": "type = alias\nremote = /mnt/disk\nnote = it's = $HOME `id`\n" }, "min.lagring:x");
    const { stdout } = one.sheet();
    expect(stdout).toContain("      sudo -u gawd -H rclone config create --no-obscure -- 'min.lagring' alias remote '/mnt/disk' note 'it'\\''s = $HOME `id`'\n");
    // What the shell makes of that line is the name and the values again.
    const line = /config create --no-obscure -- (.*)/.exec(stdout)![1]!;
    expect(spawnSync("bash", ["-c", `printf '%s|' ${line}`], { encoding: "utf8" }).stdout).toBe("min.lagring|alias|remote|/mnt/disk|note|it's = $HOME `id`|");
  });

  // The rclone of Ubuntu 22.04 (1.53) takes <key>=<value> <key>=<value> for one
  // setting, and says that all went well. A value may begin with a hyphen: an
  // obscured password is base64url.
  it("has each setting as its name and its value, after the options", () => {
    const one = installation({ nas: "type = sftp\nhost = nas.example\npass = -abc=\n" }, "nas:gawd");
    expect(one.sheet().stdout).toContain("      sudo -u gawd -H rclone config create --no-obscure -- nas sftp host 'nas.example' pass '-abc='\n");
  });

  it("leaves a line to fill in when rclone's settings are locked with a password, and shows none of them", () => {
    const one = installation({ lager: S3 });
    one.set("rclone.conf", LOCKED);
    const { stdout } = one.sheet();
    expect(stdout).toContain("    rclones inställningar är låsta med ett lösenord: ______________________________\n");
    expect(stdout).toContain("    Skriv här hur lagringen är upplagd: typ, adress, användare och lösenord eller nyckel.\n");
    expect(stdout).toContain("    På en ny server läggs den upp med: sudo -u gawd -H rclone config\n    Den ska heta lager där också.\n");
    expect(stdout).not.toContain("config create");
    // The passphrase of the copies is not rclone's, and is there.
    expect(stdout).toContain(PASSPHRASE);
  });

  // A storage set through the environment (RCLONE_CONFIG_BORTA_TYPE) is not in
  // the file either.
  it("says so when a storage is not in rclone's settings, or the passphrase cannot be read", () => {
    const one = installation({ annan: S3 }, "borta:gawd /mnt/usb/gawd");
    rmSync(join(one.settings, "passphrase"));
    const { stdout } = one.sheet();
    expect(stdout).toContain("    Inställningarna för lagringen gick inte att läsa på servern.\n");
    expect(stdout).toContain(`    (Filen ${one.settings}/passphrase går inte att läsa. Skriv lösenfrasen här.)\n`);
    // A folder on a disk of the server's own has no storage to set up.
    expect(stdout).toContain("    /mnt/usb/gawd\n");
    expect(stdout.match(/^ {2}Lagringen /gm)).toHaveLength(1);
  });

  it("has the steps on a new server in order, each a command that exists", () => {
    const one = installation({ lager: S3 });
    const { stdout } = one.sheet();
    const steps = stdout.slice(stdout.indexOf("SÅ FÅR DU TILLBAKA GAWD PÅ EN NY SERVER (Ubuntu eller Debian)"));
    expect(typed(steps)).toEqual([
      "sudo apt update",
      "sudo apt install curl",
      INSTALL,
      // The directory of a new installation, not this one's.
      "sudo nano /home/gawd/Nav-ERP/.env",
      // Not omstart, which does not read .env again.
      "sudo gawd starta",
      "sudo apt install gnupg rclone",
      "sudo gawd extern sätt-upp",
      "sudo gawd extern lista",
      "sudo gawd extern hämta <raden>",
      'sudo gawd återställ "<fil>"',
      "sudo gawd extern sätt-upp",
    ]);
    expect([...steps.matchAll(/^ ?(\d+)\. /gm)].map((match) => match[1])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(steps).toContain(" 4. Lägg upp varje lagring här ovan, med raden som står under dess namn.\n");
    // A Debian set up with a password for root has no sudo.
    expect(steps).toContain("skriv apt install sudo och börja sedan om härifrån.");
    // Every gawd command on the sheet is one that nav.sh answers, and the
    // installer is where the line says.
    const nav = readScript("nav.sh");
    const dispatch = nav.slice(nav.lastIndexOf('case "${1:-hjälp}" in'));
    const extern = nav.slice(nav.indexOf("cmd_extern() {"));
    for (const [, command, sub] of stdout.matchAll(/sudo gawd ([a-zåäö-]+)(?: ([a-zåäö-]+))?/g)) {
      expect(dispatch, command).toMatch(new RegExp(`(^|\\n)\\s+(\\S+ \\| )*${command}( \\||\\))`));
      if (command === "extern" && sub) expect(extern, sub).toMatch(new RegExp(`\\n\\s+(\\S+ \\| )*${sub}( \\||\\))`));
    }
    expect(readScript("installera.sh")).toContain(`#   ${INSTALL}\n`);
    expect(readScript("installera.sh")).toContain("NAV_USER=gawd\n");
    expect(readScript("installera.sh")).toContain("NAV_HOME=/home/$NAV_USER\nNAV_DIR=$NAV_HOME/Nav-ERP\n");
    // What the setup asks on the new server is what step 5 says to answer.
    const setup = readScript("offsite-backup-setup.sh");
    expect(steps).toContain("Svara ja på frågan om gawd på den här\n    servern ska ersättas med en kopia.");
    expect(steps).toContain("tryck Enter när frågan om lagring kommer igen.");
    expect(steps).not.toContain("en\n    i taget");
    expect(setup).toContain('ask "Lagring (namn, ny, eller Enter när du är klar)" ""');
    // The list is sorted, so the newest is the last.
    expect(steps).toContain("Den sista raden under daglig är den nyaste.");
    expect(readScript("lib/extern.sh")).toContain("EXTERN_LIST=$(printf '%s\\n' \"$EXTERN_LIST\" | LC_ALL=C sort)");
    expect(setup).toContain('agrees "Ska gawd på den här servern ersättas med en kopia därifrån?" j');
    expect(setup).toContain("Den står på nödbladet.");
    expect(readScript("offsite-restore.sh")).toContain('echo "Läs in den med: ${NAV_CMD:-sudo gawd} återställ \\"$out\\""');
  });

  it("says what to do first after an intrusion where the server cannot delete the copies, and what never to run", () => {
    const one = installation({ lager: S3, nas: SFTP }, "lager:Nav-ERP nas:kopior/gawd");
    const plain = one.sheet().stdout;
    expect(plain).not.toContain("Raderingslås");
    writeFileSync(join(one.settings, "config"), "LOCKED_REMOTES='lager:Nav-ERP moln:gammal'\n", { flag: "a" });
    const { stdout } = one.sheet();
    const part = stdout.slice(stdout.indexOf("\n  Raderingslås\n"), stdout.indexOf("SÅ FÅR DU TILLBAKA GAWD"));
    expect(part).toContain("    Servern kan inte radera kopiorna för gott på: lager:Nav-ERP\n    Inloggningen som kan häva låset på lager:Nav-ERP finns: ____");
    expect([...part.matchAll(/^ {9}(sudo .*)$/gm)].map((match) => match[1])).toEqual(["sudo gawd extern lista ÅÅÅÅ-MM-DD", "sudo gawd extern hämta <raden> ÅÅÅÅ-MM-DD"]);
    // The key in the line above is the intruder's too: that comes first.
    expect(part.replace(/\n {7}(?=\S)/g, " ")).toContain(
      "    Har någon brutit sig in på servern:\n     - Logga först in hos lagringstjänsten från en annan dator. Ta bort serverns nyckel och skapa en ny med samma rättigheter. Skriv den nya nyckeln i raden här ovan, i stället för den gamla.\n     - Följ sedan stegen här under, men skriv en dag före intrånget i steg 6 och 7:\n"
    );
    // Those are the steps that list and fetch.
    const steps = stdout.slice(stdout.indexOf("SÅ FÅR DU TILLBAKA GAWD"));
    expect(steps).toMatch(/^ 6\..*\n(?: {4}.*\n)*? +sudo gawd extern lista$/m);
    expect(steps).toMatch(/^ 7\..*\n(?: {4}.*\n)*? +sudo gawd extern hämta /m);
    expect(part).toContain("gör resten av stegen under Efter ett intrång i manualen.");
    expect(readFileSync(new URL("../../../docs/manual/drift-utveckling.md", import.meta.url), "utf8")).toContain("\n#### Efter ett intrång\n");
    expect(part).toContain("Kör aldrig rclone purge eller rclone backend cleanup-hidden");
    // A line about a storage that is not in use says nothing.
    expect(part).not.toContain("moln");
    // The rest of the sheet is as it was.
    const without = (text: string) => text.replace(/^.*(skapat|Utskrivet).*$/gim, "");
    expect(without(stdout.replace(part, "\n"))).toBe(without(plain));
  });

  // The setup asks about a storage again after each one: Enter at the second
  // question would leave the other storage without copies, and unwatched.
  it("says to give every storage in step 5 when the copies go to more than one", () => {
    const one = installation({ lager: S3, nas: SFTP }, "lager:Nav-ERP nas:kopior/gawd");
    const { stdout } = one.sheet();
    expect(stdout).toContain(
      '    Svara med varje lagring och mapp som står under "De ligger på" här ovan, en\n    i taget, och tryck Enter när alla är inlagda. Skriv lösenfrasen från det\n    här bladet när den efterfrågas.'
    );
    expect(stdout).not.toContain("tryck Enter när frågan om lagring kommer igen.");
  });

  it("is the same sheet without those parts when there is no copy outside the server", () => {
    const one = installation(null);
    const { stdout } = one.sheet();
    expect(stdout).toContain(`    SECRETS_KEY=${SECRETS_KEY}\n`);
    expect(stdout).not.toContain("UTANFÖR SERVERN");
    expect(stdout).not.toContain("rclone");
    expect(stdout).toContain(
      `\nSÄKERHETSKOPIORNA\n  En kopia varje natt, i mappen ${one.backups}\n  på servern, och ingen annanstans. Brinner servern eller blir den stulen är\n  de borta. Sätt upp en kopia utanför servern med: sudo gawd extern sätt-upp\n`
    );
    expect(typed(stdout)).toEqual(["sudo apt update", "sudo apt install curl", INSTALL, "sudo nano /home/gawd/Nav-ERP/.env", "sudo gawd starta", 'sudo gawd återställ "<fil>"']);
  });

  // nav.sh looks for another account's settings while it is root, and hands
  // on what it found in NAV_OTHER_ACCOUNT (offsite-setup.test.ts).
  it("names the account and leaves lines to fill in when the copy is another account's", () => {
    const one = installation(null);
    const { stdout } = one.sheet("NAV_OTHER_ACCOUNT=root gawd nödblad");
    expect(stdout).toContain(
      "\nSÄKERHETSKOPIORNA UTANFÖR SERVERN\n  Kopian utanför servern körs av kontot root. Dess inställningar och lösenfras ligger i /root/.config/nav-erp-backup.\n  Lösenfrasen:                          ______________________________\n"
    );
    // Not `rclone config show`, which hides every password.
    expect(stdout).toContain("  (står i filen som det kontot får fram med: rclone config file)\n");
    expect(stdout).toContain(" 4. Lägg upp lagringen med samma namn som förut:\n      sudo -u gawd -H rclone config\n");
    expect(stdout).toContain("sudo gawd extern sätt-upp");
  });

  // "Flytta gawd till en ny server": the database that was read in says that
  // a script reports copies, and no account on this server has settings.
  it("says that the copy is not set up on this server when gawd was moved here", () => {
    const one = installation(null);
    one.set("extern-status", SAID_SCRIPT);
    const { stdout } = one.sheet("NAV_OTHER_ACCOUNT= gawd nödblad");
    expect(stdout).not.toContain("annat konto");
    expect(stdout).toContain(
      `\nSÄKERHETSKOPIORNA\n  En kopia varje natt, i mappen ${one.backups}\n  på servern.\n` +
        "  Kopian utanför servern är inte uppsatt på den här servern: gawd är flyttat hit, eller så är inställningarna borta. Sätt upp den med: sudo gawd extern sätt-upp\n" +
        "  Skriv sedan ut ett nytt blad.\n"
    );
    expect(typed(stdout)).toEqual(["sudo apt update", "sudo apt install curl", INSTALL, "sudo nano /home/gawd/Nav-ERP/.env", "sudo gawd starta", 'sudo gawd återställ "<fil>"']);
  });

  it("names both possibilities when nobody has looked for another account's settings", () => {
    const one = installation(null);
    one.set("extern-status", SAID_SCRIPT);
    const { stdout } = one.sheet();
    expect(stdout).toContain(
      "\nSÄKERHETSKOPIORNA UTANFÖR SERVERN\n  Körs kopian utanför servern av ett annat konto på servern sköts den som det kontot. Är gawd flyttat hit från en annan server sätts den upp med: sudo gawd extern sätt-upp\n  Lösenfrasen:"
    );
  });

  it("has the Mac's own lines on a Mac, and nothing about a copy that gawd does not keep there", () => {
    // The settings of a copy outside are there, as on a disk moved from Linux.
    const one = installation({ lager: S3 });
    executable(join(one.bin, "uname"), "#!/usr/bin/env bash\necho Darwin\n");
    const { stdout } = one.sheet();
    expect(stdout).not.toContain("UTANFÖR SERVERN");
    expect(stdout).not.toContain("rclone");
    expect(stdout).not.toContain("sudo");
    expect(stdout).toContain(`  En kopia varje natt, i mappen ${one.backups}\n  på den här datorn. gawd sköter ingen kopia utanför den: se till att mappen\n  följer med i Time Machine`);
    expect(stdout).toContain("SÅ FÅR DU TILLBAKA GAWD PÅ EN NY MAC\n");
    expect(typed(stdout)).toEqual([
      "curl -fsSL https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera-mac.sh | bash",
      `nano ${one.dir}/.env`,
      "gawd starta",
      'gawd återställ "<fil>"',
    ]);
    expect(existsSync(join(one.fake, "rclone-calls"))).toBe(false);
  });

  it("has Hyper Backup and a line without an editor on a Synology", () => {
    const one = installation(null);
    const nav = join(one.dir, "scripts/nav.sh");
    writeFileSync(nav, readFileSync(nav, "utf8").replace("[ -f /etc.defaults/VERSION ] && [ -d /usr/syno ] && IS_SYNOLOGY=1", "IS_SYNOLOGY=1"));
    const { stdout } = one.sheet();
    expect(stdout).toContain("låt Hyper Backup\n  kopiera mappen till en annan plats.");
    expect(stdout).toContain("SÅ FÅR DU TILLBAKA GAWD PÅ EN NY SYNOLOGY\n");
    expect(typed(stdout)).toEqual([
      "curl -fsSL https://raw.githubusercontent.com/ubbe76/GAWD-ERP/main/scripts/installera-synology.sh | sudo bash",
      `sudo sed -i 's/^SECRETS_KEY=.*/SECRETS_KEY=NYCKELN/' ${one.dir}/.env`,
      "sudo gawd starta",
      'sudo gawd återställ "<fil>"',
    ]);
  });

  it("leaves a line to fill in when .env has no key", () => {
    const one = installation(null);
    writeFileSync(join(one.dir, ".env"), "NAV_VERSION=0.9.0\n");
    expect(one.sheet().stdout).toContain(`    SECRETS_KEY=______________________________\n    (Saknas i ${one.dir}/.env.`);
    expect(readdirSync(one.home)).not.toContain("blad.txt");
  });
});
