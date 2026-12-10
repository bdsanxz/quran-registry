// Package data/ into release assets in dist/:
//   quran-base.zip          info.json + editions.json (full index) + all Arabic editions + mushaf/madani-15-lines.json + surah-names.json
//   quran-<language>.zip    editions/<code>-*.json for one language + editions-<language>.json
//   *-tajweed.zip           every asset above also comes in a tajweed version: the same files plus
//                           editions/ara-quranuthmanihaf-tajweed.json, tajweed-rules.json and info.json,
//                           so a single download gives Arabic with tajweed + that language's translations
//   registry.json           machine-readable list of assets, editions, sizes, sha256
// Every zip also carries LICENSE (Apache 2.0), NOTICE and ATTRIBUTION.md so the source stays traceable.
// Every zip extracts into the same layout, so base + any languages can be unzipped into one folder.
//
// Usage: node scripts/build-release.mjs [tag]

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");
const DIST = path.join(ROOT, "dist");
const STAGE = path.join(DIST, ".stage");
const tag = process.argv[2] ?? "v0.0.0-dev";
const REPO = "bdsanxz/quran-registry";
const BASE_LANGUAGE = "Arabic";

const editions = JSON.parse(fs.readFileSync(path.join(DATA, "editions.json"), "utf8"));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const sha256 = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

const LEGAL = [
  { src: path.join(ROOT, "LICENSE"), dest: "LICENSE" },
  { src: path.join(ROOT, "NOTICE"), dest: "NOTICE" },
  { src: path.join(ROOT, "ATTRIBUTION.md"), dest: "ATTRIBUTION.md" },
  // Quranic fonts (own licenses, see data/fonts/README.md), shipped in every zip.
  ...fs.readdirSync(path.join(DATA, "fonts")).filter((f) => !f.startsWith("."))
    .map((f) => ({ src: path.join(DATA, "fonts", f), dest: `fonts/${f}` })),
];

function makeZip(assetName, contentFiles /* [{src, dest}] */) {
  const files = [...LEGAL, ...contentFiles];
  const dir = path.join(STAGE, assetName);
  for (const { src, dest } of files) {
    const out = path.join(dir, dest);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(src, out);
  }
  const zip = path.join(DIST, assetName);
  // Sorted file list + -X (no extra attrs) keeps the archive stable between builds.
  const list = files.map((f) => f.dest).sort();
  execFileSync("zip", ["-X", "-9", "-q", zip, ...list], { cwd: dir });
  return { asset: assetName, size: fs.statSync(zip).size, sha256: sha256(zip),
    url: `https://github.com/${REPO}/releases/download/${tag}/${assetName}` };
}

const groups = new Map();
for (const e of editions) {
  if (!groups.has(e.language)) groups.set(e.language, []);
  groups.get(e.language).push(e);
}

const editionFile = (e) => ({ src: path.join(DATA, e.file), dest: e.file });
const TAJWEED_EDITION = "ara-quranuthmanihaf-tajweed";
const TAJWEED = [
  { src: path.join(DATA, "tajweed", `${TAJWEED_EDITION}.json`), dest: `editions/${TAJWEED_EDITION}.json` },
  { src: path.join(DATA, "tajweed", "tajweed-rules.json"), dest: "tajweed-rules.json" },
];
const INFO = { src: path.join(DATA, "info.json"), dest: "info.json" };
for (const f of TAJWEED) if (!fs.existsSync(f.src)) throw new Error(`missing ${f.src}: run node scripts/tajweed/generate.mjs`);
// Madani 15-line page layout (line-exact, built by scripts/mushaf/build_layout.py). Base zips only.
const MUSHAF = { src: path.join(DATA, "mushaf", "madani-15-lines.json"), dest: "mushaf/madani-15-lines.json" };
// Surah names and meanings per language (scripts/names/build_names.py). Base zips only.
const NAMES = { src: path.join(DATA, "surah-names.json"), dest: "surah-names.json" };
if (!fs.existsSync(NAMES.src)) throw new Error(`missing ${NAMES.src}: run python3 -I scripts/names/build_names.py --pages <dir>`);
if (!fs.existsSync(MUSHAF.src)) throw new Error(`missing ${MUSHAF.src}: run python3 -I scripts/mushaf/build_layout.py --source <pages dir>`);
/** The original asset, plus its tajweed twin (same files + tajweed edition, rules and info.json). */
function makePair(name, files) {
  const original = makeZip(`${name}.zip`, files);
  const dests = new Set(files.map((f) => f.dest));
  const extra = [INFO, ...TAJWEED].filter((f) => !dests.has(f.dest));
  const tajweed = makeZip(`${name}-tajweed.zip`, [...files, ...extra]);
  return { ...original, tajweed };
}
const summary = (e) => ({ name: e.name, author: e.author, direction: e.direction, file: e.file, commercial: e.terms?.commercial ?? "unknown", terms_source: e.terms?.source });

