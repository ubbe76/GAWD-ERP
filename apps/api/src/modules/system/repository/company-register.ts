import { eq } from "drizzle-orm";
import { systemSettings, type Db } from "@navet/db";
import { openSetting, upsertSetting } from "./secret-settings.js";

export const COMPANY_REGISTER_KEY = "company_register_api_key";

export async function readCompanyRegisterKey(db: Db): Promise<string | null> {
  const [row] = await db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, COMPANY_REGISTER_KEY));
  return (row && openSetting(COMPANY_REGISTER_KEY, row.value)) || null;
}

export async function writeCompanyRegisterKey(db: Db, value: string | null): Promise<void> {
  if (value === null) await db.delete(systemSettings).where(eq(systemSettings.key, COMPANY_REGISTER_KEY));
  else await upsertSetting(db, COMPANY_REGISTER_KEY, value);
}
