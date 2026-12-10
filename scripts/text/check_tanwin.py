#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Check the Uthmani Hafs word split against the King Fahd Complex text.

Compares the number of words in every verse of data/editions/ara-quranuthmanihaf.json
with the KFGQPC Hafs text served by the Quran.com API v4
(GET https://api.quran.com/api/v4/quran/verses/qpc_hafs, saved to a file; it is a
check only and is not shipped). The rub el hizb mark U+06DE counts as a separator on
both sides, and the reference's trailing ayah number is dropped.
Also checks that join_tanwin.py has nothing left to join in any ara-* edition.

Usage: python3 -I scripts/text/check_tanwin.py --reference <qpc_hafs.json>
Exits non-zero on any difference.
"""
import argparse
import json
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def words(text):
    text = re.sub(r"[\s ][٠-٩]+$", "", text)
    return text.replace("۞", " ").split()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--reference", required=True)
    args = ap.parse_args()
    with open(os.path.join(ROOT, "data", "editions", "ara-quranuthmanihaf.json"), encoding="utf-8") as f:
        ours = json.load(f)["quran"]
    with open(args.reference, encoding="utf-8") as f:
        ref = json.load(f)["verses"]
    if len(ours) != 6236 or len(ref) != 6236:
        sys.exit(f"FAIL: verse counts {len(ours)} / {len(ref)}")
    bad = []
    for o, r in zip(ours, ref):
        if r["verse_key"] != f"{o['chapter']}:{o['verse']}":
            sys.exit(f"FAIL: order differs at {r['verse_key']}")
        if len(words(o["text"])) != len(words(r["text_qpc_hafs"])):
            bad.append(r["verse_key"])
    print(f"word-count differences from KFGQPC: {len(bad)} {bad[:20]}")
    left = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "scripts", "text", "join_tanwin.py"), "--check"])
    if bad or left.returncode:
        sys.exit(1)
    print("OK")


if __name__ == "__main__":
    main()
