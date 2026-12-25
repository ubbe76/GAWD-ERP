// What the commands in the api's image share (src/cli/kopia.ts, src/cli/sie.ts;
// scripts/ runs them in a container of their own): stdout is the DATA — lines
// or a file that a script reads — and everything meant for a person goes to
// stderr. So a command returns its data instead of printing it, and nothing
// half done reaches the script.

export type Say = (line: string) => void;

export interface CommandResult {
  code: number;
  stdout: string | Uint8Array;
}

// The entry's only call. Ends the process: the database pools would keep it
// alive for a while.
export async function runCommand(command: (say: Say) => Promise<CommandResult>): Promise<void> {
  // runMigrations and postgres.js report Postgres's notices with console.log,
  // which would land in the middle of the data. Dozens of them say that a long
  // name was shortened (42622) each time an older database is migrated: those
  // would only hide the message the person needs.
  console.log = (...said: unknown[]) => {
    if (errorCode(said[0]) !== "42622") console.error(...said);
  };
  const say: Say = (line) => void process.stderr.write(`${line}\n`);
  let code = 1;
  try {
    const result = await command(say);
    await written(result.stdout);
    code = result.code;
  } catch (err) {
    say(`Det gick inte: ${reasonOf(err)}`);
  }
  process.exit(code);
}

// Settles when stdout has taken all of it: process.exit() does not wait for
// what is still on its way, and a full disk or a closed pipe is a failure.
function written(data: string | Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    if (data.length === 0) return resolve();
    process.stdout.once("error", reject);
    process.stdout.write(data, (err) => (err ? reject(err) : resolve()));
  });
}

// Postgres's own words: drizzle wraps them in "Failed query: …" with the whole
// SQL. A refused connection to a name with two addresses has no message.
export function reasonOf(err: unknown): string {
  const original = originalError(err);
  if (!(original instanceof Error)) return String(original);
  return original.message || errorCode(original) || original.name;
}

export function errorCode(err: unknown): string | null {
  const code = (originalError(err) as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" ? code : null;
}

function originalError(err: unknown): unknown {
  let original = err;
  while (original instanceof Error && original.cause !== undefined && original.cause !== null) original = original.cause;
  return original;
}
