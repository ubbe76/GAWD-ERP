"use client";

import Link from "next/link";
import { useCan } from "../PermissionsProvider";
import buttonStyles from "./Button.module.css";

// "Importera" on a register's own page: the page Importera och exportera
// with the register's file type chosen. Imports are the administrator's.
export function ImportLink({ typ }: { typ: string }) {
  const can = useCan();
  if (!can(["admin"])) return null;
  return (
    <Link href={`/system/import?typ=${typ}`} className={`${buttonStyles.button} ${buttonStyles.ghost}`}>
      Importera
    </Link>
  );
}
