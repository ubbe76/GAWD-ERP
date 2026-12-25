import { chmodSync, copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The shell scripts of an installation, copied into a directory of the test's
// and run there for real, with a stand-in docker first on PATH. Never run
// them from the repository: a checkout can itself be an installation.

// SCRIPTS_UNDER_TEST=<a copy of scripts/> runs the tests on that copy, to see
// that they fail when something in it is broken.
const SCRIPTS = process.env.SCRIPTS_UNDER_TEST
  ? resolve(process.env.SCRIPTS_UNDER_TEST)
  : fileURLToPath(new URL("../../../../scripts", import.meta.url));

export const readScript = (path: string) => readFileSync(join(SCRIPTS, path), "utf8");

export const executable = (path: string, content: string) => {
  writeFileSync(path, content);
  chmodSync(path, 0o755);
};

// <dir>/scripts with these scripts, and everything in scripts/lib, which they
// source.
export const copyScripts = (dir: string, names: string[]) => {
  mkdirSync(join(dir, "scripts/lib"), { recursive: true });
  const lib = readdirSync(join(SCRIPTS, "lib"))
    .filter((name) => name.endsWith(".sh"))
    .map((name) => `lib/${name}`);
  for (const name of [...names, ...lib]) {
    copyFileSync(join(SCRIPTS, name), join(dir, "scripts", name));
    chmodSync(join(dir, "scripts", name), 0o755);
  }
};

// The caller's environment without what would steer the scripts or git.
export const cleanEnv = (): NodeJS.ProcessEnv => {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) if (/^(ERP_|NAV_|GIT_|DOCKER_|COMPOSE_)/.test(key)) delete env[key];
  return env;
};

// How pg_dump ends a finished dump since 16.10: the line that says so is not
// the last one.
export const DUMP_END = "--\n-- PostgreSQL database dump complete\n--\n\n\\unrestrict abc123\n\n";
