// Generate tajweed data from the King Fahd Complex Uthmani Hafs edition:
//   data/tajweed/ara-quranuthmanihaf-tajweed.json   same text + "tajweed": [{ rule, start, end }]
//   data/tajweed/tajweed-rules.json                 rule ids, names (ar/id/en), descriptions, colors
//
// Usage: node scripts/tajweed/generate.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { annotate, RULES } from "./engine.mjs";
import { RULE_INFO } from "./rules.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE = "ara-quranuthmanihaf";
const OUT = path.join(ROOT, "data", "tajweed");

if (RULE_INFO.map((r) => r.id).sort().join() !== [...RULES].sort().join()) throw new Error("rules.mjs and engine RULES differ");

const src = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "editions", `${SOURCE}.json`), "utf8"));
const counts = Object.fromEntries(RULES.map((r) => [r, 0]));
const quran = src.quran.map((v) => {
  const tajweed = annotate(v.text);
  for (const a of tajweed) {
    if (!(a.start >= 0 && a.end <= v.text.length && a.start < a.end)) throw new Error(`bad span ${v.chapter}:${v.verse} ${JSON.stringify(a)}`);
    counts[a.rule]++;
  }
  return { chapter: v.chapter, verse: v.verse, text: v.text, tajweed };
});
if (quran.length !== 6236) throw new Error("expected 6236 verses");

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `${SOURCE}-tajweed.json`), JSON.stringify({
  edition: `${SOURCE}-tajweed`,
  base_edition: SOURCE,
  riwayah: "Hafs 'an 'Asim",
  reading: "wasl (continuous); ayah-final rules assume stopping at the end of each ayah",
  offsets: "start/end are code-point offsets into text (end exclusive); all characters are in the BMP, so they equal JS string indices",
  generator: "quran-registry scripts/tajweed/engine.mjs",
  quran,
}));
fs.writeFileSync(path.join(OUT, "tajweed-rules.json"), JSON.stringify(RULE_INFO, null, 2));

const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`ok: ${quran.length} verses, ${total} annotations`);
for (const [r, n] of Object.entries(counts)) console.log(`  ${r.padEnd(20)} ${n}`);
