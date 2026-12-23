// Which of an import's row updates would change their row at all? A file
// read in again (an export, yesterday's price list) names thousands of rows
// that already hold its values, and an UPDATE per row cost a round trip and a
// new row version each. The importers ask here first — ONE statement per 500
// rows — and write only the rows that differ.
//
// The comparison is made by Postgres, inside the importing transaction, at
// the moment of the write: the file's values joined to the rows as they
// stand NOW (`IS DISTINCT FROM`, each value cast to its column's type so a
// numeric is compared as the column would store it). It is never the plan's
// own read — the plan was made before the transaction's writes and without
// locks, and a row somebody changed since then must get the file's value
// back. A row that is skipped is not locked either; an uncommitted change to
// it by somebody else simply lands after the import, as if the import had
// run first.
//
// Leaf: schema imports only, Db | Tx.
import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db, Tx } from "@navet/db";

export interface RowUpdate {
  /** The columns that point the row out (property names, as in `.where`). */
  key: Record<string, unknown>;
  /** What the UPDATE would set (property names, as in `.set`); undefined = not set. */
  set: Record<string, unknown>;
}

const CHUNK = 500;
// A bind message carries at most 65 535 parameters.
const MAX_PARAMS = 60_000;

// The cast that makes a parameter compare as the column stores it. A
// varchar's length is left out: an explicit cast would cut a too long text
// silently where the UPDATE itself refuses it.
function castType(column: PgColumn): string {
  const type = column.getSQLType();
  if (/^varchar/i.test(type)) return "varchar";
  if (/^char/i.test(type)) return "bpchar";
  return type;
}

// One boolean per update, in the given order: true = the UPDATE has to run.
// False for a row that already holds every value, for a row that is gone
// (the UPDATE would have matched nothing) and for an empty `set`. Two
// updates of the same row are both true — the second one's answer would
// depend on the first.
export async function changedRows(tx: Db | Tx, table: PgTable, updates: readonly RowUpdate[]): Promise<boolean[]> {
  const columns = getTableColumns(table) as Record<string, PgColumn>;
  const column = (name: string): PgColumn => {
    const found = columns[name];
    if (!found) throw new Error(`changedRows: unknown column ${name}`);
    return found;
  };
  const result = new Array<boolean>(updates.length).fill(false);

  const seen = new Map<string, number>();
  const candidates: number[] = [];
  updates.forEach((update, index) => {
    const id = JSON.stringify(Object.values(update.key));
    const first = seen.get(id);
    if (first !== undefined) {
      result[first] = true;
      result[index] = true;
      return;
    }
    seen.set(id, index);
    if (Object.values(update.set).some((value) => value !== undefined)) candidates.push(index);
  });

  let start = 0;
  while (start < candidates.length) {
    // The chunk's columns: every key column, and the union of what its rows set.
    const first = updates[candidates[start]!]!;
    const keyNames = Object.keys(first.key);
    const setNames: string[] = [];
    const part: number[] = [];
    for (let i = start; i < candidates.length && part.length < CHUNK; i++) {
      const update = updates[candidates[i]!]!;
      const added = Object.keys(update.set).filter((name) => update.set[name] !== undefined && !setNames.includes(name));
      const width = 1 + keyNames.length + 2 * (setNames.length + added.length);
      if (part.length > 0 && width * (part.length + 1) > MAX_PARAMS) break;
      setNames.push(...added);
      part.push(candidates[i]!);
    }
    start += part.length;

    const param = (value: unknown, name: string): SQL => {
      const col = column(name);
      return sql`${value === null || value === undefined ? sql`null` : sql.param(value, col)}::${sql.raw(castType(col))}`;
    };
    // v(n, k0…, c0, h0, c1, h1 …): h says whether the row sets the column.
    const tuples = part.map((index) => {
      const update = updates[index]!;
      const cells: SQL[] = [sql`${index}::int`];
      for (const name of keyNames) cells.push(param(update.key[name], name));
      for (const name of setNames) {
        const value = update.set[name];
        cells.push(param(value, name), sql`${value !== undefined}::boolean`);
      }
      return sql`(${sql.join(cells, sql`, `)})`;
    });
    const aliases = [
      "n",
      ...keyNames.map((_, i) => `k${i}`),
      ...setNames.flatMap((_, i) => [`c${i}`, `h${i}`]),
    ];
    const join = sql.join(
      keyNames.map((name, i) => sql`${column(name)} = v.${sql.raw(`k${i}`)}`),
      sql` AND `
    );
    const differs = sql.join(
      setNames.map((name, i) => sql`(v.${sql.raw(`h${i}`)} AND ${column(name)} IS DISTINCT FROM v.${sql.raw(`c${i}`)})`),
      sql` OR `
    );
    const rows = await tx.execute<{ n: number }>(sql`
      SELECT v.n
      FROM (VALUES ${sql.join(tuples, sql`, `)}) AS v(${sql.raw(aliases.join(", "))})
      JOIN ${table} ON ${join}
      WHERE ${differs}
    `);
    for (const row of rows) result[Number(row.n)] = true;
  }
  return result;
}
