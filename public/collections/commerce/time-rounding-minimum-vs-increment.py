#!/usr/bin/env python3
"""Distinguish a per-entry minimum from rounding an entry or an invoice line."""
entries = (5, 11)
step = 10


def round_up(minutes, increment):
    return ((minutes + increment - 1) // increment) * increment


def main():
    control = (
        ("minimum per entry", sum(max(step, minutes) for minutes in entries)),
        ("round up each entry", sum(round_up(minutes, step) for minutes in entries)),
        ("round up after grouping", round_up(sum(entries), step)),
    )
    if tuple(total for _, total in control) != (21, 30, 20):
        raise SystemExit("Unexpected control results")
    for name, total in control:
        print(f"{name}: {total} minutes")


if __name__ == "__main__":
    main()
