// The grunddata types' half of the import repository (steg 3): the reads
// behind the planners and the exports (registers.ts, materials.ts), and the
// commits. The cards' rules hold here too — `spec.check` is asked again
// about the record the lock shows, and what the cards log is logged in the
// same transaction with the importing user.
//
// Locks: the rows the file names FOR NO KEY UPDATE in id order (FOR UPDATE
// would also stop every order that only REFERENCES a term or a unit, for as
// long as the review's dry run keeps its transaction open), the employees
// after payroll_config like every undated payroll writer. A row is compared
// under its lock and written only when it differs.
import { asc, eq, getTableColumns, inArray, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import {
  articleCodes,
  articleGroups,
  auditLog,
  carriers,
  costCenters,
  customers,
  deliveryTerms,
  deviationReasons,
  employeeWorkCenters,
  employees,
  materials,
  numberSeries,
  packageTypes,
  paymentTerms,
  projects,
  quoteLossReasons,
  units,
  weekSchedules,
  workCenters,
  type Db,
  type Tx,
} from "@navet/db";
import { groupMarkups } from "../../article/service/article.service.js";
import { createMaterialRepository, type MaterialRow } from "../../material/repository/material.repository.js";
import { MATERIAL_CREATED_AUDIT_FIELDS, auditFields } from "../../material/service/material.service.js";
import { sharePayrollConfigInTx } from "../../payroll/repository/payroll-period-guard.js";
import { isForeignKeyViolation } from "../../system/service/db-errors.js";
import { ImportRegisterConflictError } from "../service/import.service.js";
import { sameMaterialValue, type MaterialImportPlan, type MaterialPatch, type MaterialRecord } from "../service/materials.js";
import { isNumericCell, sameRegisterValue, type RegisterLookups, type RegisterValue } from "../service/register-cells.js";
import { REGISTER_SPECS, type RegisterEntity, type RegisterImportPlan, type RegisterRecord } from "../service/registers.js";

const CHUNK = 500;
const chunks = <T>(items: readonly T[]): T[][] => {
  const parts: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) parts.push(items.slice(i, i + CHUNK));
  return parts;
};
const AGAIN = "förhandsgranska filen igen";
const ANONYMIZED = "Den anställda är anonymiserad och kan inte ändras";

// The register's table, the property that is its key, and the import fields
// whose column has another name (every other field is named as its column;
// null = not a column of the table).
const TABLES: Record<RegisterEntity, { table: PgTable; code: string; columns?: Record<string, string | null>; touch?: true }> = {
  units: { table: units, code: "code" },
  articleCodes: { table: articleCodes, code: "code" },
  packageTypes: { table: packageTypes, code: "code" },
  deliveryTerms: { table: deliveryTerms, code: "code" },
  paymentTerms: { table: paymentTerms, code: "code" },
  carriers: { table: carriers, code: "code" },
  quoteLossReasons: { table: quoteLossReasons, code: "code", touch: true },
  deviationReasons: { table: deviationReasons, code: "code", touch: true },
  articleGroups: { table: articleGroups, code: "code", columns: { numberSeries: "numberSeriesKey", costCenterCode: "defaultCostCenterId" } },
  costCenters: { table: costCenters, code: "code", touch: true },
  projects: { table: projects, code: "code", columns: { customerNumber: "customerId" }, touch: true },
  employees: { table: employees, code: "employeeNumber", columns: { weekScheduleCode: "defaultWeekScheduleId", workCenterCodes: null } },
};

type Row = Record<string, unknown>;

function columnOf(entity: RegisterEntity, field: string): string | null {
  const mapped = TABLES[entity].columns?.[field];
  return mapped === undefined ? field : mapped;
}

// The columns a set of import values writes: a numeric as its text.
function toColumns(entity: RegisterEntity, values: Record<string, RegisterValue>): Row {
  const { cells } = REGISTER_SPECS[entity];
  const set: Row = {};
  for (const [field, value] of Object.entries(values)) {
    const column = columnOf(entity, field);
    if (column === null) continue;
    const cell = cells[field]!;
    set[column] = typeof value === "number" && isNumericCell(cell) && cell.kind !== "minutes" ? String(value) : value;
  }
  return set;
}

const columnsOf = (entity: RegisterEntity) => getTableColumns(TABLES[entity].table) as Record<string, PgColumn>;

