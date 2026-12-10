#!/usr/bin/env python3
"""Build data/mushaf/madani-15-lines.json from the quran-qcf4 page files.

Source: quran-qcf4 (https://github.com/MohamadHajjRabee/quran-qcf4), JSON data under
the MIT license. Its pages/NNN.json files are the 604 pages of the King Fahd Complex
Madinah Mushaf (1441 AH) with the line of every word. Only the page/line layout is
read here; the glyph codes and the fonts are not copied.

Fetch the source package (npm, not a git clone) into an empty folder:

    mkdir -p <dir> && cd <dir> && npm pack quran-qcf4@1.1.0 && tar -xzf quran-qcf4-1.1.0.tgz
    python3 -I scripts/mushaf/build_layout.py --source <dir>/package/pages

Word alignment (documented in README "Mushaf layout"):
  * The edition ara-quranuthmanihaf is split on whitespace. The source splits words
    differently, and it contains non-letter text (HTML entities such as &#1621; and
    sajda placeholders such as #1969).
  * Both sides are reduced to a letter skeleton: only Unicode letters are kept, then
    tatweel, ZWJ/ZWNJ, hamza carriers (ء ئ ؤ) and all alif forms (أ إ آ ٱ ا and the
    superscript alif U+0670) are dropped, the small waw/yeh (U+06E5, U+06E6) are
    dropped, ة becomes ه and ى becomes ي. Alif and small waw/yeh are dropped because
    the source and the edition spell them inconsistently (الرحمن against ٱلرَّحۡمَٰنِ,
    هُۥ against هُ).
  * The skeletons of one verse are aligned with difflib.SequenceMatcher (monotone, no
    autojunk). Each edition word takes the line of the source word that holds the
    aligned position of its first letter. An edition word with no letters takes the
    line of the next word. Letters that do not align (the source writes a yeh or
    waw in a hamza seat where the edition does not, and the reverse) are counted and
    reported; the build fails only if a verse has more than half of its letters
    unaligned.
  * Consecutive words of one verse on one line form one range {from, to}.
  * Verse-end markers ("end") and quarter/hizb markers ("quarter") are not edition
    words and are skipped.

Usage: python3 -I scripts/mushaf/build_layout.py --source <pages dir> [--out <file>]
"""

import argparse
import bisect
import difflib
import json
import os
import sys
import unicodedata

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_EDITION = os.path.join(ROOT, "data", "editions", "ara-quranuthmanihaf.json")
DEFAULT_OUT = os.path.join(ROOT, "data", "mushaf", "madani-15-lines.json")
SOURCE_VERSION = "1.1.0"
MAX_UNALIGNED_SHARE = 0.5  # a verse fails if more than this share of its letters do not align

# Letters dropped from the skeleton: tatweel, ZWNJ, ZWJ, hamza carriers, every alif form, small waw/yeh.
_DROP = {"ـ", "‌", "‍", "ء", "ئ", "ؤ"}
_ALIF = {"أ", "إ", "آ", "ٱ", "ا", "ٰ", "ۥ", "ۦ"}
_MAP = {"ة": "ه", "ى": "ي"}


def skeleton(text):
    out = []
    for ch in unicodedata.normalize("NFD", text):
        if not unicodedata.category(ch).startswith("L") or ch in _DROP or ch in _ALIF:
            continue
        out.append(_MAP.get(ch, ch))
    return "".join(out)


def load_edition(path):
    with open(path, encoding="utf-8") as f:
        quran = json.load(f)["quran"]
    if len(quran) != 6236:
        raise SystemExit(f"edition has {len(quran)} verses, expected 6236")
    return [{"chapter": v["chapter"], "verse": v["verse"], "words": v["text"].split()} for v in quran]


def load_source_pages(pages_dir):
    pages = {}
    for p in range(1, 605):
        with open(os.path.join(pages_dir, f"{p:03d}.json"), encoding="utf-8") as f:
            d = json.load(f)
        if d["page"] != p:
            raise SystemExit(f"{p:03d}.json says page {d['page']}")
        pages[p] = d["lines"]
    return pages


