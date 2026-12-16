# Catch duplicate keys in JSON examples before readers copy them

A rendered API example can be valid JSON yet give readers a different value from the one they expect. In `{"id":1,"i\u0064":2}`, the escape spells **d**. Both names decode to **id**. In Node.js, parsing and reprinting this object produces `{"id":2}`. Checking that rewritten copy is too late.

For a single example, paste the original text into the [duplicate key locator](https://kit.chcbz.net/tools/json-i-json-duplicate-member-review/#check-json-ci). To check a local HTML page after building documentation, use the following recipe. It reads the rendered code text, not the Markdown source, and does not run scripts from the page.

## Two blocks, one collision

Use Python 3.11, Node.js 22, [check-html-json.py](check-html-json.py) and the reviewed [JSON Members 1.1.0 release](https://github.com/chcbz/kit/releases/tag/json-members-v1.1.0). Verify the JS file against the SHA-256 in the release notes before running it. In an empty working directory with the two scripts, use a POSIX shell:

```sh
cat > example.html <<'HTML'
<pre><code class="language-json">{"id":1}</code></pre>
<pre><code class="language-json"><span>{&quot;id&quot;:1,</span>"i\u0064":2}</code></pre>
HTML
python3 check-html-json.py example.html check-json-members.cjs
```

Expect `Block 2: duplicate_member 1:9` and exit **1**. The position is the opening quote of the second key on line 1 of that block, not a column in the HTML. Highlighting spans and HTML entities do not count toward the column. Positions use one-based UTF-16 units. Replace only `"i\u0064"` with `"kind"` and rerun. Exit **0** means no exact duplicate in the selected blocks. Reusing a name across examples is fine.

Exit **2** means the check could not finish, including when no matching blocks were found. A later invalid document suppresses the earlier findings. Always check the exit code, not just stdout.

## When this recipe applies

- Use a trusted, well-formed local UTF-8 HTML build up to 2,000,000 bytes. The adapter selects 1–100 `code.language-json` elements inside `pre`. It permits highlighting spans and assumes newlines are real text. It does not read inline examples, expand includes or emulate CSS, JavaScript or a Copy button.
- Check the number of selected blocks against your expected count. Other class names, line-number markup or injected text require a different extractor. Each selected block must be one complete JSON document (50,000 UTF-16 units, depth 70). This is not a schema check.
- If your generator parses examples before rendering, also [check the source files before formatting](json-pre-commit.md). Once an earlier step has dropped a key, no scan of the HTML can recover it.
