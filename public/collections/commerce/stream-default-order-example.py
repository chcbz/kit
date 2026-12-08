"""A tiny stream contract for testing check order, not an OpenChronology validator."""

import json


def diagnose(raw_lines, known_calendars):
    """Return (physical line, stage, rule) tuples for synthetic input."""
    calendar_default = None
    for number, line in enumerate(raw_lines, 1):
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            yield number, "framing", "invalid-json"
            if number == 1:
                return
            continue
        if number == 1:
            if (
                not isinstance(record, dict)
                or record.get("type") != "header"
                or not isinstance(record.get("default_calendar"), str)
                or not record["default_calendar"]
            ):
                yield number, "schema", "invalid-header"
                return
            calendar_default = record["default_calendar"]
            continue
        if not isinstance(record, dict) or record.get("type") != "event":
            yield number, "schema", "expected-event"
            continue
        if "calendar" in record:
            calendar = record["calendar"]
            if not isinstance(calendar, str) or not calendar:
                yield number, "schema", "invalid-calendar"
                continue
        else:
            calendar = calendar_default
        if calendar not in known_calendars:
            yield number, "reference", "unknown-calendar"


def main():
    known = {"demo"}
    header = '{"type":"header","default_calendar":"demo"}'
    cases = {
        "omitted-inherits": ([header, '{"type":"event"}'], []),
        "null-does-not-inherit": (
            [header, '{"type":"event","calendar":null}'],
            [(2, "schema", "invalid-calendar")],
        ),
        "unknown-id-is-a-reference-error": (
            [header, '{"type":"event","calendar":"other"}'],
            [(2, "reference", "unknown-calendar")],
        ),
        "unknown-default-is-checked-after-inheritance": (
            ['{"type":"header","default_calendar":"other"}', '{"type":"event"}'],
            [(2, "reference", "unknown-calendar")],
        ),
        "invalid-header-stops": (
            ['{"type":"header","default_calendar":null}', '{"type":"event","calendar":"other"}'],
            [(1, "schema", "invalid-header")],
        ),
    }
    failed = False
    for name, (lines, expected) in cases.items():
        actual = list(diagnose(lines, known))
        passed = actual == expected
        failed |= not passed
        print(f"{name}: {'PASS' if passed else 'FAIL'} {actual}")
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
