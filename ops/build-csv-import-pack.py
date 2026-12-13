"""Build the small UTF-8 import exercise; no spreadsheet or dependencies required."""
import csv
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROWS = [["row_key", "notes"], ["a", 'café; east | "gate",\ncall\tahead'], ["b", "single"]]
GUIDE = "https://kit.chcbz.net/collections/commerce/spreadsheet-export-readback.html#csv-parser-fixtures"
README = """CSV import exercise v1 — fictional data (MIT)

Start with cases/semicolon-crlf-plain.csv. The semicolon inside the quoted
note is data. Expect a header and two data rows, not four records.
Compare each case with expected_rows in manifest.json, in order. Decode
UTF-8, removing only the optional leading BOM. Keep the embedded LF and tab.
The names describe the separators BETWEEN records. Delimiter detection is
not assumed; pass the delimiter explicitly if your reader needs it.

Then compare cases/pipe-lf-bom.csv to controls/pipe-lf-bom-lost-break.csv.
Both parse cleanly. Only the control replaces the embedded LF with a space.
Compare row a, not just the row count. This is not a malformed CSV test.
The entries in manifest.json include SHA-256 hashes of the original bytes.
Do not open and save these files in a spreadsheet before testing.

Guide: """ + GUIDE + "\n"


def encode(rows, sep, eol, bom):
    text = io.StringIO(newline="")
    csv.writer(text, delimiter=sep, lineterminator=eol).writerows(rows)
    raw = text.getvalue().encode("utf-8-sig" if bom else "utf-8")
    decoded = io.StringIO(raw.decode("utf-8-sig"), newline="")
    if list(csv.reader(decoded, delimiter=sep, strict=True)) != rows:
        raise ValueError("CSV round-trip changed the reference data")
    return raw


def build():
    files = {}
    cases = []
    for name, sep in [("comma", ","), ("semicolon", ";"), ("tab", "\t"), ("pipe", "|")]:
        for ending, eol in [("lf", "\n"), ("crlf", "\r\n")]:
            for bom in [False, True]:
                path = f"cases/{name}-{ending}-{'bom' if bom else 'plain'}.csv"
                files[path] = encode(ROWS, sep, eol, bom)
                cases.append(dict(path=path, delimiter=sep, record_ending=eol, bom=bom))
    bad = "controls/pipe-lf-bom-lost-break.csv"
    original = "cases/pipe-lf-bom.csv"
    files[bad] = files[original].replace(b"\ncall", b" call")
    control = dict(path=bad, compare_with=original, row_key="a", column="notes",
                   observed=ROWS[1][1].replace("\n", " "), issue="line_breaks_removed")
    for item in cases + [control]:
        item["sha256"] = hashlib.sha256(files[item["path"]]).hexdigest()
    manifest = dict(version=1, encoding="UTF-8", expected_rows=ROWS, cases=cases, control=control)
    files["manifest.json"] = (json.dumps(manifest, indent=2, ensure_ascii=False) + "\n").encode()
    files["README.txt"] = README.encode()
    files["LICENSE.txt"] = (ROOT / "LICENSE").read_bytes()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        for name, data in files.items():
            info = zipfile.ZipInfo(name, (2026, 12, 13, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)
    return buf.getvalue()


if __name__ == "__main__":
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public/collections/commerce/csv-import-fixtures-v1.zip"
    data = build()
    if not output.exists() or output.read_bytes() != data:
        temp = output.with_suffix(".zip.tmp")
        temp.write_bytes(data)
        temp.replace(output)
    print(hashlib.sha256(data).hexdigest(), output.name)
