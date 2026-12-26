import type postgres from "postgres";
import type { Db } from "@navet/db";
import { changeOffsiteState, listClosedYears, readOffsiteFacts } from "../repository/offsite-backup.repository.js";
import { errorCode, oneLine, reasonOf, type CommandResult, type Say } from "./command-output.js";
import { copyRefusal, migrationTimes, NEWER_EXIT, readDatabase } from "./database-copy.js";
import { offsiteLines, parseOffsiteReport, takesOver } from "./offsite-backup.js";

// dist/extern-kopia.js (src/cli/extern-kopia.ts): what the scripts that make
// and test the copies outside the server need from gawd, and what they tell it.
//
//   ar             the closed fiscal years, a line each, oldest first: name,
//                  first and last day (YYYYMMDD) and when it was closed
//   rapport        reads the script's report on stdin and keeps it
//   prov <epoch>   whether the copy in PROV_DATABASE_URL, taken then, is worth
//                  having
//   status         a line each for what is wrong with the copy, or that nothing is

export const NOT_GOOD_EXIT = 4;
// What was being booked when the copy was taken is not in it, and booked_at is
// when that transaction began (migration 0095), a little before the copy.
const BOOKED_MARGIN = 10 * 60_000;

export interface OffsiteCommandDeps {
  db: Db;
  // DATABASE_URL and PROV_DATABASE_URL.
  databaseUrl: string;
  copyUrl: string | undefined;
  // packages/db/drizzle. Given by the entry: the bundle cannot find it itself.
  migrationsFolder: string;
  readInput: () => Promise<string>;
  now: () => Date;
  say: Say;
}

const USAGE = [
  "Användning:",
  "  extern-kopia.js ar",
  "  extern-kopia.js rapport < lage",
  "  extern-kopia.js prov <kopians tid, sekunder sedan 1970>",
  "  extern-kopia.js status",
].join("\n");

export async function offsiteCommand(args: string[], deps: OffsiteCommandDeps): Promise<CommandResult> {
  const [verb, ...rest] = args;
  if (rest.length === 0) {
    if (verb === "ar") return years(deps);
    if (verb === "rapport") return report(deps);
    if (verb === "status") return status(deps);
  }
  if (verb === "prov" && rest.length === 1 && /^[1-9]\d{0,10}$/.test(rest[0]!)) return test(Number(rest[0]), deps);
  deps.say(USAGE);
  return { code: 1, stdout: "" };
}

const lines = (rows: string[][]) => rows.map((fields) => `${fields.map(oneLine).join("\t")}\n`).join("");

async function years({ db }: OffsiteCommandDeps): Promise<CommandResult> {
  const closed = await listClosedYears(db);
  const day = (date: string) => date.replaceAll("-", "");
  return {
    code: 0,
    stdout: lines(closed.map((y) => [y.label, day(y.startDate), day(y.endDate), String(Math.floor(y.closedAt.getTime() / 1000))])),
  };
}

async function status({ db, now }: OffsiteCommandDeps): Promise<CommandResult> {
  return { code: 0, stdout: lines(offsiteLines(await readOffsiteFacts(db), now()).map((l) => [l.level, l.text])) };
}

async function report({ db, readInput, now, say }: OffsiteCommandDeps): Promise<CommandResult> {
  const parsed = parseOffsiteReport(await readInput());
  if (!parsed.ok) {
    say(`Rapporten är inte sparad. ${parsed.why}`);
    return { code: 1, stdout: "" };
  }
  const at = now();
  const saved = await changeOffsiteState(db, (current) =>
    current?.mode === "elsewhere" && !takesOver(parsed.report, new Date(current.checkedAt), at)
      ? "keep"
      : { mode: "script", receivedAt: at.toISOString(), report: parsed.report }
  );
  if (!saved) {
    say("Rapporten är inte sparad: i gawd står att säkerhetskopian sköts på annat sätt, och ingen kopia har kommit fram härifrån sedan det bekräftades.");
  }
  return { code: 0, stdout: "" };
}

