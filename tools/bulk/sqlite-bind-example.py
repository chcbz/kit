"""Python 3.11+; no files, packages or network needed."""
import sqlite3

db = sqlite3.connect(":memory:")
try:
    key = sqlite3.SQLITE_LIMIT_VARIABLE_NUMBER
    db.setlimit(key, 10)  # This disposable connection only.
    limit = db.getlimit(key)
    if limit != 10:
        raise RuntimeError("This SQLite build does not support the demo limit.")
    db.execute("CREATE TABLE demo(a, b, c)")
    rows = [(i, i, i) for i in range(7)]

    def insert(batch):
        values = ", ".join(["(?,?,?)"] * len(batch))
        sql = "INSERT INTO demo SELECT * FROM (VALUES " + values + ") WHERE ?"
        db.execute(sql, [v for row in batch for v in row] + [1])

    try:
        insert(rows[:4])  # 4 * 3 + 1 = 13
    except sqlite3.OperationalError as error:
        if "too many SQL variables" not in str(error):
            raise
        print("4 rows:", error)
    else:
        raise AssertionError("Expected a variable limit error")
    step = (limit - 1) // 3
    for start in range(0, len(rows), step):
        batch = rows[start:start + step]
        insert(batch)
        print("Rows:", len(batch), "slots:", 3 * len(batch) + 1)
    assert db.execute("SELECT * FROM demo ORDER BY a").fetchall() == rows
    db.execute("DELETE FROM demo")
    db.executemany("INSERT INTO demo VALUES (?,?,?)", rows)
    assert db.execute("SELECT * FROM demo ORDER BY a").fetchall() == rows
    print("executemany: 7 executions, 3 slots each")
finally:
    db.close()
