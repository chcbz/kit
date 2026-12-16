# Catch duplicate JSON keys in the staged version, before formatting

A formatter can silently keep just the last value. Put this read-only check **before** any hook that rewrites JSON. It reports where to look, not which value to keep. If you already use [check-json](https://github.com/pre-commit/pre-commit-hooks/blob/main/pre_commit_hooks/check_json.py), it already rejects duplicates. Use this recipe when you need source coordinates, optional Unicode normalization warnings, or diagnostics without key names.

## Set up once

Tested on Linux with Node.js 22, POSIX sh and [pre-commit](https://pre-commit.com/) 4.5.1. In your own project, save [check-json-members.cjs from release 1.0.0](https://github.com/chcbz/kit/releases/tag/json-members-v1.0.0) in the project root. Verify the file before running it:

```sh
printf '%s\n' 'c064d03ca9de2cad84b5b288f5b0dc09f4784c80f90fdfe885e964f1707dd071  check-json-members.cjs' | sha256sum -c -
```

Track the reviewed file alongside the config. The hook does not download code. Use this as a new `.pre-commit-config.yaml` or merge the local entry into the existing `repos` list:

```yaml
repos:
  - repo: local
    hooks:
      - id: json-members
        name: Check JSON member names before formatting
        language: unsupported
        types: [file]
        files: '\.json$'
        entry: |
          sh -c '
            result=0
            for file do
              if report=$(node check-json-members.cjs --lines < "$file" 2>&1); then
                continue
              fi
              printf "%s\n%s\n" "$file" "$report"
              result=1
            done
            exit "$result"
          ' json-members
```

The trailing `json-members` fills shell argument zero so the loop does not skip the first filename. A failure prints the **filename** and diagnostic, not JSON paths, key names or values. Keep logs private if filenames are sensitive. Each file starts one Node process; narrow `files` for large repositories. Only use on trusted checkouts. The hook uses the Node and shell on your PATH.

## Prove it checks the staged copy

In a disposable repository, stage the config and reviewed script, then try this with a new file:

```sh
git add .pre-commit-config.yaml check-json-members.cjs
printf '%s\n' '{' '  "id": 1,' '  "\u0069d": 2' '}' > 'example data.json'
git add 'example data.json'
printf '%s\n' '{"id": 1}' > 'example data.json'
pre-commit run json-members
```

Expect a failure with `duplicate_member 3:3` even though the editor now shows a clean file. The staged spelling decodes to the same name. Inspect it with `git show ':example data.json'`. The coordinates are one-based UTF-16 positions at the opening quote, not byte offsets. [Select both spellings in the local browser checker](https://kit.chcbz.net/tools/json-i-json-duplicate-member-review/#example).

Review the corrected copy, stage it, then run the same check again. It should pass. Run `pre-commit install` in your project only if you want automatic checks on commit. For a clean CI checkout use `pre-commit run json-members --all-files` to scan tracked JSON beyond the staged changes.

## Scope

One UTF-8 JSON document per file, at most 50,000 UTF-16 units and depth 70. Invalid input also fails the hook. No JSONC or JSON Lines. Add `--nfc` after `--lines` only if your downstream system normalizes names and you want normalization collisions to block commits. Distinct names like `"é"` and `"e\u0301"` are not duplicates under exact comparison.
