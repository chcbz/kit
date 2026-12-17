"""Replay eight fictional supplier exports. Python 3.9+, no files or network.

This is a diagnostic exercise, not an XML validator or a catalog importer.
The fictional receiver needs exactly one direct inventory SKU with a
nonblank value, never a fallback to an attribute or a different namespace.
"""
from xml.etree import ElementTree as ET

START = ('<supplier xmlns="urn:inventory" xmlns:m="urn:supplier-meta" '
         'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
         'sku="A-7" m:sku="B-2">')
NIL = "{http://www.w3.org/2001/XMLSchema-instance}nil"


def make_export(child, label="UTF-16"):
    xml = f'<?xml version="1.0" encoding="{label}"?>{START}{child}</supplier>'
    return b"\xff\xfe" + xml.encode("utf-16-le")


def readback(data):
    try:
        supplier = ET.fromstring(data)
    except ET.ParseError:
        return "parse error"
    matches = supplier.findall("{urn:inventory}sku")
    if len(matches) != 1:
        return f"{len(matches)} matching children"
    sku = matches[0]
    if sku.get(NIL) in ("true", "1"):
        return "nil with content" if sku.text or len(sku) else "nil"
    if not (sku.text or "").strip():
        return "empty"
    return f"value: {sku.text}"


def main():
    good = "<sku>C-9</sku>"
    cases = [
        ("control", good, "UTF-16", "value: C-9"),
        ("wrong declaration", good, "UTF-8", "parse error"),
        ("absent", "", "UTF-16", "0 matching children"),
        ("metadata only", "<m:sku>C-9</m:sku>", "UTF-16", "0 matching children"),
        ("empty", "<sku/>", "UTF-16", "empty"),
        ("explicit nil", '<sku xsi:nil="true"/>', "UTF-16", "nil"),
        ("space inside nil", '<sku xsi:nil="true"> </sku>', "UTF-16", "nil with content"),
        ("duplicate", good * 2, "UTF-16", "2 matching children"),
    ]
    for name, child, label, expected in cases:
        data = make_export(child, label)
        result = readback(data)
        print(f"{name:18} {data[:8].hex(' ')}  {label:6}  {result}")
        if result != expected:
            raise SystemExit(f"{name}: expected {expected!r}, got {result!r}")


if __name__ == "__main__":
    main()