// --- prov ---

interface Content {
  articles: number;
  orders: number;
  booked: number;
  bookedBefore: number;
  latest: string | null;
}

async function test(takenAt: number, deps: OffsiteCommandDeps): Promise<CommandResult> {
  const { databaseUrl, copyUrl, say } = deps;
  const cannotTell = (why: string): CommandResult => {
    say(why);
    return { code: 1, stdout: "" };
  };
  const notGood = (why: string): CommandResult => ({ code: NOT_GOOD_EXIT, stdout: `${why}\n` });

  // Against itself every database is good.
  if (!copyUrl || copyUrl === databaseUrl) return cannotTell("PROV_DATABASE_URL ska peka på databasen som kopian är inläst i.");

  const before = new Date(takenAt * 1000 - BOOKED_MARGIN);
  const known = migrationTimes(deps.migrationsFolder);
  let copy: Content;
  try {
    const read = await readDatabase(copyUrl, databaseName(copyUrl), async (sql) => (await copyRefusal(sql, known)) ?? readContent(sql, before));
    if ("why" in read) return read.exit === NEWER_EXIT ? cannotTell(read.why) : notGood(read.why);
    copy = read;
  } catch (err) {
    if (isDamage(err)) return notGood(`Kopian är skadad: ${oneLine(reasonOf(err))}.`);
    throw err;
  }

  const booked = await readDatabase(databaseUrl, databaseName(databaseUrl), (sql) => countBooked(sql, before));
  if (copy.bookedBefore < booked) {
    return notGood(`Kopian saknar verifikat: ${number(booked)} var bokförda när den togs, men den har bara ${number(copy.bookedBefore)}.`);
  }
  const counts = `${counted(copy.articles, "artikel", "artiklar")}, ${counted(copy.orders, "kundorder", "kundordrar")} och ${counted(copy.booked, "bokfört verifikat", "bokförda verifikat")}`;
  return { code: 0, stdout: `Kopian har ${counts}${copy.latest === null ? "" : `, senast ${oneLine(copy.latest)}`}.\n` };
}

const databaseName = (url: string) => decodeURIComponent(new URL(url).pathname.slice(1));

async function readContent(sql: postgres.Sql, before: Date): Promise<Content> {
  const [counts] = await sql<{ articles: number; orders: number; booked: number }[]>`
    select
      (select count(*)::int from public.articles) as articles,
      -- Without the quotes, which are in the same table (documentKindSql).
      (
        select count(*)::int from public.sales_orders
        where status::text not in ('quote', 'lost', 'ordered')
          and not (status::text = 'cancelled' and order_number is not distinct from quote_number)
      ) as orders,
      (select count(*)::int from public.verifications where status = 'booked') as booked
  `;
  const [latest] = await sql<{ number: string }[]>`
    select s.code || '-' || y.label || '-' || v.verification_number as number
    from public.verifications v
    join public.verification_series s on s.id = v.series_id
    join public.fiscal_years y on y.id = v.fiscal_year_id
    where v.status = 'booked'
    order by v.booked_at desc nulls last, v.verification_number desc
    limit 1
  `;
  return { ...counts!, bookedBefore: await countBooked(sql, before), latest: latest?.number ?? null };
}

// By when it was booked, not by its date: a verifikat can be dated last year.
async function countBooked(sql: postgres.Sql, before: Date): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.verifications where status = 'booked' and booked_at < ${before}
  `;
  return row!.n;
}

// A table or column that is missing (42P01, 42703) or cannot be read (XX001,
// XX002). Everything else says nothing about the copy: the database did not
// answer, the disk is full, the memory ran out.
const isDamage = (err: unknown) => ["42P01", "42703", "XX001", "XX002"].includes(errorCode(err) ?? "");

const number = (n: number) => n.toLocaleString("sv-SE").replace(/\s/g, " ");
const counted = (n: number, one: string, several: string) => `${number(n)} ${n === 1 ? one : several}`;
