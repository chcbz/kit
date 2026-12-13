"""Reproduce a CSV header swallowing two rows. Python 3, no files or packages."""
import codecs
import csv
import io

PLAIN = b'"a,",b\n1,2\n3,4\n'
EXPECTED = [["a,", "b"], ["1", "2"], ["3", "4"]]


def read(data, encoding, strict):
    with io.TextIOWrapper(io.BytesIO(data), encoding=encoding, newline="") as stream:
        return list(csv.reader(stream, strict=strict))


def main():
    for label, data in (("plain", PLAIN), ("BOM", codecs.BOM_UTF8 + PLAIN)):
        for encoding in ("utf-8", "utf-8-sig"):
            for strict in (False, True):
                print(label, encoding, "strict=" + str(strict), end=": ")
                try:
                    rows = read(data, encoding, strict)
                except csv.Error as error:
                    print("csv.Error:", error)
                    continue
                print("match" if rows == EXPECTED else "MISMATCH",
                      "records including header:", len(rows), repr(rows))


if __name__ == "__main__":
    main()
