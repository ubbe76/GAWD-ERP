import { withoutQuery } from "./lib/proxyLog";

// Next writes the whole address when the API does not answer ("Failed to proxy
// http://api:4000/api/v1/customers?search=…"). What somebody searched for does
// not belong in the log.
export function register() {
  const write = console.error;
  console.error = (...args: unknown[]) => write(...args.map(withoutQuery));
}
