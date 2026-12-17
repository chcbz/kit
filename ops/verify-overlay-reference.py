"""Check the public EPUBTest Media Overlays 1.0.0 fixture, not arbitrary books."""
import argparse
import csv
import hashlib
from decimal import Decimal
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

DIGEST = "9c291476fa1544e3c36337fd582abfa6b8a90b940d6f6c23e1a169f81e438924"


def seconds(value):
    hours, minutes, rest = value.split(":")
    return int(hours) * 3600 + int(minutes) * 60 + Decimal(rest)


def check(book):
    # Only this exact edition has the layout and clock syntax assumed below.
    with book.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != DIGEST:
            raise SystemExit("Expected the original EPUBTest Media Overlays v1.0.0 download.")
        stream.seek(0)
        with ZipFile(stream) as archive:
            package = ElementTree.fromstring(archive.read("EPUB/package.opf"))
            times = {e.get("refines"): seconds(e.text) for e in
                     package.findall('{*}metadata/{*}meta[@property="media:duration"]')}
            total = times.pop(None)
            print(f"Package: {total} s; sum: {sum(times.values())} s")
            for pos, item in enumerate(package.find("{*}manifest"), 1):
                if item.get("media-type") != "application/smil+xml":
                    continue
                root = ElementTree.fromstring(archive.read("EPUB/" + item.get("href")))
                pars = root.findall(".//{*}par")
                parents = {child: parent for parent in root.iter() for child in parent}
                changes = 0
                deltas = []
                for left, right in zip(pars, pars[1:]):
                    if parents[left] is not parents[right]:
                        changes += 1
                        continue
                    siblings = list(parents[left])
                    if siblings.index(right) != siblings.index(left) + 1:
                        continue
                    a, b = left.find("{*}audio"), right.find("{*}audio")
                    if a.get("src") == b.get("src"):
                        deltas.append(seconds(b.get("clipBegin")) - seconds(a.get("clipEnd")))
                print(f"Manifest {pos}: {len(pars)} clips, {changes} parent changes, "
                      f"{len(deltas)} comparisons")
                yield (pos, len(pars), len(deltas), sum(x > 0 for x in deltas),
                       sum(x < 0 for x in deltas))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("book", type=Path)
    parser.add_argument("summary", type=Path, nargs="?", help="Optional Kit member summary CSV")
    args = parser.parse_args()
    expected = list(check(args.book))
    if args.summary:
        columns = ("manifest_position", "audio_clips", "compared_pairs", "gaps", "overlaps")
        with args.summary.open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        if (len(rows) != len(expected) or any(row.get("status") != "checked" or
                [row.get(key) for key in columns] != list(map(str, values))
                for row, values in zip(rows, expected))):
            raise SystemExit("Summary mismatch. Check the edition and run all three members.")
        print("Summary matches: positions, clip counts, compared pairs, gaps and overlaps.")


if __name__ == "__main__":
    main()