async function stationsOf(executor: Db | Tx, employeeIds: readonly string[] | null): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  const read = (where?: SQL) =>
    executor
      .select({ employeeId: employeeWorkCenters.employeeId, workCenterId: employeeWorkCenters.workCenterId })
      .from(employeeWorkCenters)
      .where(where);
  const rows = employeeIds === null ? await read() : (await Promise.all(chunks(employeeIds).map((part) => read(inArray(employeeWorkCenters.employeeId, part))))).flat();
  for (const row of rows) map.set(row.employeeId, [...(map.get(row.employeeId) ?? []), row.workCenterId]);
  return map;
}

function toRecord(entity: RegisterEntity, row: Row, stations: Map<string, string[]>): RegisterRecord {
  const spec = REGISTER_SPECS[entity];
  const id = row["id"] as string;
  const values: Record<string, RegisterValue> = {};
  for (const [field, cell] of Object.entries(spec.cells)) {
    const column = columnOf(entity, field);
    if (column === null) {
      values[field] = stations.get(id) ?? [];
      continue;
    }
    const value = (row[column] ?? null) as RegisterValue;
    values[field] = value !== null && isNumericCell(cell) ? Number(value) : value;
  }
  return {
    id,
    code: row[TABLES[entity].code] as string,
    values,
    ...(entity === "employees" && row["anonymizedAt"] ? { locked: ANONYMIZED } : {}),
  };
}

async function readRecords(executor: Db | Tx, entity: RegisterEntity, lockIds: readonly string[] | null) {
  const { table } = TABLES[entity];
  const id = columnsOf(entity)["id"]!;
  const rows: Row[] = [];
  if (lockIds === null) rows.push(...((await executor.select().from(table).orderBy(asc(id))) as Row[]));
  else {
    for (const part of chunks([...lockIds].sort())) {
      rows.push(...((await executor.select().from(table).where(inArray(id, part)).orderBy(asc(id)).for("no key update")) as Row[]));
    }
  }
  const stations = entity === "employees" ? await stationsOf(executor, lockIds) : new Map<string, string[]>();
  return rows.map((row) => ({ row, record: toRecord(entity, row, stations) }));
}

// The reads: the planners' and the exports' (import-export.repository.ts).
export function createRegisterReads(db: Db | Tx) {
  return {
    async registerRecords(entity: RegisterEntity): Promise<RegisterRecord[]> {
      return (await readRecords(db, entity, null)).map(({ record }) => record);
    },

    async registerLookups(entity: RegisterEntity): Promise<RegisterLookups> {
      if (entity === "articleGroups") {
        const series = await db.select({ key: numberSeries.key, name: numberSeries.name }).from(numberSeries).where(eq(numberSeries.forArticles, true));
        return {
          numberSeries: series.map((row) => ({ id: row.key, code: row.name ?? row.key, alias: row.key })),
          costCenters: await db.select({ id: costCenters.id, code: costCenters.code, active: costCenters.active }).from(costCenters),
        };
      }
      if (entity === "projects") {
        return { customers: await db.select({ id: customers.id, code: customers.customerNumber, name: customers.name }).from(customers) };
      }
      if (entity === "employees") {
        return {
          workCenters: await db.select({ id: workCenters.id, code: workCenters.code }).from(workCenters),
          weekSchedules: await db.select({ id: weekSchedules.id, code: weekSchedules.code }).from(weekSchedules),
        };
      }
      return {};
    },

    // Benämning, then the oldest first (materialExportBlocks).
    async materialRecords(): Promise<MaterialRecord[]> {
      const rows = await db.select().from(materials).orderBy(asc(materials.createdAt), asc(materials.id));
      return rows.map(materialRecord).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },
  };
}