// Base
const arabic = groups.get(BASE_LANGUAGE);
const base = makePair("quran-base", [
  { src: path.join(DATA, "info.json"), dest: "info.json" },
  { src: path.join(DATA, "editions.json"), dest: "editions.json" },
  ...arabic.map(editionFile),
  MUSHAF,
  NAMES,
]);

// One zip per non-Arabic language
const languages = [];
for (const [language, list] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
  if (language === BASE_LANGUAGE) continue;
  const s = slug(language);
  const indexFile = path.join(STAGE, `editions-${s}.json`);
  fs.mkdirSync(STAGE, { recursive: true });
  fs.writeFileSync(indexFile, JSON.stringify(list));
  const z = makePair(`quran-${s}`, [{ src: indexFile, dest: `editions-${s}.json` }, ...list.map(editionFile)]);
  languages.push({ language, slug: s, code: list[0].name.split("-")[0], ...z, editions: list.map(summary) });
}

const registry = {
  name: "quran-registry",
  tag,
  repository: `https://github.com/${REPO}`,
  license: "Apache-2.0",
  license_url: "https://www.apache.org/licenses/LICENSE-2.0",
  license_scope: "Apache 2.0 covers quran-registry's own work: packaging, indexes, metadata, tajweed annotations and scripts. The Qur'an text itself is not claimed. Each translation keeps its translator's or publisher's rights: see `terms` in editions.json (`commercial`: false = non-commercial only, \"unknown\" = check the source). Fonts keep their own licenses. surah-names.json takes its id, ms, zh and th values from Wikipedia and is CC BY-SA 4.0.",
  edition_terms: { tanzil: { commercial: false, terms_url: "https://tanzil.net/trans/", note: "Non-commercial only; commercial use needs the translator's or publisher's permission. Link to https://tanzil.net/trans/ if you use more than three." } },
  attribution: `Quran data: quran-registry (https://github.com/${REPO}) by bdsanxz, licensed under Apache 2.0. Based on fawazahmed0/quran-api.`,
  source: "https://github.com/fawazahmed0/quran-api (upstream: Unlicense)",
  total_editions: editions.length,
  total_languages: groups.size,
  tajweed: {
    edition: TAJWEED_EDITION,
    base_edition: "ara-quranuthmanihaf",
    riwayah: "Hafs 'an 'Asim",
    rules_file: "tajweed-rules.json",
    note: "Every asset has a -tajweed twin: the same files plus the tajweed edition, tajweed-rules.json and info.json.",
  },
  fonts: {
    note: "Every zip has fonts/: KFGQPC Hafs V3 from https://qurancomplex.gov.sa/fonts and Scheherazade, each under its own license (not Apache 2.0). See fonts/README.md.",
    css: "fonts/quran-fonts.css",
    files: [
      { file: "fonts/kfgqpc-hafs-v30.ttf", font: "KFGQPC Hafs V3 3.0", license: "KFGQPC EULA: use, copy, distribute; no sale or modification", license_file: "fonts/KFGQPC-LICENSE.txt" },
      { file: "fonts/scheherazade-regular.ttf", font: "Scheherazade 2.100 (SIL)", license: "OFL-1.1", license_file: "fonts/OFL.txt" },
    ],
  },
  base: { ...base, contents: ["info.json", "editions.json", "editions/ara-*.json", "mushaf/madani-15-lines.json", "surah-names.json"], editions: arabic.map(summary) },
  languages,
};
fs.writeFileSync(path.join(DIST, "registry.json"), JSON.stringify(registry, null, 2));
fs.copyFileSync(path.join(DIST, "registry.json"), path.join(ROOT, "registry.json"));
fs.rmSync(STAGE, { recursive: true, force: true });

const all = [base, ...languages].flatMap((a) => [a, a.tajweed]);
const total = all.reduce((n, a) => n + a.size, 0);
console.log(`ok: ${all.length} zips (base + ${languages.length} languages, each original + tajweed), ${(total / 1e6).toFixed(1)} MB in ${DIST}`);
