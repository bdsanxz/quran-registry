#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Renumber the word indexes of the mushaf layout after words were joined in the edition.

scripts/text/join_tanwin.py joins a split tanwin alif onto the word before it, so the
words after it in the verse move down by one. This maps every range of
data/mushaf/madani-15-lines.json from the old word split to the new one. A joined
token always sits on the line of its word (build_layout.py put letterless tokens with
the word before), so ranges stay contiguous; the script fails if one would not.

Usage: python3 -I scripts/mushaf/remap_words.py --old <old edition json> [--new <edition>] [--layout <file>]
"""
import argparse
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def load(path):
    with open(path, encoding="utf-8") as f:
        return {(v["chapter"], v["verse"]): v["text"].split(" ") for v in json.load(f)["quran"]}


def index_map(old, new):
    """old word number (1-based) -> new word number, by walking the joined text."""
    m, j, acc = {}, 0, ""
    for i, w in enumerate(old, 1):
        if acc == "":
            j += 1
        acc += w
        m[i] = j
        if acc == new[j - 1]:
            acc = ""
        elif not new[j - 1].startswith(acc):
            raise ValueError(f"cannot align word {i} {w!r}")
    if acc or j != len(new):
        raise ValueError("verse did not end aligned")
    return m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--old", required=True)
    ap.add_argument("--new", default=os.path.join(ROOT, "data", "editions", "ara-quranuthmanihaf.json"))
    ap.add_argument("--layout", default=os.path.join(ROOT, "data", "mushaf", "madani-15-lines.json"))
    args = ap.parse_args()
    old, new = load(args.old), load(args.new)
    maps = {k: index_map(old[k], new[k]) for k in old if old[k] != new[k]}
    with open(args.layout, encoding="utf-8") as f:
        raw = f.read()
    layout = json.loads(raw)
    changed = 0
    for page in layout["layout"]:
        for line in page["lines"]:
            for r in line.get("ranges", []):
                m = maps.get((r["chapter"], r["verse"]))
                if not m:
                    continue
                a, b = m[r["from"]], m[r["to"]]
                if (a, b) != (r["from"], r["to"]):
                    changed += 1
                r["from"], r["to"] = a, b
    # Same writer as build_layout.py: json.dump(..., ensure_ascii=False, indent=1).
    with open(args.layout, "w", encoding="utf-8") as f:
        json.dump(layout, f, ensure_ascii=False, indent=1)
        if raw.endswith("\n"):
            f.write("\n")
    print(f"verses remapped {len(maps)}, ranges changed {changed}")


if __name__ == "__main__":
    main()
