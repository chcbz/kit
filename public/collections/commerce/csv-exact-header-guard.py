"""Check the first logical header before mapping CSV cells by name."""

import argparse
import csv
import sys


def checked_header(stream, delimiter=","):
    reader = csv.reader(stream, delimiter=delimiter, strict=True)
    header = next(reader, None)
    if not header:
        raise ValueError("Missing header")
    first, defects = {}, []
    for position, name in enumerate(header, 1):
        if not name.strip():
            defects.append(f"column {position}: blank")
        elif name in first:
            defects.append(f"column {position}: repeats column {first[name]}")
        else:
            first[name] = position
    if defects:
        raise ValueError("; ".join(defects))
    return header, reader


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", help="UTF-8 input, optionally with a BOM")
    separators = {"comma": ",", "tab": "\t", "semicolon": ";"}
    parser.add_argument("--separator", choices=separators, default="comma")
    args = parser.parse_args()
    try:
        with open(args.file, encoding="utf-8-sig", newline="") as stream:
            header, _ = checked_header(stream, separators[args.separator])
    except (OSError, UnicodeError, csv.Error) as error:
        # Do not print input cells, header labels, or a local path.
        print(f"Cannot read the header ({type(error).__name__}).", file=sys.stderr)
        return 2
    except ValueError as error:
        print(f"Header rejected: {error}", file=sys.stderr)
        return 1
    print(f"Header OK: {len(header)} nonblank, unique headings.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
