"""Run with Python 3.10+ and litecli 1.17.1 on PATH, or pass a litecli command."""
import csv
import io
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile


def main(command):
    original = [("a", "0042"), ("b", "42"), ("c", "3.0e+5"), ("d", "300000")]
    expected = {
        "keep_text": ([("text",)] * 4, original),
        "use_numeric": ([("integer",)] * 4, [
            ("a", "42"), ("b", "42"), ("c", "300000"), ("d", "300000"),
        ]),
    }
    with tempfile.TemporaryDirectory(prefix="kit-litecli-affinity-") as tmp:
        root = Path(tmp)
        path = root / "fictional.db"
        config = root / "liteclirc"
        config.write_text("[main]\nless_chatty = True\n", encoding="utf-8")
        db = sqlite3.connect(path)
        try:
            db.execute("CREATE TABLE keep_text(row_key TEXT PRIMARY KEY, code TEXT)")
            db.execute("CREATE TABLE use_numeric(row_key TEXT PRIMARY KEY, code NUMERIC)")
            db.executemany("INSERT INTO keep_text VALUES (?,?)", original)
            db.executemany("INSERT INTO use_numeric VALUES (?,?)", original)
            db.commit()
            print("SQLite", db.execute("SELECT sqlite_version()").fetchone()[0])
            for table, (types, expected_csv) in expected.items():
                # The table name is selected from the fixed pair above, never supplied by a caller.
                actual_types = db.execute(f"SELECT typeof(code) FROM {table} ORDER BY row_key").fetchall()
                if actual_types != types:
                    raise ValueError(f"Unexpected receiver storage types for {table}: {actual_types}")
                result = subprocess.run(
                    [*command, "--liteclirc", str(config), "--no-warn", "--csv",
                     str(path), "-e", f"SELECT row_key,code FROM {table} ORDER BY row_key;"],
                    capture_output=True, text=True, check=True, timeout=20,
                )
                parsed = list(csv.reader(io.StringIO(result.stdout)))
                if parsed != [["row_key", "code"], *map(list, expected_csv)]:
                    raise ValueError(f"Unexpected CSV re-export for {table}: {parsed}")
                print(f"\n{table} ({actual_types[0][0]})")
                print(result.stdout.rstrip("\r\n"))
        finally:
            db.close()


if __name__ == "__main__":
    main(sys.argv[1:] or ["litecli"])
