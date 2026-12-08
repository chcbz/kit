"""Show newline and encoding failures independently on fictional CSV bytes."""

import csv
import io


def exported_bytes(newline, encoding):
    buffer = io.BytesIO()
    with io.TextIOWrapper(buffer, encoding=encoding, newline=newline) as output:
        writer = csv.writer(output, lineterminator="\r\n")
        writer.writerows([("name", "city"), ("José", "Zürich"), ("Renée", "Köln")])
        output.flush()
        return buffer.getvalue()


def readback(raw, encoding="utf-8"):
    with io.TextIOWrapper(io.BytesIO(raw), encoding=encoding, newline="") as source:
        rows = list(csv.reader(source, strict=True))
    return len(rows), sum(not row for row in rows)


def main():
    good = exported_bytes("", "utf-8")
    double_cr = exported_bytes("\r\n", "utf-8")
    legacy = exported_bytes("", "cp1252")
    assert good.endswith(b"\r\n") and b"\r\r\n" not in good
    assert double_cr == good.replace(b"\r\n", b"\r\r\n")
    assert readback(good) == (3, 0)
    assert readback(double_cr) == (6, 3)
    assert readback(legacy, "cp1252") == (3, 0)
    print("UTF-8 + CRLF: 3 rows, 0 empty")
    print("UTF-8 + CR CR LF: 6 rows, 3 empty")
    try:
        readback(legacy)
    except UnicodeDecodeError:
        print("CP1252 + CRLF: strict UTF-8 decode fails; CP1252 gives 3 rows, 0 empty")
    else:
        raise AssertionError("the legacy-encoded control must fail strict UTF-8")


if __name__ == "__main__":
    main()
