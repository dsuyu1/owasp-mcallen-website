#!/usr/bin/env python3
"""Stamp every CSS and JS link in public/**/*.html with ?v=<hash of the file>.

Browsers keep /css/styles.css and /js/*.js for a while, so a new page could
run with yesterday's stylesheet or script. With the hash in the URL, a changed
file gets a new URL and every phone fetches it. Run this after editing any CSS
or JS, and commit the HTML it changes:

    python3 tools/bust-cache.py
"""
import hashlib
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / "public"
REF = re.compile(r'(?P<attr>(?:href|src)=")(?P<path>/?(?:css|js)/[\w./-]+\.(?:css|js))(?:\?v=[0-9a-f]*)?"')


def version(path, cache={}):
    if path not in cache:
        cache[path] = hashlib.sha256((ROOT / path).read_bytes()).hexdigest()[:10]
    return cache[path]


def main():
    changed = 0
    for html in sorted(ROOT.rglob("*.html")):
        text = html.read_text(encoding="utf-8")

        def stamp(m):
            rel = m.group("path")
            # Relative links ("js/x.js") only appear on the home page, at the root.
            target = rel.lstrip("/") if rel.startswith("/") else str(html.parent.relative_to(ROOT) / rel)
            if not (ROOT / target).is_file():
                print(f"missing: {target} (in {html.relative_to(ROOT)})", file=sys.stderr)
                return m.group(0)
            return f'{m.group("attr")}{rel}?v={version(target)}"'

        new = REF.sub(stamp, text)
        if new != text:
            html.write_text(new, encoding="utf-8")
            changed += 1
            print(f"stamped {html.relative_to(ROOT)}")
    print(f"{changed} page(s) changed")


if __name__ == "__main__":
    main()
