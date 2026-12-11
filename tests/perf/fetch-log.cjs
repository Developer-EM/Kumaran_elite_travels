/**
 * Preload for performance measurement only (never loaded by the app itself):
 *   NODE_OPTIONS="--require ./tests/perf/fetch-log.cjs" PERF_FETCH_LOG=<file> next start
 * Wraps the server's fetch and appends one JSON line per Supabase request (database, auth,
 * storage): when it started, how long it took, the method, the path and the status. supabase-js
 * makes every query through fetch, so this counts and times the database round trips of each admin
 * page. Query strings are cut to 120 characters; keys travel in headers and are never written.
 */
const { appendFileSync } = require('node:fs');

const file = process.env.PERF_FETCH_LOG;
// Read on each request: next start loads .env.local after this preload has run.
const supabaseHost = () => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').host;
  } catch {
    return '';
  }
};

if (file && typeof globalThis.fetch === 'function') {
  const original = globalThis.fetch;
  globalThis.fetch = async function loggedFetch(input, init) {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const host = supabaseHost();
    if (!host || url.host !== host) return original(input, init);
    const method = (init && init.method) || (typeof input === 'object' && 'method' in input && input.method) || 'GET';
    const start = Date.now();
    const t0 = performance.now();
    let status = 0;
    try {
      const res = await original(input, init);
      status = res.status;
      return res;
    } finally {
      const line = { t: start, ms: Math.round(performance.now() - t0), method, path: url.pathname, query: url.search.slice(0, 120), status };
      try {
        appendFileSync(file, JSON.stringify(line) + '\n');
      } catch {
        /* measuring must never break the app */
      }
    }
  };
}
