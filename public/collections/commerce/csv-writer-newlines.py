"""Run with Python 3.6+. No files, imports beyond the standard library or network."""
import csv
import io
import platform


def audit(terminator, quoting, embedded):
    original = [["A", "first second"], ["B", "first" + embedded + "second"]]
    stream = io.StringIO(newline="")
    csv.writer(stream, lineterminator=terminator, quoting=quoting).writerows(original)
    stream.seek(0)
    observed = list(csv.reader(stream, strict=True))
    return len(observed), observed == original


if __name__ == "__main__":
    print(platform.python_implementation(), platform.python_version())
    print("record_end quoting embedded records exact")
    for end, label in [("\n", "LF"), ("\r\n", "CRLF")]:
        for mode, name in [(csv.QUOTE_MINIMAL, "minimal"), (csv.QUOTE_ALL, "all")]:
            for sep, kind in [("\r", "CR"), ("\n", "LF"), ("\r\n", "CRLF")]:
                count, exact = audit(end, mode, sep)
                print(label, name, kind, count, exact)
