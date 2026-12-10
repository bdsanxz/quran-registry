#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Join the alif or alif maqsura that follows an open tanwin back onto its word.

The upstream copy of the King Fahd Complex texts writes a space between a word that
ends in a tanwin and the alif (or alif maqsura) that carries it, for example
"هُدࣰ ى" (2:2) instead of "هُدࣰى", and "نَارࣰ ا" instead of "نَارࣰا". The printed
mushaf and the King Fahd Complex text have one word there.

A token is joined to the previous word when:
  - the previous word ends in a tanwin mark (U+08F0-U+08F2 or U+064B-U+064D), and
  - the token, without pause and sajda marks (U+06D6-U+06ED, U+0610-U+061A) and
    sukun (U+0652), is a single alif (U+0627) or alif maqsura (U+0649).

Only the space is removed: every other character stays, so the letters of each verse
are unchanged (checked). Running it again changes nothing.

Usage: python3 -I scripts/text/join_tanwin.py [--check] [files...]
  default files: data/editions/ara-*.json
  --check: change nothing, exit 1 if any file still needs joining.
"""
import argparse
import glob
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TANWIN_END = re.compile(r"[ࣰ-ًࣲ-ٍ]$")
MARKS = re.compile(r"[ۖ-ۭؐ-ؚْ]")
CARRIERS = ("ا", "ى")


def join_text(text):
    """Return (new_text, number_of_joins)."""
    out, joins = [], 0
    for token in text.split(" "):
        if out and token and TANWIN_END.search(out[-1]) and MARKS.sub("", token) in CARRIERS:
            out[-1] += token
            joins += 1
        else:
            out.append(token)
    return " ".join(out), joins


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("files", nargs="*")
    args = ap.parse_args()
    files = args.files or sorted(glob.glob(os.path.join(ROOT, "data", "editions", "ara-*.json")))
    pending = 0
    for path in files:
        with open(path, encoding="utf-8") as f:
            raw = f.read()
        data = json.loads(raw)
        total = 0
        for verse in data["quran"]:
            new, joins = join_text(verse["text"])
            if joins:
                if new.replace(" ", "") != verse["text"].replace(" ", ""):
                    sys.exit(f"letters changed in {path} {verse['chapter']}:{verse['verse']}")
                verse["text"] = new
                total += joins
        if not total:
            continue
        pending += total
        print(f"{os.path.relpath(path, ROOT)}: {total} joins")
        if not args.check:
            # Keep the file's own layout: compact JSON, one line, UTF-8.
            compact = not raw.lstrip().startswith("{\n")
            with open(path, "w", encoding="utf-8") as f:
                if compact:
                    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
                else:
                    json.dump(data, f, ensure_ascii=False, indent=2)
                if raw.endswith("\n"):
                    f.write("\n")
    if args.check and pending:
        sys.exit(1)
    print(f"total {pending} joins" + (" needed" if args.check else ""))


if __name__ == "__main__":
    main()
