# Two Python import errors: find the value behind the exception

An error can name a container rather than the value that failed. These examples each change one detail, then check whether the error disappears. Run from the repository root with Python 3.11 and the packages below in a disposable environment.

```shell
python -m pip install jsonschema==4.25.1 openpyxl==3.1.5
```

## jsonschema: the error path stops at the parent

The validator points to the object containing the extra key. If that object has a fixed set of explicit properties, compare its keys to the declarations **in that same subschema**. Avoid parsing the English error message.

```python
from jsonschema import Draft202012Validator

profile = {"properties": {"mode": {}}, "additionalProperties": False}
schema = {"properties": {"profile": profile}, "additionalProperties": False}
validator = Draft202012Validator(schema)
doc = {"profile": {"mode": "fast", "debug/trace": False}}
error, = validator.iter_errors(doc)
assert error.validator == "additionalProperties"
assert list(error.absolute_path) == ["profile"]
assert "patternProperties" not in error.schema
extra = error.instance.keys() - error.schema["properties"].keys()

def token(key):
    return str(key).replace("~", "~0").replace("/", "~1")

for key in sorted(extra):
    print("/" + "/".join(map(token, [*error.absolute_path, key])))
del doc["profile"]["debug/trace"]
assert validator.is_valid(doc)
```

Expected: `/profile/debug~1trace`. The slash in the property name is not a path separator. The value `False` still counts as present. This shortcut does not handle pattern matches or evaluated keys across branches.

[Try the root and nested checks in the browser](https://kit.chcbz.net/tools/json-schema-no-additional-property-review/#worked-example). If names repeat, [check the original text before parsing](https://kit.chcbz.net/tools/json-i-json-duplicate-member-review/#unicode-names); the dictionary may already have lost a value.

## openpyxl: which shared string was out of range?

The [two fictional workbooks](../public/tools/xlsx-shared-string-index-bounds/) use the same two strings in three cells. Read only the indicated parts in these known fixtures. Do not assume arbitrary workbooks use these part names.

```python
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from openpyxl import load_workbook

folder = Path("public/tools/xlsx-shared-string-index-bounds")
for case in ("valid", "broken"):
    path = folder / f"fictional-{case}.xlsx"
    with ZipFile(path) as archive:
        table = ET.fromstring(archive.read("xl/sharedStrings.xml"))
        sheet = ET.fromstring(archive.read("xl/worksheets/sheet1.xml"))
    size = len(table.findall("{*}si"))
    for cell in sheet.findall(".//{*}c[@t='s']"):
        index = int(cell.findtext("{*}v"))
        if not 0 <= index < size:
            print(case, cell.get("r"), index, size)
    try:
        book = load_workbook(path)
    except IndexError:
        assert case == "broken"
    else:
        assert case == "valid" and book.active["A3"].value == "East"
        book.close()
```

Expected: `broken A3 2 2`. Index 2 would require a third string. Count the actual entries, not the number of references. Recover the intended value from the source rather than substituting an arbitrary valid index.

[Compare the two worksheets in Kit](https://kit.chcbz.net/tools/xlsx-shared-string-index-bounds/#worked-example) or [subscribe to Python Field Notes](https://kit.chcbz.net/invitations/python-field-notes.rss).
