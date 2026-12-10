#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build data/surah-names.json: surah names and meanings per language.

Inputs: the pages saved by fetch_tables.py (CC BY-SA 4.0, Wikipedia) and data/info.json.
  id  "Daftar surah dalam Al Quran": name from "Judul Bahasa Arab" (without a leading "Surah "),
      meaning from "Judul Bahasa Indonesia".
  ms  "Senarai Surah Al-Quran": name from "Tajuk Bahasa Arab" (without a leading "Surah "), meaning from the first
      line of "Tajuk Bahasa Melayu" (the second line is Jawi).
  zh  "蘇拉" (zh-cn variant): meaning from "中文名".
  th  "รายชื่อซูเราะฮ์ในอัลกุรอาน": name from the first line of "ชื่อไทย" (a Thai
      transliteration; the page has no Thai meanings, so th has no meaning).
  en  info.json name / englishname;  ar  info.json arabicname.
Every value is copied as written in its source; nothing is translated here.
Fails unless every table has chapters 1..114 in order with non-empty values.

Usage: python3 -I scripts/names/build_names.py --pages <folder from fetch_tables.py>
"""
import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from tables import clean, tables  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "data", "surah-names.json")
COLUMNS = {
    "id": {"name": "Judul Bahasa Arab", "meaning": "Judul Bahasa Indonesia"},
    "ms": {"name": "Tajuk Bahasa Arab", "meaning": "Tajuk Bahasa Melayu"},
    "zh": {"meaning": "中文名"},
    "th": {"name": "ชื่อไทย"},
}


def first_line(s):
    return clean(s.split("\n")[0]).strip("‎‏ ")


def read(lang, html):
    t = [t for t in tables(html) if len(t["rows"]) >= 115][0]
    head = [clean(c["text"]) for c in t["rows"][0]]
    cols = {k: head.index(v) for k, v in COLUMNS[lang].items()}
    out = []
    for n, row in enumerate(t["rows"][1:], 1):
        num = clean(row[0]["text"])
        if num != str(n):
            sys.exit(f"FAIL {lang}: row {n} has number {num!r}")
        entry = {}
        for key, i in cols.items():
            v = first_line(row[i]["text"])
            if key == "name" and lang in ("id", "ms"):
                v = re.sub(r"^Surah\s+", "", v)
            if not v:
                sys.exit(f"FAIL {lang}: empty {key} in chapter {n}")
            entry[key] = v
        out.append(entry)
    if len(out) != 114:
        sys.exit(f"FAIL {lang}: {len(out)} rows")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", required=True)
    args = ap.parse_args()
    with open(os.path.join(args.pages, "revisions.json"), encoding="utf-8") as f:
        revs = json.load(f)
    with open(os.path.join(ROOT, "data", "info.json"), encoding="utf-8") as f:
        info = json.load(f)["chapters"]
    langs = {}
    for lang in COLUMNS:
        with open(os.path.join(args.pages, f"{lang}.html"), encoding="utf-8") as f:
            langs[lang] = read(lang, f.read())
    chapters = []
    for i, c in enumerate(info):
        entry = {"chapter": c["chapter"],
                 "ar": {"name": c["arabicname"]},
                 "en": {"name": c["name"], "meaning": c["englishname"]}}
        for lang in COLUMNS:
            entry[lang] = langs[lang][i]
        chapters.append(entry)
    doc = {
        "description": "Surah names and meanings per language. Each value is copied from its source; "
                       "th has a Thai transliterated name only (its source has no meanings).",
        "license": "CC BY-SA 4.0 for the id, ms, zh and th values (Wikipedia); en and ar come from info.json",
        "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
        "sources": {lang: {**revs[lang], "columns": COLUMNS[lang]} for lang in COLUMNS},
        "chapters": chapters,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"wrote {os.path.relpath(OUT, ROOT)}: {len(chapters)} chapters")


if __name__ == "__main__":
    main()
