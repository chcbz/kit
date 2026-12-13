"""Run a fictional CSV preflight and positional SQLite insert in memory."""
import csv
import sqlite3
import subprocess
import sys
from pathlib import Path


def main():
    base = Path(__file__).resolve().parent
    source = base / "sqlite-import-reversed-header.csv"
    target = base / "sqlite-import-target-order.csv"
    for flag, status in [("--required-from", 0), ("--ordered-from", 1)]:
        result = subprocess.run(
            [sys.executable, str(base / "csv-exact-header-guard.py"), str(source), flag, str(target)],
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        print(flag, "exit", result.returncode, result.stdout.strip())
        if result.returncode != status:
            raise SystemExit("Unexpected guard result. Use the original fictional fixtures.")

    def rows(path):
        with path.open(encoding="utf-8-sig", newline="") as f:
            return list(csv.reader(f))

    if rows(target) != [["sku", "retail_price"]] or rows(source) != [
            ["retail_price", "sku"], ["12.50", "MUG-A"]]:
        raise SystemExit("This demo only uses the original fictional fixtures.")
    header, values = rows(source)
    names = rows(target)[0]
    mapped = dict(zip(header, values))
    db = sqlite3.connect(":memory:")
    try:
        db.execute("CREATE TABLE items(sku TEXT, retail_price TEXT)")
        db.execute("INSERT INTO items VALUES (?, ?)", values)
        db.execute("INSERT INTO items VALUES (?, ?)", [mapped[n] for n in names])
        actual = db.execute("SELECT sku, retail_price FROM items ORDER BY rowid").fetchall()
        if actual != [("12.50", "MUG-A"), ("MUG-A", "12.50")]:
            raise SystemExit("Unexpected SQLite result.")
        for label, (sku, price) in zip(["By position", "By name"], actual):
            print(f"{label}: sku={sku}, retail_price={price}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
