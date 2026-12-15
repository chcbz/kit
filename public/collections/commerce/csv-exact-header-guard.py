"""Check CSV headings alone, by required names, exact names, or exact order."""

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
        # TextIOWrapper may decode beyond this record. Strictly reject undecodable
        # bytes in a heading, not bytes buffered from later rows.
        name.encode("utf-8", errors="strict")
        if not name.strip():
            defects.append(f"column {position}: blank")
        elif name in first:
            defects.append(f"column {position}: repeats column {first[name]}")
        else:
            first[name] = position
    if defects:
        raise ValueError("; ".join(defects))
    return header, reader


def reject_ascii_collisions(header):
    """Additional per-file test only; do not change template matching."""
    fold = str.maketrans("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz")
    first = {}
    conflicts = []
    for pos, heading in enumerate(header, 1):
        key = heading.translate(fold)
        if key in first:
            conflicts.append(f"column {pos}: ASCII case collision with column {first[key]}")
        else:
            first[key] = pos
    if conflicts:
        raise ValueError("; ".join(conflicts))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", help="UTF-8 input, optionally with a BOM")
    separators = {"comma": ",", "tab": "\t", "semicolon": ";", "pipe": "|"}
    parser.add_argument("--separator", choices=separators, default="comma")
    parser.add_argument("--expect-columns", type=int, metavar="N",
                        help="require exactly N input headings (use the expected schema width, not a guess)")
    parser.add_argument("--reject-ascii-case-collisions", action="store_true",
                        help="reject names differing only by ASCII letter case within the input or template; "
                             "template matching remains exact")
    templates = parser.add_mutually_exclusive_group()
    templates.add_argument("--required-from", metavar="FILE",
                           help="require every heading from the template (same separator); order and extras are allowed")
    templates.add_argument("--exact-names-from", metavar="FILE",
                           help="require all and only the template headings, in any order")
    templates.add_argument("--ordered-from", metavar="FILE",
                           help="require exactly the same headings in the same order as this UTF-8 template")
    args = parser.parse_args()
    if args.expect_columns is not None and args.expect_columns < 1:
        parser.error("--expect-columns must be positive")
    template = next((value for value in (args.required_from, args.exact_names_from, args.ordered_from)
                     if value is not None), None)
    role = "input"
    try:
        with open(args.file, encoding="utf-8-sig", errors="surrogateescape", newline="") as stream:
            header, _ = checked_header(stream, separators[args.separator])
        if args.reject_ascii_case_collisions:
            reject_ascii_collisions(header)
        if args.expect_columns is not None and len(header) != args.expect_columns:
            print(f"Header rejected: expected {args.expect_columns} columns, parsed {len(header)} "
                  f"with --separator {args.separator}. Check the separator and export layout.", file=sys.stderr)
            return 1
        if template is not None:
            role = "template"
            with open(template, encoding="utf-8-sig", errors="surrogateescape", newline="") as stream:
                required, _ = checked_header(stream, separators[args.separator])
            if args.reject_ascii_case_collisions:
                reject_ascii_collisions(required)
            if args.ordered_from is not None and header != required:
                common = min(len(header), len(required))
                first = next((i for i in range(common) if header[i] != required[i]), common)
                print(f"Header rejected: first mismatch at position {first + 1} "
                      f"(input: {len(header)} columns; template: {len(required)} columns).",
                      file=sys.stderr)
                return 1
            available = set(header)
            missing = [str(i) for i, label in enumerate(required, 1) if label not in available]
            problems = []
            if missing:
                problems.append("missing required heading(s) at template position(s): " + ", ".join(missing))
            if args.exact_names_from is not None:
                expected = set(required)
                extra = [str(i) for i, label in enumerate(header, 1) if label not in expected]
                if extra:
                    problems.append("unexpected heading(s) at input position(s): " + ", ".join(extra))
            if problems:
                print("Header rejected: " + "; ".join(problems), file=sys.stderr)
                return 1
    except (OSError, UnicodeError, csv.Error) as error:
        # Do not print input cells, header labels, or a local path.
        prefix = "template header" if role == "template" else "header"
        reason = "invalid UTF-8" if isinstance(error, UnicodeError) else type(error).__name__
        if isinstance(error, csv.Error):
            # Never forward arbitrary parser messages, which can contain input.
            detail = str(error)
            if detail == "unexpected end of data":
                reason = "unexpected end of data; check for an unclosed quoted heading"
            elif detail.startswith("field larger than field limit"):
                reason = "CSV field limit exceeded; check heading length and quoting"
            elif "expected after" in detail:
                reason = "expected a separator or line ending after a closing quote"
            else:
                reason = "CSV parse error; check quoting and separator"
        print(f"Cannot read the {prefix} ({reason}).", file=sys.stderr)
        return 2
    except ValueError as error:
        prefix = "Template header" if role == "template" else "Header"
        print(f"{prefix} rejected: {error}", file=sys.stderr)
        return 1
    print(f"Header OK: {len(header)} nonblank, unique headings.")
    if args.required_from is not None:
        print(f"All {len(required)} required headings present (exact names, any order).")
    elif args.exact_names_from is not None:
        print("Exact template names matched; order ignored.")
    elif args.ordered_from is not None:
        print("Exact template order matched; no extra or missing headings.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
