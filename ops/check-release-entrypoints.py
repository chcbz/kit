"""Require the offline editions advertised on Kit to match the README."""
from pathlib import Path
from html.parser import HTMLParser
import re

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    "sd-pixel-aspect": "tools/mp4-pasp-display-aspect-preview/index.html",
    "zip-delivery": "tools/zip-delivery-case-collision-review/index.html",
    "epub-smil-lab": "tools/epub-smil-audio-clip-continuity-review/index.html",
    "woff2-delivery": "tools/woff2-header-length-readback/index.html",
    "json-members": "tools/json-i-json-duplicate-member-review/index.html",
    "csv-header-guard": "collections/commerce/csv-duplicate-header-case.html",
    "webvtt-lab": "caption-preflight/webvtt-for-html-video.html",
}
PREFIX = "https://github.com/chcbz/kit/releases/tag/"


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = set()

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.urls.add(dict(attrs).get("href") or "")


def check():
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    for name, path in PAGES.items():
        start = PREFIX + name + "-v"
        expected = set(re.findall(r"\]\((" + re.escape(start) + r"\d+\.\d+\.\d+)\)", readme))
        links = Links()
        links.feed((ROOT / "public" / path).read_text(encoding="utf-8"))
        found = {url for url in links.urls if url.startswith(start)}
        if len(expected) != 1 or found != expected:
            raise SystemExit(f"{path}: {name} README tags {expected}, page tags {found}")
    print(f"Offline release links: {len(PAGES)} pages match README tags")


if __name__ == "__main__":
    check()