export function createRegisterImportRepository(db: Db | Tx) {
  async function writeStations(tx: Tx, employeeId: string, workCenterIds: readonly string[], replace: boolean) {
    if (replace) await tx.delete(employeeWorkCenters).where(eq(employeeWorkCenters.employeeId, employeeId));
    if (workCenterIds.length > 0) {
      await tx.insert(employeeWorkCenters).values(workCenterIds.map((workCenterId) => ({ employeeId, workCenterId })));
    }
  }

  // What the card logs — kostnadsställen, projekt and a varugrupp's påslag;
  // the other registers are not logged there either.
  function auditRow(
    entity: RegisterEntity,
    before: Row | null,
    after: Row,
    lookups: RegisterLookups
  ): { entityType: string; entityId: string; action: string; detail: unknown } | null {
    if (entity === "articleGroups") {
      const read = (row: Row | null) => groupMarkups(row as { generalMarkupPercent: string | null; materialMarkupPercent: string | null } | null);
      const [was, is] = [read(before), read(after)];
      if (was.generalMarkupPercent === is.generalMarkupPercent && was.materialMarkupPercent === is.materialMarkupPercent) return null;
      return { entityType: "article_group", entityId: after["id"] as string, action: "markups_changed", detail: { before: was, after: is } };
    }
    if (entity !== "costCenters" && entity !== "projects") return null;
    const entityType = entity === "costCenters" ? "cost_center" : "project";
    const entityId = after["code"] as string;
    if (before === null) return { entityType, entityId, action: "created", detail: { name: after["name"] } };
    // costCenterView/projectView (dimension.service.ts) of the two rows.
    const view = (row: Row) =>
      entity === "costCenters"
        ? { id: row["id"], code: row["code"], name: row["name"], active: row["active"] }
        : {
            id: row["id"],
            code: row["code"],
            name: row["name"],
            active: row["active"],
            status: row["status"],
            customerId: row["customerId"],
            customerName: (lookups["customers"] ?? []).find((customer) => customer.id === row["customerId"])?.name ?? null,
            startDate: row["startDate"],
            endDate: row["endDate"],
          };
    return { entityType, entityId, action: "updated", detail: { before: view(before), after: view(after) } };
  }

  return {
    ...createRegisterReads(db),

    async executeRegisterPlan(plan: RegisterImportPlan, userId: string | null = null) {
      const { entity, lookups } = plan;
      const spec = REGISTER_SPECS[entity];
      const { table, touch } = TABLES[entity];
      const id = columnsOf(entity)["id"]!;
      try {
        return await db.transaction(async (tx) => {
          if (entity === "employees") await sharePayrollConfigInTx(tx);
          const current = new Map((await readRecords(tx, entity, plan.updates.map((u) => u.id))).map((entry) => [entry.record.id, entry]));
          const log: NonNullable<ReturnType<typeof auditRow>>[] = [];

          const writes: { id: string; before: Row; name?: string; set: Row; stations?: readonly string[] }[] = [];
          for (const update of plan.updates) {
            const entry = current.get(update.id);
            if (!entry) throw new ImportRegisterConflictError(`${spec.noun} ${update.code} finns inte längre — ${AGAIN}`);
            if (entry.record.locked) throw new ImportRegisterConflictError(`${update.code}: ${entry.record.locked} — ${AGAIN}`);
            const changed = Object.fromEntries(
              Object.entries(update.patch).filter(([field, value]) => !sameRegisterValue(entry.record.values[field], value))
            );
            if (Object.keys(changed).length === 0) continue;
            const [problem] =
              spec.check?.({ merged: { ...entry.record.values, ...changed }, existing: entry.record, patch: changed, lookups }) ?? [];
            if (problem) throw new ImportRegisterConflictError(`${update.code}: ${problem} — ${AGAIN}`);
            writes.push({
              id: update.id,
              before: entry.row,
              set: toColumns(entity, changed),
              ...(typeof changed["name"] === "string" ? { name: changed["name"] } : {}),
              ...(changed["workCenterCodes"] !== undefined ? { stations: changed["workCenterCodes"] as readonly string[] } : {}),
            });
          }

          // Two rows that trade names would meet the unique index halfway: a
          // name another of these rows still holds is parked first.
          if (spec.uniqueName) {
            const held = new Map([...current.values()].map(({ row }) => [row["name"] as string, row["id"] as string]));
            const renamed = new Set(writes.flatMap((write) => (write.name === undefined ? [] : [write.id])));
            for (const write of writes) {
              const holder = write.name === undefined ? undefined : held.get(write.name);
              // A holder that keeps its name (changed since the plan) is the
              // unique index's 409.
              if (holder === undefined || holder === write.id || !renamed.has(holder)) continue;
              await tx.update(table).set({ name: holder } as Row).where(eq(id, holder));
            }
          }
          for (const write of writes) {
            if (Object.keys(write.set).length > 0) {
              const [after] = (await tx
                .update(table)
                .set((touch ? { ...write.set, updatedAt: new Date() } : write.set) as Row)
                .where(eq(id, write.id))
                .returning()) as Row[];
              const entry = auditRow(entity, write.before, after!, lookups);
              if (entry) log.push(entry);
            }
            if (write.stations) await writeStations(tx, write.id, write.stations, true);
          }

          for (const part of chunks(plan.creates)) {
            const inserted = (await tx
              .insert(table)
              .values(part.map((create) => ({ [TABLES[entity].code]: create.code, ...toColumns(entity, create.values) })) as Row[])
              .returning()) as Row[];
            const byCode = new Map(inserted.map((row) => [row[TABLES[entity].code] as string, row]));
            for (const create of part) {
              const row = byCode.get(create.code)!;
              const entry = auditRow(entity, null, row, lookups);
              if (entry) log.push(entry);
              const stations = create.values["workCenterCodes"] as readonly string[] | undefined;
              if (stations) await writeStations(tx, row["id"] as string, stations, false);
            }
          }
          for (const part of chunks(log)) await tx.insert(auditLog).values(part.map((entry) => ({ ...entry, userId })));

          return {
            created: plan.creates.length,
            updated: plan.updates.length,
            registersCreated: { units: [] as string[], articleGroups: [] as string[] },
          };
        });
      } catch (err) {
        // A row the file names (a customer, a resource, a kostnadsställe …)
        // was deleted between the plan and the write.
        if (isForeignKeyViolation(err)) {
          throw new ImportRegisterConflictError(`En post som filen pekar på togs bort medan importen pågick — ${AGAIN}`);
        }
        throw err;
      }
    },

    // --- the material register -------------------------------------------------

    async executeMaterialPlan(plan: MaterialImportPlan, userId: string | null = null) {
      return db.transaction(async (tx) => {
        const repo = createMaterialRepository(tx);
        const current = new Map<string, MaterialRecord>();
        // FOR UPDATE, as the card and Hämta gawds materiallista lock it:
        // edited_fields is read and written under the same lock.
        for (const part of chunks(plan.updates.map((u) => u.id).sort())) {
          const rows = await tx.select().from(materials).where(inArray(materials.id, part)).orderBy(asc(materials.id)).for("update");
          for (const row of rows) current.set(row.id, materialRecord(row));
        }
        const log: (typeof auditLog.$inferInsert)[] = [];
        for (const update of plan.updates) {
          const record = current.get(update.id);
          if (!record) throw new ImportRegisterConflictError(`Materialet ${update.name} finns inte längre — ${AGAIN}`);
          const fields = (Object.keys(update.patch) as (keyof MaterialPatch)[]).filter((field) => !sameMaterialValue(field, record, update.patch));
          if (fields.length === 0) continue;
          const result = await repo.update(update.id, Object.fromEntries(fields.map((field) => [field, update.patch[field]])));
          if (result && result.changed.length > 0) {
            log.push({
              entityType: "material",
              entityId: result.after.name,
              action: "updated",
              detail: { before: auditFields(result.before, result.changed), after: auditFields(result.after, result.changed) },
              userId,
            });
          }
        }
        for (const create of plan.creates) {
          const row = await repo.create(create);
          log.push({ entityType: "material", entityId: row.name, action: "created", detail: auditFields(row, MATERIAL_CREATED_AUDIT_FIELDS), userId });
        }
        for (const part of chunks(log)) await tx.insert(auditLog).values(part);
        return {
          created: plan.creates.length,
          updated: plan.updates.length,
          registersCreated: { units: [] as string[], articleGroups: [] as string[] },
        };
      });
    },
  };
}

function materialRecord(row: MaterialRow): MaterialRecord {
  return {
    id: row.id,
    name: row.name,
    materialNumber: row.materialNumber,
    standardCode: row.standardCode,
    designations: row.designations,
    category: row.category,
    physicalDensity: row.physicalDensity === null ? null : Number(row.physicalDensity),
    tradeDensity: row.tradeDensity === null ? null : Number(row.tradeDensity),
    active: row.active,
  };
}

export type RegisterImportRepository = ReturnType<typeof createRegisterImportRepository>;
