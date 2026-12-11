#!/usr/bin/env python3
"""Make one fictional wrong-value page from the existing retained-value control."""

import argparse
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1] / "public/collections/print"
    source = (root / "fictional-flatten-text-retained.pdf").read_bytes()
    expected, stale = b"(KIT QA SAMPLE) Tj", b"(KIT Q4 SAMPLE) Tj"
    if source.count(expected) != 1 or len(stale) != len(expected):
        raise SystemExit("Unexpected source; refusing to modify offsets or stream length.")
    fixture = source.replace(expected, stale, 1)
    target = root / "fictional-flatten-stale-value.pdf"
    if args.check:
        if target.read_bytes() != fixture:
            raise SystemExit("Stale-value sample is not reproducible.")
    else:
        target.write_bytes(fixture)


if __name__ == "__main__":
    main()