def align_verse(key, ed_words, src):
    """Map each edition word (1-based index) to the (page, line) of its first letter.

    src is the list of (page, line, skeleton) source word tokens of this verse.
    Returns (mapping, unaligned_letters, total_letters).
    """
    ed_sk = [skeleton(w) for w in ed_words]
    src_sk = [s for (_, _, s) in src]
    A, B = "".join(ed_sk), "".join(src_sk)
    sm = difflib.SequenceMatcher(None, A, B, autojunk=False)
    blocks = sm.get_opcodes()
    matched = sum(b.size for b in sm.get_matching_blocks())
    unaligned = len(A) + len(B) - 2 * matched
    if len(A) and unaligned / len(A) > MAX_UNALIGNED_SHARE:
        raise SystemExit(f"verse {key}: {unaligned} of {len(A)} letters do not align\n  edition {A!r}\n  source  {B!r}")

    def to_source(x):
        for tag, i1, i2, j1, _ in blocks:
            if i1 <= x < i2:
                return j1 + (x - i1) if tag == "equal" else j1
        raise AssertionError("offset outside edition skeleton")

    starts, owners, pos = [], [], 0
    for idx, s in enumerate(src_sk):
        if s:
            starts.append(pos)
            owners.append(idx)
        pos += len(s)

    mapping = {}
    pending, pos = [], 0
    for wi, s in enumerate(ed_sk):
        if not s:
            # A word with no letters (a split tanween alif, for example إِثۡمࣰ ا) goes with the word before it.
            if mapping:
                mapping[wi + 1] = mapping[max(mapping)]
            else:
                pending.append(wi + 1)
            continue
        j = owners[bisect.bisect_right(starts, to_source(pos)) - 1]
        p, ln, _ = src[j]
        mapping[wi + 1] = (p, ln)
        for pw in pending:  # letterless words at the start of the verse: the line of this word
            mapping[pw] = (p, ln)
        pending = []
        pos += len(s)
    return mapping, unaligned, len(A)


def build(pages_dir, edition_path):
    editions = load_edition(edition_path)
    pages_lines = load_source_pages(pages_dir)

    src_by_verse = {}
    for p in range(1, 605):
        for ln in pages_lines[p]:
            for tok in ln["words"]:
                if tok["type"] != "word":
                    continue
                c, v = (int(x) for x in tok["verse_key"].split(":"))
                src_by_verse.setdefault((c, v), []).append((p, ln["line"], skeleton(tok["text"])))

    word_line = {}
    stats = {"verses": 0, "exact": 0, "unaligned": 0, "letters": 0, "verses_with_unaligned": 0}
    for vs in editions:
        key = (vs["chapter"], vs["verse"])
        mapping, unaligned, n_letters = align_verse(key, vs["words"], src_by_verse.get(key, []))
        stats["verses"] += 1
        stats["letters"] += n_letters
        stats["unaligned"] += unaligned
        stats["verses_with_unaligned"] += unaligned > 0
        stats["exact"] += unaligned == 0
        for wi, line in mapping.items():
            word_line[(key, wi)] = line

    ranges_by_line = {}
    for vs in editions:
        key = (vs["chapter"], vs["verse"])
        cur = None  # [line, range dict]
        for wi in range(1, len(vs["words"]) + 1):
            line = word_line[(key, wi)]
            if cur and cur[0] == line and cur[1]["to"] == wi - 1:
                cur[1]["to"] = wi
            else:
                if cur:
                    ranges_by_line.setdefault(cur[0], []).append(cur[1])
                cur = [line, {"chapter": key[0], "verse": key[1], "from": wi, "to": wi}]
        ranges_by_line.setdefault(cur[0], []).append(cur[1])

    layout = []
    for p in range(1, 605):
        out_lines = []
        for ln in pages_lines[p]:
            kinds = {t["type"] for t in ln["words"]}
            if kinds == {"surah_header"}:
                out_lines.append({"type": "surah_name", "chapter": ln["words"][0]["sura"]})
            elif kinds == {"bismillah"}:
                out_lines.append({"type": "basmallah"})
            elif "word" in kinds and kinds <= {"word", "end", "quarter"}:
                rs = ranges_by_line.get((p, ln["line"]))
                if not rs:
                    raise SystemExit(f"page {p} line {ln['line']} has words but no ranges")
                out_lines.append({"type": "ayah", "ranges": rs})
            else:
                raise SystemExit(f"page {p} line {ln['line']}: unexpected token types {sorted(kinds)}")
        layout.append({"page": p, "lines": out_lines})
    return layout, stats


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", required=True, help="folder with 001.json ... 604.json (quran-qcf4 pages/)")
    ap.add_argument("--edition", default=DEFAULT_EDITION)
    ap.add_argument("--out", default=DEFAULT_OUT)
    args = ap.parse_args()

    layout, s = build(args.source, args.edition)
    print(f"alignment: {s['exact']} of {s['verses']} verses align exactly on letters; "
          f"{s['unaligned']} of {s['letters']} letters ({s['unaligned'] / s['letters']:.3%}) unaligned "
          f"in {s['verses_with_unaligned']} verses")
    doc = {
        "source": "quran-qcf4 (Madinah Mushaf 1441 AH layout, QCF4 Hafs), by Mohamad Hajj Rabee",
        "source_url": "https://github.com/MohamadHajjRabee/quran-qcf4",
        "license": "MIT",
        "license_url": "https://github.com/MohamadHajjRabee/quran-qcf4/blob/main/LICENSE.md",
        "version": SOURCE_VERSION,
        "pages": 604,
        "lines_per_page": 15,
        "words": "1-based indexes into the whitespace-split text of each verse in editions/ara-quranuthmanihaf.json",
        "layout": layout,
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write("\n")
    short = {p["page"]: len(p["lines"]) for p in layout if len(p["lines"]) != 15}
    print(f"wrote {args.out}: {len(layout)} pages; pages with a line count other than 15: {short}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
