# -*- coding: utf-8 -*-
"""Minimal HTML table reader for the Wikipedia surah lists (stdlib only)."""
from html.parser import HTMLParser
import re


class _Tables(HTMLParser):
    SKIP = {"sup", "style", "script"}

    def __init__(self):
        super().__init__()
        self.tables, self._stack, self._cell, self._row, self._skip = [], [], None, None, 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table":
            self._stack.append({"class": a.get("class") or "", "rows": []})
        elif not self._stack:
            return
        elif tag in self.SKIP or "display:none" in (a.get("style") or "").replace(" ", ""):
            self._skip += 1
        elif tag == "tr":
            self._row = []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = {"th": tag == "th", "text": ""}
        elif tag == "br" and self._cell is not None:
            self._cell["text"] += "\n"

    def handle_endtag(self, tag):
        if tag == "table" and self._stack:
            self.tables.append(self._stack.pop())
        elif not self._stack:
            return
        elif tag in self.SKIP and self._skip:
            self._skip -= 1
        elif tag in ("td", "th") and self._cell is not None:
            self._row.append(self._cell)
            self._cell = None
        elif tag == "tr" and self._row is not None:
            self._stack[-1]["rows"].append(self._row)
            self._row = None

    def handle_data(self, data):
        if self._cell is not None and not self._skip:
            self._cell["text"] += data


def tables(html):
    p = _Tables()
    p.feed(html)
    return p.tables


def clean(s):
    return re.sub(r"[ \t ]+", " ", s).strip()
