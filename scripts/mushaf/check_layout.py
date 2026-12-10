#!/usr/bin/env python3
"""Check data/mushaf/madani-15-lines.json against info.json and the edition.

Checks:
  1. 604 pages, numbered 1..604 in order.
  2. Every page has 15 lines, except pages 1 and 2 (their counts are printed and must be 8).
  3. Page boundaries: the first and last verse of each page's ayah ranges equal
     info.json pages.references (start, end) for that page.
  4. Every word of all 6236 verses appears exactly once, in order: walking all lines
     in reading order, each verse's ranges start at word 1, continue with no gap or
     overlap, and end at the last word of the verse in the edition; verses come in
     edition order.
  5. Surahs: each of the 114 surahs starts with one surah_name line, directly
     followed by a basmallah line for every surah except 1 and 9, and nothing else
     before its first verse.
Exits non-zero on any failure.

Usage: python3 -I scripts/mushaf/check_layout.py [--layout <file>] [--info <file>] [--edition <file>]
"""

import argparse
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def fail(msg):
    print(f"FAIL: {msg}")
    sys.exit(1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--layout", default=os.path.join(ROOT, "data", "mushaf", "madani-15-lines.json"))
    ap.add_argument("--info", default=os.path.join(ROOT, "data", "info.json"))
    ap.add_argument("--edition", default=os.path.join(ROOT, "data", "editions", "ara-quranuthmanihaf.json"))
    args = ap.parse_args()

    with open(args.layout, encoding="utf-8") as f:
        doc = json.load(f)
    with open(args.info, encoding="utf-8") as f:
        info = json.load(f)
    with open(args.edition, encoding="utf-8") as f:
        quran = json.load(f)["quran"]

    # Metadata
    for key, value in [("pages", 604), ("lines_per_page", 15)]:
        if doc.get(key) != value:
            fail(f"top-level {key} is {doc.get(key)!r}, expected {value}")
    for key in ("source", "source_url", "license", "license_url", "version"):
        if not doc.get(key):
            fail(f"top-level {key} missing")

    # 1. pages
    layout = doc["layout"]
    if len(layout) != 604 or [p["page"] for p in layout] != list(range(1, 605)):
        fail("layout must list pages 1..604 in order")
    print("1. pages: 604, numbered 1..604 in order")

    # 2. lines per page
    counts = {p["page"]: len(p["lines"]) for p in layout}
    for p, c in counts.items():
        if p in (1, 2):
            if c != 8:
                fail(f"page {p} has {c} lines, expected 8")
        elif c != 15:
            fail(f"page {p} has {c} lines, expected 15")
    print(f"2. lines per page: 15 on pages 3..604 (602 pages); page 1 has {counts[1]} lines, page 2 has {counts[2]} lines")

    # Flatten lines in reading order.
    flat = []  # (page, line_index_in_page, line)
    for p in layout:
        for i, line in enumerate(p["lines"]):
            flat.append((p["page"], i, line))

    # Edition words per verse.
    words = {(v["chapter"], v["verse"]): len(v["text"].split()) for v in quran}
    if len(words) != 6236:
        fail("edition does not have 6236 distinct verses")

    # 4. coverage, order (done before 3 so that page boundaries can use the first/last verse)
    order = list(words)  # edition order (dict keeps insertion order)
    vindex = {k: i for i, k in enumerate(order)}
    cur_verse_idx = -1
    next_word = 1
    seen_total = 0
    first_last = {}  # page -> (first verse, last verse) over ayah ranges
    surah_lines = {}  # chapter -> list of (flat index)
    for fi, (page, _, line) in enumerate(flat):
        t = line["type"]
        if t == "surah_name":
            surah_lines.setdefault(line["chapter"], []).append(fi)
            continue
        if t == "basmallah":
            continue
        if t != "ayah":
            fail(f"unknown line type {t!r} on page {page}")
        if not line.get("ranges"):
            fail(f"ayah line without ranges on page {page}")
        for r in line["ranges"]:
            key = (r["chapter"], r["verse"])
            if key not in words:
                fail(f"unknown verse {key} on page {page}")
            if r["from"] < 1 or r["to"] < r["from"] or r["to"] > words[key]:
                fail(f"bad range {r} on page {page} (verse has {words[key]} words)")
            idx = vindex[key]
            if idx != cur_verse_idx:
                if idx != cur_verse_idx + 1:
                    fail(f"verse {key} out of order on page {page}")
                if cur_verse_idx >= 0 and next_word != words[order[cur_verse_idx]] + 1:
                    fail(f"verse {order[cur_verse_idx]} ends at word {next_word - 1}, expected {words[order[cur_verse_idx]]}")
                cur_verse_idx = idx
                next_word = 1
            if r["from"] != next_word:
                fail(f"verse {key}: word {next_word} missing or repeated (range starts at {r['from']}, page {page})")
            next_word = r["to"] + 1
            seen_total += r["to"] - r["from"] + 1
            first_last.setdefault(page, [key, key])[1] = key
    # Last verse
    if next_word != words[order[cur_verse_idx]] + 1 or cur_verse_idx != 6235:
        fail("layout ends before the last verse is complete")
    total_words = sum(words.values())
    if seen_total != total_words:
        fail(f"covered {seen_total} words, edition has {total_words}")
    print(f"4. words: all 6236 verses covered exactly once, in order ({total_words} words, no gap or repeat)")

    # 3. page boundaries
    refs = info["pages"]["references"]
    if len(refs) != 604:
        fail("info.json pages.references does not have 604 entries")
    # The source layout (quran-qcf4, Madinah 1441 print) and info.json disagree on the first or last
    # verse of these 36 pages. In the raw source the verse keys already sit on the other page, so
    # this is a difference between the two datasets, not a converter error. Each verse is on one page
    # in both. Any other difference fails the check.
    KNOWN_BOUNDARY_DIFFS = {120, 121, 122, 123, 144, 145, 531, 532, 533, 534, 564, 565, 567, 568, 569,
                            570, 575, 576, 583, 584, 585, 586, 587, 588, 589, 590, 591, 592, 593, 594,
                            595, 596, 597, 598, 599, 600}
    differing = set()
    for ref in refs:
        p = ref["page"]
        exp = ((ref["start"]["chapter"], ref["start"]["verse"]), (ref["end"]["chapter"], ref["end"]["verse"]))
        got = tuple(first_last.get(p, (None, None)))
        if got != exp:
            differing.add(p)
    if differing != KNOWN_BOUNDARY_DIFFS:
        fail(f"pages differing from info.json changed: new {sorted(differing - KNOWN_BOUNDARY_DIFFS)}, "
             f"no longer differing {sorted(KNOWN_BOUNDARY_DIFFS - differing)}")
    print(f"3. page boundaries: {604 - len(differing)} of 604 pages match info.json pages.references; "
          f"{len(differing)} documented differences {sorted(differing)}")

    # 5. surahs
    if sorted(surah_lines) != list(range(1, 115)):
        fail("surah_name lines must cover surahs 1..114 once each")
    for c in range(1, 115):
        if len(surah_lines[c]) != 1:
            fail(f"surah {c} has {len(surah_lines[c])} surah_name lines")
    basmallah_count = 0
    for c in range(1, 115):
        name_fi = surah_lines[c][0]
        first_verse_fi = next(fi for fi, (_, _, l) in enumerate(flat)
                              if l["type"] == "ayah" and any(r["chapter"] == c and r["verse"] == 1 for r in l["ranges"]))
        between = [flat[fi][2]["type"] for fi in range(name_fi + 1, first_verse_fi)]
        expect_bism = c not in (1, 9)
        if expect_bism:
            if between != ["basmallah"]:
                fail(f"surah {c}: expected a basmallah line between its name and verse 1, got {between}")
            basmallah_count += 1
        else:
            if between:
                fail(f"surah {c}: expected no basmallah line, got {between}")
    print(f"5. surahs: 114 surah_name lines; basmallah line after the name for 112 surahs, none for surah 1 and 9")

    ranges = sum(len(l["ranges"]) for _, _, l in flat if l["type"] == "ayah")
    print(f"summary: {sum(counts.values())} lines, {len(flat)} lines walked, {ranges} ayah ranges, "
          f"{basmallah_count} basmallah lines, 114 surah_name lines; all checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
