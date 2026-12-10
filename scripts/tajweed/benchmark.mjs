// Compare our engine (on ara-quranuthmanihaf) with cpfair/quran-tajweed (on the Tanzil text) as an
// independent reference. Needs references/quran-tajweed (git clone https://github.com/cpfair/quran-tajweed)
// and the Tanzil text it was built on (see that repo's README):
//   node scripts/tajweed/benchmark.mjs <quran-uthmani.txt> [rule] [samples]
//
// Texts differ in encoding, so annotations are compared by anchor: (ayah, word, base-letter index)
// of the letter where each annotation starts, only in words whose base letters line up.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { annotate, isSeatToken } from "./engine.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const [tanzilFile, onlyRule, samplesArg] = process.argv.slice(2);
const samples = Number(samplesArg ?? 0);

const RULE_MAP = { idghaam_ghunnah: "idgham_ghunnah", idghaam_no_ghunnah: "idgham_no_ghunnah",
  idghaam_shafawi: "idgham_shafawi", idghaam_mutajanisayn: "idgham_mutajanisayn",
  idghaam_mutaqaribayn: "idgham_mutaqaribayn" };

const tanzil = new Map(fs.readFileSync(tanzilFile, "utf8").split(/\r?\n/).filter((l) => /^\d+\|\d+\|/.test(l))
  .map((l) => { const [s, a, ...t] = l.split("|"); return [`${s}:${a}`, t.join("|")]; }));
const ref = JSON.parse(fs.readFileSync(path.join(ROOT, "references/quran-tajweed/output/tajweed.hafs.uthmani-pause-sajdah.json"), "utf8"));
const ours = JSON.parse(fs.readFileSync(path.join(ROOT, "data/editions/ara-quranuthmanihaf.json"), "utf8")).quran;

const NORM = { "أ": "ا", "إ": "ا", "آ": "ا", "ؤ": "و", "ئ": "ي", "ى": "ي" };
const isBase = (c) => /[ء-غف-يٱ]/.test(c); // no tatweel
/**
 * char index -> [word, letter] and per-word normalized base-letter strings.
 * skipWords drops leading words (Tanzil prefixes the basmalah to each surah's first ayah).
 */
function anchors(text, skipWords = 0) {
  const map = new Array(text.length).fill(null);
  const words = [], raw = [];
  let w = -1, li = -1, cur = "", started = false, skipped = 0, pendingHamza = null;
  let rawCur = "";
  const flush = () => { if (cur) { words.push(cur); raw.push(rawCur); } cur = ""; rawCur = ""; li = -1; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === " ") {
      if (started && (text[i + 1] === "ا" || text[i + 1] === "ى") && /[\u064B\u08F0]/.test(text.slice(Math.max(0, i - 3), i)) && isSeatToken(text, i + 1)) continue;
      if (started) { flush(); started = false; }
      continue;
    }
    if (!started && /[ء-يٱ]/.test(c)) {
      if (skipped < skipWords) { skipped++; while (i < text.length && text[i] !== " ") i++; continue; }
      started = true; w++;
    }
    if (!started) continue;
    rawCur += c;
    if (isBase(c)) {
      const n = NORM[c] ?? c;
      // Tanzil writes "ءا" where KFGQPC writes "ا" + hamza mark: count it as one letter.
      if (n === "ا" && cur.endsWith("ء")) { cur = cur.slice(0, -1); li--; if (pendingHamza !== null) map[pendingHamza] = null; }
      li++; cur += n;
      pendingHamza = n === "ء" ? i : null;
    }
    map[i] = li < 0 ? null : [w, li];
  }
  flush();
  return { map, words, raw };
}

const stats = {};
const examples = {};
let wordsTotal = 0, wordsAligned = 0;
for (const v of ours) {
  const key = `${v.chapter}:${v.verse}`;
  const tText = tanzil.get(key);
  const A = anchors(v.text), B = anchors(tText, v.verse === 1 && v.chapter !== 1 && v.chapter !== 9 ? 4 : 0);
  const aligned = new Set();
  // Words may contain non-letter tokens (\u06DE); compare by word lists without those.
  const aw = A.words, bw = B.words;
  wordsTotal += bw.length;
  if (aw.length === bw.length) aw.forEach((x, i) => { if (x === bw[i]) { aligned.add(i); wordsAligned++; } });
  const anchorOf = (map, pos) => map[pos] ?? map.slice(pos).find(Boolean);
  const collect = (list, map, mapRule) => {
    const s = new Map();
    for (const a of list) {
      const rule = mapRule ? (RULE_MAP[a.rule] ?? a.rule) : a.rule;
      if (onlyRule && rule !== onlyRule) continue;
      const an = anchorOf(map, a.start);
      if (!an || !aligned.has(an[0])) continue;
      s.set(`${rule}|${an[0]}|${an[1]}`, a);
    }
    return s;
  };
  const mine = collect(annotate(v.text), A.map, false);
  const theirs = collect(ref.find ? refIndex(key) : [], B.map, true);
  for (const k of new Set([...mine.keys(), ...theirs.keys()])) {
    const rule = k.split("|")[0];
    const st = (stats[rule] ??= { both: 0, onlyOurs: 0, onlyRef: 0 });
    const kind = mine.has(k) && theirs.has(k) ? "both" : mine.has(k) ? "onlyOurs" : "onlyRef";
    st[kind]++;
    if (kind !== "both" && samples) {
      const ex = ((examples[rule] ??= { onlyOurs: [], onlyRef: [] })[kind]);
      if (ex.length < samples) {
        const word = Number(k.split("|")[1]);
        ex.push(`${key}  ${A.raw[word]}  ${A.raw[word + 1] ?? ""}  [letter ${k.split("|")[2]}]`);
      }
    }
  }
}

var _refIdx;
function refIndex(key) {
  _refIdx ??= new Map(ref.map((e) => [`${e.surah}:${e.ayah}`, e.annotations]));
  return _refIdx.get(key) ?? [];
}

console.log(`aligned words: ${wordsAligned}/${wordsTotal} (${(100 * wordsAligned / wordsTotal).toFixed(1)}%)`);
console.log("rule".padEnd(22), "agree".padStart(7), "onlyOurs".padStart(9), "onlyRef".padStart(8), "precision".padStart(10), "recall".padStart(8));
for (const [rule, s] of Object.entries(stats).sort()) {
  const p = s.both / (s.both + s.onlyOurs || 1), r = s.both / (s.both + s.onlyRef || 1);
  console.log(rule.padEnd(22), String(s.both).padStart(7), String(s.onlyOurs).padStart(9), String(s.onlyRef).padStart(8),
    (100 * p).toFixed(1).padStart(9) + "%", (100 * r).toFixed(1).padStart(7) + "%");
}
if (samples) for (const [rule, ex] of Object.entries(examples)) {
  console.log(`\n== ${rule}\n  only ours:\n    ${ex.onlyOurs.join("\n    ")}\n  only ref:\n    ${ex.onlyRef.join("\n    ")}`);
}
