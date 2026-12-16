"""Check JSON code blocks from a local documentation build. See html-json-examples.md."""
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import sys


class Examples(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.pre = False
        self.parts = None
        self.blocks = []

    def handle_starttag(self, tag, attrs):
        if self.parts is not None:
            if tag != "span":
                raise ValueError
        elif tag == "pre":
            self.pre = True
        elif self.pre and tag == "code":
            classes = (dict(attrs).get("class") or "").split()
            if "language-json" in classes:
                self.parts = []

    def handle_data(self, text):
        if self.parts is not None:
            self.parts.append(text)

    def handle_endtag(self, tag):
        if tag == "code" and self.parts is not None:
            self.blocks.append("".join(self.parts))
            self.parts = None
        elif tag == "pre":
            if self.parts is not None:
                raise ValueError
            self.pre = False


def check(html, checker):
    with html.open("rb") as source:
        data = source.read(2_000_001)
    if len(data) > 2_000_000:
        raise ValueError
    parser = Examples()
    parser.feed(data.decode("utf-8"))
    parser.close()
    if parser.parts is not None or not 1 <= len(parser.blocks) <= 100:
        raise ValueError
    reports = []
    for number, text in enumerate(parser.blocks, 1):
        # Do not parse and serialize the JSON: that can collapse duplicate keys.
        result = subprocess.run(
            ["node", str(checker.resolve(strict=True)), "--lines"],
            input=text.encode("utf-8"), capture_output=True, timeout=10,
        )
        if result.returncode not in (0, 1) or result.stderr:
            print(f"Block {number}: invalid input or checker failure.", file=sys.stderr)
            return 2
        for line in result.stdout.decode("ascii").splitlines():
            reports.append(f"Block {number}: {line}")
    for report in reports:
        print(report)
    print(f"Checked {len(parser.blocks)} JSON block(s).", file=sys.stderr)
    return 1 if reports else 0


if __name__ == "__main__":
    try:
        if len(sys.argv) != 3:
            raise ValueError
        sys.exit(check(Path(sys.argv[1]), Path(sys.argv[2])))
    except (ValueError, OSError, subprocess.TimeoutExpired):
        print("Usage: python3 check-html-json.py page.html check-json-members.cjs; "
              "check paths, encoding and supported markup.", file=sys.stderr)
        sys.exit(2)
