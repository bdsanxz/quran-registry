#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Fetch the Wikipedia surah tables used for data/surah-names.json.

Saves, per language, the rendered HTML of the page (Chinese in the zh-cn variant, so
names are Simplified) and its revision id into <out>/<lang>.html and <out>/revisions.json.
Wikipedia text is CC BY-SA 4.0.

Usage: python3 -I scripts/names/fetch_tables.py --out <folder>
"""
import argparse
import json
import os
import urllib.parse
import urllib.request

PAGES = {
    "id": ("id.wikipedia.org", "Daftar surah dalam Al Quran", None),
    "ms": ("ms.wikipedia.org", "Senarai Surah Al-Quran", None),
    "th": ("th.wikipedia.org", "รายชื่อซูเราะฮ์ในอัลกุรอาน", None),
    "zh": ("zh.wikipedia.org", "蘇拉", "zh-cn"),
}
UA = "quran-registry-build/1.0 (https://github.com/bdsanxz/quran-registry)"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    revs = {}
    for lang, (host, title, variant) in PAGES.items():
        q = {"action": "parse", "page": title, "prop": "text|revid", "format": "json", "redirects": "1"}
        if variant:
            q["variant"] = variant
        req = urllib.request.Request(f"https://{host}/w/api.php?" + urllib.parse.urlencode(q), headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=60) as r:
            d = json.load(r)["parse"]
        with open(os.path.join(args.out, f"{lang}.html"), "w", encoding="utf-8") as f:
            f.write(d["text"]["*"])
        revs[lang] = {"title": d["title"], "revid": d["revid"],
                      "url": f"https://{host}/w/index.php?title={urllib.parse.quote(d['title'])}&oldid={d['revid']}"}
        print(lang, d["title"], d["revid"])
    with open(os.path.join(args.out, "revisions.json"), "w", encoding="utf-8") as f:
        json.dump(revs, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
