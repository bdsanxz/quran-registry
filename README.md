# quran-registry

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://www.apache.org/licenses/LICENSE-2.0)

The Qur'an as plain JSON, ready to use as **local assets**. It has 492 editions in 98 languages plus full verse metadata, color-coded **tajweed** for the Uthmani Hafs text, and bundled **Quranic fonts**. No API calls at runtime.

The data comes from [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api) (upstream license: Unlicense). That project's npm package `quran-api` was unpublished in 2022, so this repo keeps a validated copy and repackages it per language.

## Download

Each [release](https://github.com/bdsanxz/quran-registry/releases/latest) has:

| Asset | Contents | Size |
|---|---|---|
| `quran-base.zip` | `info.json` (metadata), `editions.json` (index of all editions), and all 33 Arabic editions (Uthmani Hafs, simple, IndoPak, Warsh, Qaloon, …) | ~10 MB |
| `quran-<language>.zip` | All editions for one language, plus `editions-<language>.json` | ~0.3–20 MB |
| `quran-base-tajweed.zip`, `quran-<language>-tajweed.zip` | The same files plus the tajweed edition, `tajweed-rules.json` and `info.json`, so one download is enough | +~1.5 MB |
| `registry.json` | Every asset with its URL, size, sha256 and editions | — |

Every zip, original or tajweed, also contains `fonts/` with Quranic fonts and a ready-made CSS file (see [Fonts](#fonts)).

Get the base plus the languages you want, and unzip them all into the same folder:

```bash
TAG=v1.0.1
BASE=https://github.com/bdsanxz/quran-registry/releases/download/$TAG
mkdir -p assets/quran && cd assets/quran
for a in base indonesian english; do curl -sSLO "$BASE/quran-$a.zip" && unzip -oq "quran-$a.zip" && rm "quran-$a.zip"; done
```

Result:

```
assets/quran/
  info.json
  editions.json
  editions-indonesian.json
  editions-english.json
  editions/ara-quranuthmanihaf.json
  editions/ind-indonesianislam.json
  fonts/quran-fonts.css
  ...
```

Want tajweed? Use `quran-indonesian-tajweed.zip` instead of `quran-indonesian.zip` (and so on).

Language asset names are the language in lowercase with spaces and symbols replaced by hyphens: `quran-indonesian.zip`, `quran-english.zip`, `quran-malay.zip`, `quran-javanese.zip`, `quran-chinese-simplified.zip`, and so on. [`registry.json`](registry.json) lists all of them.

## Data format

**`editions/<name>.json`**: one translation or script, with exactly 6236 verses in the same order in every edition:

```json
{ "quran": [ { "chapter": 1, "verse": 1, "text": "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ" }, ... ] }
```

Edition names follow `{iso639-3}-{author}`. The suffix `-la` means Latin script (transliteration) and `-lad` means Latin with diacritics.

**`info.json`**: `chapters[]` with `name`, `englishname`, `arabicname` and `revelation`, and per verse `juz`, `page`, `ruku`, `manzil`, `maqra`, `sajda` and `line`. It also has `juzs`, `pages`, `rukus`, `manzils`, `maqras` and `sajdas` with their start and end.

**`editions.json` / `editions-<language>.json`**: `[{ name, author, language, direction, source, comments, file, terms }]`. `terms` says what you may do with that edition (see [Translation rights](#translation-rights)):

```json
"terms": { "source": "tanzil", "commercial": false, "terms_url": "https://tanzil.net/trans/", "note": "Tanzil: non-commercial use only; ..." }
```

```js
import info from "./assets/quran/info.json" with { type: "json" };
import arab from "./assets/quran/editions/ara-quranuthmanihaf.json" with { type: "json" };
import indo from "./assets/quran/editions/ind-indonesianislam.json" with { type: "json" };

const i = arab.quran.findIndex((v) => v.chapter === 2 && v.verse === 255);
console.log(arab.quran[i].text, indo.quran[i].text);
```

### Popular editions

- Arabic (base): `ara-quranuthmanihaf` (Uthmani Hafs), `ara-quransimple`, `ara-quranindopak`, `ara-quranwarsh`, `ara-quranqaloon`
- Indonesian: `ind-indonesianislam` (Kemenag), `ind-kingfahdcomplex`, `ind-muhammadquraish` (M. Quraish Shihab), `ind-jalaladdinalmah`, `ind-thesabiqcompany`
- English: `eng-ummmuhammad` (Saheeh International), `eng-mustafakhattaba` (The Clear Quran), `eng-abdelhaleem`, `eng-muhammadasad`

**Joined tanwin (since v1.0.1).** The upstream texts wrote a space between a word ending in a tanwin and the alif or alif maqsura after it (2:2 "هُدࣰ ى" instead of "هُدࣰى"). [`scripts/text/join_tanwin.py`](scripts/text/join_tanwin.py) removes that space and nothing else: 2,418 places in `ara-quranuthmanihaf` (and its tajweed edition), 2,425–2,426 in the Bazzi, Doori, Qumbul, Shouba and Soosi editions, and 1 (44:33) in Warsh and Qaloon. After the fix every verse of `ara-quranuthmanihaf` has the same number of words as the King Fahd Complex Hafs text (checked with [`scripts/text/check_tanwin.py`](scripts/text/check_tanwin.py) against the Quran.com API `qpc_hafs` text). The mushaf layout's word numbers were renumbered to match ([`scripts/mushaf/remap_words.py`](scripts/mushaf/remap_words.py)).

Known upstream gaps: `urd-muhammadtahirul` has 217 empty verses, and `tam-abdulhameedbaqa-la` and `tam-abdulhameedbaqa-lad` have 1 each.

## Tajweed

The `-tajweed` assets add `editions/ara-quranuthmanihaf-tajweed.json`. It is the King Fahd Complex Uthmani Hafs text (`ara-quranuthmanihaf`), unchanged, with a list of tajweed spans per verse:

```json
{ "chapter": 1, "verse": 1, "text": "بِسۡمِ ٱللَّهِ …",
  "tajweed": [ { "rule": "hamzat_wasl", "start": 7, "end": 8 }, { "rule": "hamzat_wasl", "start": 15, "end": 16 }, ... ] }
```

`start`/`end` are offsets into `text` (end exclusive) in UTF-16 code units, so `text.slice(start, end)` works directly in JavaScript. Spans can be nested (for example a madd inside a ghunnah); when coloring, let the **shortest** span win.

`tajweed-rules.json` describes the 18 rules: `id`, `group`, `color`, `name` (`ar`, `id`, `en`) and `description` (`id`, `en`).

| Rule | Color | | Rule | Color |
|---|---|---|---|---|
| `hamzat_wasl`, `lam_shamsiyyah`, `silent` | `#AAAAAA` | | `ikhfa_shafawi` | `#D500B7` |
| `ghunnah` | `#FF7E1E` | | `idgham_shafawi` | `#58B800` |
| `idgham_ghunnah` | `#169777` | | `idgham_mutajanisayn`, `idgham_mutaqaribayn` | `#A1A1A1` |
| `idgham_no_ghunnah` | `#169200` | | `qalqalah` | `#DD0008` |
| `iqlab` | `#26BFFD` | | `madd_2` | `#537FFF` |
| `ikhfa` | `#9400A8` | | `madd_246`, `madd_munfasil` | `#4050FF` |
| | | | `madd_muttasil` / `madd_6` | `#2144C1` / `#000EBC` |

Render to HTML:

```js
import tajweed from "./assets/quran/editions/ara-quranuthmanihaf-tajweed.json" with { type: "json" };
import rules from "./assets/quran/tajweed-rules.json" with { type: "json" };

const color = Object.fromEntries(rules.map((r) => [r.id, r.color]));
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function renderTajweed(verse) {
  const cuts = [...new Set([0, verse.text.length, ...verse.tajweed.flatMap((a) => [a.start, a.end])])].sort((a, b) => a - b);
  let html = "";
  for (let i = 0; i < cuts.length - 1; i++) {
    const [s, e] = [cuts[i], cuts[i + 1]];
    const rule = verse.tajweed.filter((a) => a.start <= s && a.end >= e).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
    const piece = esc(verse.text.slice(s, e));
    html += rule ? `<span class="tj-${rule.rule}" style="color:${color[rule.rule]}">${piece}</span>` : piece;
  }
  return html;
}

document.querySelector("#ayah").innerHTML = renderTajweed(tajweed.quran[7]); // 2:1 … use class="quran" for the font
```

**How it is made.** The rules are quran-registry's own engine ([`scripts/tajweed/engine.mjs`](scripts/tajweed/engine.mjs)). It reads the marks of the King Fahd text (sukun vs. silent marks, merged vs. plain tanwin, small meem, maddah, small letters) and applies the Hafs 'an 'Asim rules: noon/meem sakinah and tanwin, qalqalah, the madd types, hamzat al-wasl, lam shamsiyyah and silent letters. It was checked word by word against the independent [cpfair/quran-tajweed](https://github.com/cpfair/quran-tajweed) annotations (CC BY 4.0) with [`scripts/tajweed/benchmark.mjs`](scripts/tajweed/benchmark.mjs): 13 of 18 rules match 100%, the rest ≥ 98.4%. The remaining differences are deliberate choices, for example يَٰٓأَيُّهَا and هَٰٓؤُلَآءِ as madd munfasil, and the madd at the end of an ayah as munfasil. This is a reading aid, not a substitute for learning from a teacher.

## Mushaf layout

`data/mushaf/madani-15-lines.json` is the line-by-line layout of the 604-page Madinah Mushaf: 15 lines per page, and 8 lines on pages 1 and 2. `layout` has one entry per page with its `lines` in order. Each line is one of:

```json
{ "type": "surah_name", "chapter": 2 }
{ "type": "basmallah" }
{ "type": "ayah", "ranges": [ { "chapter": 2, "verse": 255, "from": 1, "to": 9 } ] }
```

`from` and `to` are 1-based, inclusive word indexes into the whitespace-split text of that verse in `editions/ara-quranuthmanihaf.json`. A line can hold several ranges, for example the end of one verse and the start of the next. The file has no Quran text and no glyphs, only the layout. Every word of the 6236 verses appears once, in order, across the pages. Surah 1 has no separate basmallah line because its first verse is the basmallah, and neither does surah 9.

**Source.** [quran-qcf4](https://github.com/MohamadHajjRabee/quran-qcf4) v1.1.0 by Mohamad Hajj Rabee, the `pages/` JSON (the Madinah Mushaf, 1441 AH print, with the line of every word). Its JSON is under the **MIT License**; the fonts in that package carry their own restrictions and are not used here. The MIT notice is in [ATTRIBUTION.md](ATTRIBUTION.md).

**Alignment.** quran-qcf4 splits words differently from the edition. Both sides are reduced to a letter skeleton (only letters are kept; diacritics, tatweel, hamza carriers, every alif form and the small waw/yeh are left out, ة = ه, ى = ي), and each verse's skeletons are aligned with a monotone sequence match. Each edition word takes the line of the source word that holds its first aligned letter. An edition word with no letters goes with the word before it, or with the word after it at the start of a verse. Each verse's letters align exactly in 5,743 of 6,236 verses; the other 493 verses have 534 of 269,949 letters unaligned, all of them hamza-seat spellings where the two texts differ.

**Known difference.** In 36 pages (120–123, 144–145, 531–534, 564–570, 575–576, 583–600) the first or last verse differs from `data/info.json` `pages.references`. The raw source already places those verses on the other page, so the difference is between the two datasets, not in the conversion. The checker lists these pages and fails on any other difference.

Rebuild and check (the source is fetched from npm into an empty folder, not committed):

```bash
mkdir -p /path/to/quran-qcf4 && cd /path/to/quran-qcf4 && npm pack quran-qcf4@1.1.0 && tar -xzf quran-qcf4-1.1.0.tgz
cd /path/to/quran-registry
python3 -I scripts/mushaf/build_layout.py --source /path/to/quran-qcf4/package/pages
python3 -I scripts/mushaf/check_layout.py
```

## Surah names

`surah-names.json` (in the base zips since v1.0.1) gives each surah's name and meaning per language:

```json
{ "chapter": 2, "ar": { "name": "سُوْرَةُ البَقَرَةِ" }, "en": { "name": "Al-Baqara", "meaning": "The Cow" },
  "id": { "name": "Al-Baqarah", "meaning": "Sapi Betina, Lembu" }, "ms": { "name": "Al-Baqarah", "meaning": "Lembu, Sapi Betina" },
  "zh": { "meaning": "黄牛" }, "th": { "name": "อัล-บะเกาะเราะฮฺ" } }
```

`en` and `ar` come from `info.json`. `id`, `ms`, `zh` (Simplified) and `th` come from the surah tables of the Indonesian, Malay, Chinese and Thai Wikipedia, under **CC BY-SA 4.0** (not Apache 2.0; see [ATTRIBUTION.md](ATTRIBUTION.md)). The Thai table has Thai transliterated names but no meanings, so `th` has `name` only. Values are copied as written in the source.

```bash
python3 -I scripts/names/fetch_tables.py --out /path/to/wikipedia-surah-names
python3 -I scripts/names/build_names.py --pages /path/to/wikipedia-surah-names
```

## Fonts

Every zip has `fonts/`: the King Fahd Complex Hafs font from [qurancomplex.gov.sa/fonts](https://qurancomplex.gov.sa/fonts) and a fallback from the fonts listed at [tanzil.net/docs/quranic_fonts](https://tanzil.net/docs/quranic_fonts):

| File | Font | License |
|---|---|---|
| `kfgqpc-hafs-v30.ttf` | KFGQPC Hafs V3 (version 3.0), King Fahd Glorious Quran Printing Complex. Made for the Uthmani Hafs text | KFGQPC license: free to use, copy and distribute; **must not be sold or modified** |
| `scheherazade-regular.ttf` | Scheherazade, SIL International. Covers every edition | SIL Open Font License 1.1 |
| `quran-fonts.css` | `@font-face` rules and a `.quran` class | Apache 2.0 |

```html
<link rel="stylesheet" href="assets/quran/fonts/quran-fonts.css">
<p class="quran" id="ayah"></p>
```

KFGQPC Hafs V3 covers the whole King Fahd text, including the open tanwin marks (U+08F0–U+08F2) that the earlier v0.14 lacked. For an ayah-end ornament, write U+06DD before the ayah number in Arabic-Indic digits (`۝١٢`). `quran-fonts.css` puts Scheherazade after it for the other editions and scripts. The fonts keep their own licenses (`fonts/KFGQPC-LICENSE.txt`, `fonts/OFL.txt`); they are **not** under the Apache License.

## Repository layout

```
data/info.json            metadata
data/editions.json        index of all 492 editions
data/editions/*.json      every edition (~650 MB in total)
data/tajweed/             tajweed edition + tajweed-rules.json (generated)
data/fonts/               Quranic fonts, their licenses, quran-fonts.css
data/mushaf/              Madani 15-line page layout (madani-15-lines.json)
data/surah-names.json     surah names and meanings per language (CC BY-SA 4.0 parts)
registry.json             asset list of the latest release
scripts/download.mjs      refresh data/ from upstream (validates each edition)
scripts/terms.mjs         tag each edition with its usage terms
scripts/text/             join_tanwin.py (fix split tanwin) and check_tanwin.py
scripts/names/            fetch_tables.py and build_names.py (surah-names.json)
scripts/tajweed/          tajweed engine, rule table, generator, benchmark
scripts/mushaf/           layout converter (build_layout.py), word renumbering (remap_words.py) and checker (check_layout.py)
scripts/build-release.mjs build dist/*.zip (original + -tajweed) + registry.json
```

To update and release:

```bash
node scripts/download.mjs
python3 -I scripts/text/join_tanwin.py
node scripts/tajweed/generate.mjs
node scripts/build-release.mjs v1.0.1
gh release create v1.0.1 dist/*
```

To compare the engine with cpfair/quran-tajweed (clone it into `references/`, and get `quran-uthmani.txt` from [tanzil.net](https://tanzil.net/download/)):

```bash
node scripts/tajweed/benchmark.mjs quran-uthmani.txt
```

## License

The [Apache License 2.0](LICENSE) covers quran-registry's own work: the packaging, the indexes and metadata, the tajweed annotations and the scripts. You may use, share and modify that work, including commercially; when you redistribute it, include `LICENSE` and [`NOTICE`](NOTICE) and say what you changed. The text of the Qur'an is not anyone's creative work, so it is not claimed by this license. Earlier releases (v1.1.0 to v1.3.0, since withdrawn) were published under CC BY 4.0. The license does **not** override the rights of each translation's translator or publisher (see [Translation rights](#translation-rights)), and the fonts in `fonts/` keep their own licenses (see [Fonts](#fonts)).

Credit line:

> Quran data: [quran-registry](https://github.com/bdsanxz/quran-registry) by bdsanxz, licensed under [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). Based on [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api). Translation: <author of the edition you use>.

Every release zip contains `LICENSE`, `NOTICE` and [`ATTRIBUTION.md`](ATTRIBUTION.md), and `registry.json` carries the same `license` and `attribution` fields, so the source stays traceable wherever the files end up. Please also credit the translator of each edition you show (`author` and `source` in `editions.json`).

### Translation rights

Translations belong to their translators and publishers. quran-registry passes on the copies collected by quran-api, and each edition's `terms` field records what is known:

| `terms.source` | Editions | `commercial` | What it means |
|---|---|---|---|
| `tanzil` | 174 | `false` | Taken from [Tanzil](https://tanzil.net/trans/), whose terms say the translations are for **non-commercial use only**; for other use get permission from the translator or publisher. If you use more than three Tanzil translations, link to https://tanzil.net/trans/. |
| `qurancomplex` | 28 | `"unknown"` | From the King Fahd Glorious Quran Printing Complex. Check its terms before commercial use. |
| `other` | 290 | `"unknown"` | Rights stay with the translator or publisher. Check `source` before commercial use. |

For a commercial app, pick editions whose terms you have checked, or get permission from the publisher. To list the Tanzil editions in one language:

```js
import eds from "./assets/quran/editions-indonesian.json" with { type: "json" };
console.log(eds.filter((e) => e.terms.commercial === false).map((e) => e.name));
```

This is a summary, not legal advice.
