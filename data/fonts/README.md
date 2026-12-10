# Quranic fonts

These fonts are **not** covered by this repo's Apache 2.0 license; each keeps its own license, included here.

| File | Font | License |
|---|---|---|
| `kfgqpc-hafs-v30.ttf` | KFGQPC Hafs V3, version 3.0, King Fahd Glorious Quran Printing Complex, from https://qurancomplex.gov.sa/fonts/hafs | KFGQPC end-user license ([KFGQPC-LICENSE.txt](KFGQPC-LICENSE.txt)): free to use, copy and distribute; must not be sold or modified. Distributed unmodified. |
| `scheherazade-regular.ttf` | Scheherazade 2.100, SIL International | SIL Open Font License 1.1 ([OFL.txt](OFL.txt)) |
| `quran-fonts.css` | `@font-face` rules and a `.quran` class | Apache 2.0 (part of quran-registry) |

KFGQPC Hafs V3 matches the KFGQPC Uthmani Hafs text (`ara-quranuthmanihaf`), including the open tanwin marks U+08F0–U+08F2. It replaces KFGQPC HAFS Uthmanic Script v0.14, which had no glyphs for those marks. It draws the ayah-end ornament from U+06DD followed by the ayah number in Arabic-Indic digits (`۝١٢`); digits alone stay plain. Scheherazade stays in the font stack (as `quran-fonts.css` does) for the other editions and Arabic scripts.

Not included: me_quran (non-commercial use only), PDMS Saleem (license does not clearly allow redistribution), KFGQPC Uthman Taha Naskh (made for a different text).
