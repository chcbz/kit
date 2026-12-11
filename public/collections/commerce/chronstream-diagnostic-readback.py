#!/usr/bin/env python3
"""Compare two OpenChronology v0.4 fixture results, not the stream data.

Input: {"fixtures": [{"file": "...", "valid": false, "errors": [
    {"line": 2, "rule": "header-after-line-1", "stage": "stream"}
]}]}. Supply both fixture results actually emitted by your receiver.
Exit 0: exact match; 1: differs from the pinned baseline; 2: invalid input.
This helper does not parse a stream or run a receiver.
"""

import argparse
from collections import Counter
import json
from pathlib import Path
import sys


EXPECTED = {
    "framing-split-event.chronstream": (
        (2, "line-not-complete-json", "framing"),
        (3, "line-not-complete-json", "framing"),
    ),
    "second-header.chronstream": ((2, "header-after-line-1", "stream"),),
}


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON object member.")
        result[key] = value
    return result


def reject_constant(_):
    raise ValueError("Non-JSON numeric constant.")


def read_results(body):
    if len(body) > 65536:
        raise ValueError("The results file exceeds 64 KiB.")
    document = json.loads(body, object_pairs_hook=unique_object, parse_constant=reject_constant)
    if not isinstance(document, dict) or not isinstance(document.get("fixtures"), list):
        raise ValueError("Provide an object with a fixtures array.")
    observed = {}
    for item in document["fixtures"]:
        if not isinstance(item, dict) or not isinstance(item.get("file"), str):
            raise ValueError("Each fixture needs its filename.")
        name = item["file"]
        if name not in EXPECTED or name in observed:
            raise ValueError("Provide each of the two known fixtures exactly once.")
        if type(item.get("valid")) is not bool or not isinstance(item.get("errors"), list):
            raise ValueError("Each fixture needs a Boolean valid and an errors array.")
        diagnostics = []
        for error in item["errors"]:
            if not isinstance(error, dict) or type(error.get("line")) is not int or error["line"] < 1:
                raise ValueError("Each diagnostic needs a positive integer physical line.")
            if any(not isinstance(error.get(key), str) or not error[key] for key in ("rule", "stage")):
                raise ValueError("Each diagnostic needs a nonempty rule and stage.")
            diagnostics.append((error["line"], error["rule"], error["stage"]))
        observed[name] = (item["valid"], diagnostics)
    if observed.keys() != EXPECTED.keys():
        raise ValueError("Provide each of the two known fixtures exactly once.")
    return observed


def compare(observed):
    results = {}
    for name, expected in EXPECTED.items():
        valid, diagnostics = observed[name]
        if valid:
            status = "ACCEPTANCE_FAILURE"
        elif Counter(diagnostics) == Counter(expected):
            status = "MATCH"
        elif Counter(row[:2] for row in diagnostics) == Counter(row[:2] for row in expected):
            status = "STAGE_DIFFERENCE"
        else:
            status = "LINE_OR_RULE_DIFFERENCE"
        results[name] = status
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("observed_json", help="receiver results adapted to the guide's format; use - for stdin")
    args = parser.parse_args()
    try:
        if args.observed_json == "-":
            body = sys.stdin.buffer.read(65537)
        else:
            with Path(args.observed_json).open("rb") as source:
                body = source.read(65537)
        results = compare(read_results(body))
    except (OSError, ValueError, RecursionError):
        print("INVALID_INPUT: Could not read the result contract in the guide.", file=sys.stderr)
        return 2
    for name, status in results.items():
        print(f"{name}: {status}")
    return 0 if all(status == "MATCH" for status in results.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
