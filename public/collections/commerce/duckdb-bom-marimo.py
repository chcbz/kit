import marimo

__generated_with = "0.26.1"
app = marimo.App()


@app.cell
def _():
    import marimo as mo
    import duckdb
    from codecs import BOM_UTF8
    from pathlib import Path
    from tempfile import TemporaryDirectory
    return BOM_UTF8, Path, TemporaryDirectory, duckdb, mo


@app.cell
def _(mo):
    bom = mo.ui.switch(label="Prepend a UTF-8 BOM")
    bom
    return (bom,)


@app.cell
def _(BOM_UTF8, Path, TemporaryDirectory, bom, duckdb, mo):
    _data = b'"a,",b\n1,2\n3,4\n'
    _expected = [(1, 2), (3, 4)]
    _base = "SELECT * FROM read_csv(?, delim=',', header=false, skip=1, ignore_errors=true"
    results = []
    with TemporaryDirectory() as _folder, duckdb.connect(":memory:") as _db:
        _path = Path(_folder) / "sample.csv"
        _path.write_bytes((BOM_UTF8 if bom.value else b"") + _data)
        for _name, _opts in [
            ("inferred", ""),
            ("quote", """, quote='"'"""),
            ("escape", """, escape='"'"""),
            ("both", """, quote='"', escape='"'"""),
        ]:
            _rows = _db.execute(_base + _opts + ")", [str(_path)]).fetchall()
            results.append({"option": _name, "rows": len(_rows), "match": _rows == _expected})
    mo.ui.table(results, selection=None)
    return (results,)


if __name__ == "__main__":
    app.run()
