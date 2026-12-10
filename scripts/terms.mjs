// Usage terms per edition. quran-registry's Apache 2.0 license covers its own work (packaging, indexes,
// tajweed annotations, scripts); it does not override the rights of each edition's translator,
// publisher or source. This adds a `terms` object to every edition entry so apps can check it.
//   node scripts/terms.mjs   re-tag data/editions.json in place

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TANZIL_TERMS_URL = "https://tanzil.net/trans/";

export function termsFor(edition) {
  const src = `${edition.source || ""} ${edition.comments || ""}`;
  if (/tanzil\.net/i.test(src)) {
    return {
      source: "tanzil",
      commercial: false,
      terms_url: TANZIL_TERMS_URL,
      note: "Tanzil: non-commercial use only; for other use get permission from the translator or publisher. If you use more than three Tanzil translations, link to https://tanzil.net/trans/.",
    };
  }
  if (/qurancomplex\.gov\.sa/i.test(src)) {
    return {
      source: "qurancomplex",
      commercial: "unknown",
      terms_url: "https://qurancomplex.gov.sa/",
      note: "King Fahd Glorious Quran Printing Complex. Rights stay with the publisher; check its terms before commercial use.",
    };
  }
  return {
    source: "other",
    commercial: "unknown",
    terms_url: /^https?:\/\//.test(edition.source || "") ? edition.source.split(/\s|,/)[0] : null,
    note: "Rights stay with the translator or publisher; check the source before commercial use.",
  };
}

export const withTerms = (e) => ({ ...e, terms: termsFor(e) });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "editions.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8")).map(withTerms);
  fs.writeFileSync(file, JSON.stringify(list));
  const count = (k) => list.filter((e) => e.terms.source === k).length;
  console.log(`terms: tanzil ${count("tanzil")}, qurancomplex ${count("qurancomplex")}, other ${count("other")} (of ${list.length})`);
}
