"""Build a reproducible offline WebVTT lab using only the standard library."""
from pathlib import Path
import zipfile
import sys

root = Path(__file__).resolve().parents[1]
tracks = root / "public/caption-preflight"
contents = {
    "START-HERE.txt": root / "docs/webvtt-lab.txt",
    "index.html": tracks / "webvtt-native-text-smoke-test.txt",
    "repeated.vtt": tracks / "joined-webvtt-repeated-cue-ids.vtt",
    "distinct.vtt": tracks / "joined-webvtt-renumbered-cue-ids.vtt",
    "italics-markup.vtt": tracks / "italics-markup.vtt",
    "italics-literal.vtt": tracks / "italics-literal.vtt",
    "LICENSE": root / "LICENSE",
}
if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 ops/build-webvtt-lab.py OUTPUT.zip")
    with zipfile.ZipFile(sys.argv[1], "x") as archive:
        for name, source in contents.items():
            info = zipfile.ZipInfo("webvtt-lab/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, source.read_bytes())
