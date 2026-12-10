// Download every edition of fawazahmed0/quran-api (the "quran-api" project; its npm package was unpublished)
// into ./data as local JSON assets, and validate each one.
//
// Usage: node scripts/download.mjs [--concurrency 8] [--only ind-,ara-]
// Re-running skips editions already downloaded and valid.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withTerms } from "./terms.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");
const EDITIONS_DIR = path.join(DATA, "editions");
const MIRRORS = [
  "https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1",
  "https://raw.githubusercontent.com/fawazahmed0/quran-api/1",
];
const TOTAL_VERSES = 6236;

const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : def;
};
const concurrency = Number(arg("--concurrency", 8));
const only = arg("--only", "")?.split(",").filter(Boolean) ?? [];

async function fetchJson(rel) {
  let lastErr;
  for (const base of MIRRORS) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(`${base}/${rel}`);
        if (!res.ok) throw new Error(`HTTP ${res.status} ${base}/${rel}`);
        return await res.json();
      } catch (e) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }
  }
  throw lastErr;
}

function validate(name, data) {
  const v = data?.quran;
  if (!Array.isArray(v) || v.length !== TOTAL_VERSES) throw new Error(`${name}: expected ${TOTAL_VERSES} verses, got ${v?.length}`);
  for (const x of v) {
    if (!Number.isInteger(x.chapter) || !Number.isInteger(x.verse) || typeof x.text !== "string") {
      throw new Error(`${name}: bad verse ${JSON.stringify(x).slice(0, 120)}`);
    }
  }
}

fs.mkdirSync(EDITIONS_DIR, { recursive: true });

const info = await fetchJson("info.min.json");
if (info?.verses?.count !== TOTAL_VERSES || info.chapters?.length !== 114) throw new Error("unexpected info.json");
fs.writeFileSync(path.join(DATA, "info.json"), JSON.stringify(info));

const editions = await fetchJson("editions.min.json");
let names = Object.values(editions).map((e) => e.name).sort();
if (only.length) names = names.filter((n) => only.some((p) => n.startsWith(p)));
console.log(`${names.length} editions to fetch`);

const failed = [];
let done = 0;
const queue = [...names];
async function worker() {
  for (let name; (name = queue.shift()); ) {
    const file = path.join(EDITIONS_DIR, `${name}.json`);
    try {
      if (fs.existsSync(file)) {
        try { validate(name, JSON.parse(fs.readFileSync(file, "utf8"))); done++; continue; } catch {}
      }
      const data = await fetchJson(`editions/${name}.min.json`);
      validate(name, data);
      fs.writeFileSync(file, JSON.stringify(data));
    } catch (e) {
      failed.push({ name, error: String(e.message ?? e) });
    }
    if (++done % 25 === 0) console.log(`${done}/${names.length}`);
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

// Local index: same fields as upstream editions.json, CDN links replaced by a local path.
const index = Object.values(editions)
  .filter((e) => fs.existsSync(path.join(EDITIONS_DIR, `${e.name}.json`)))
  .map(({ link, linkmin, ...rest }) => withTerms({ ...rest, file: `editions/${rest.name}.json` }))
  .sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync(path.join(DATA, "editions.json"), JSON.stringify(index));

console.log(`ok: ${index.length}/${Object.keys(editions).length} editions in ${EDITIONS_DIR}`);
if (failed.length) {
  console.error(`failed (${failed.length}):`);
  for (const f of failed) console.error(`  ${f.name}: ${f.error}`);
  process.exitCode = 1;
}
