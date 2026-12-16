"""After bash ops/build-site.sh, package the existing checker for file:// use."""
from pathlib import Path
import re
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
page = root / "public/tools/epub-smil-audio-clip-continuity-review"
assets = root / "public/portal-assets"


def files():
    source = (page / "index.html").read_text(encoding="utf-8")
    pack, = re.findall(r'/portal-assets/(kit-free-epub-package-[a-f0-9]+\.js)', source)
    reader, = re.findall(r'src="(smil-continuity-readback-v[0-9]+\.js)"', source)
    body = source[source.index("<header>"):source.index("<p>Public references:")]
    body = re.sub(r'<p class="muted"><a id="tool-example-link".*?</p>', '', body)
    body = re.sub(r'<p>Checking the package rather than a recording\?.*?</p>', '', body)
    body = body.replace(' target="_blank"', '')
    if re.search(r'(?:href|src)="(?:/|https?:)', body) or 'analytics' in body:
        raise ValueError("Unexpected online dependency")
    html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>EPUB SMIL Lab · Kit offline</title>
<link rel="stylesheet" href="tool.css">
<script defer src="{pack}"></script><script defer src="tool-runner.js"></script>
</head><body><main data-kit-id="{page.name}" data-export-format="txt">
<p>Offline edition · <a href="START-HERE.txt">Instructions</a></p>
{body}</main></body></html>"""
    yield "index.html", html.encode()
    yield "START-HERE.txt", (root / "docs/smil-lab.txt").read_bytes()
    yield "LICENSE", (root / "LICENSE").read_bytes()
    for name in (pack, "tool.css", "tool-runner.js"):
        yield name, (assets / name).read_bytes()
    for name in (reader, "epub-zip-opf-v1.js", "fictional-overlay-selection.epub", "three-tones.epub",
                 "fictional-clip-timing.smil", "fictional-clip-contiguous.smil",
                 "fictional-clip-missing-end.smil"):
        yield name, (page / name).read_bytes()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 ops/build-smil-lab.py OUTPUT.zip")
    payload = list(files())
    with zipfile.ZipFile(sys.argv[1], "x") as archive:
        for name, content in payload:
            info = zipfile.ZipInfo("epub-smil-lab/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, content)
