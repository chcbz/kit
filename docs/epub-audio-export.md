# Did the same recording make it into my EPUB?

Start with the final EPUB and the standalone recording intended for that edition. Compare the **uncompressed** size in the ZIP directory, not the book size or compressed size. A mismatch tells you to investigate the export before editing SMIL timings.

In the [online checker](https://kit.chcbz.net/tools/epub-smil-audio-clip-continuity-review/), open an EPUB with Media Overlays. Expand **Compare a standalone recording**, choose the corresponding **Declared audio entry**, select the standalone file and click **Compare recording**. Pick the track yourself: an audio declaration alone does not tell you which chapter uses it.

## Try three controlled exports offline

Extract the [1.4.0 ZIP](https://github.com/chcbz/kit/releases/tag/epub-smil-lab-v1.4.0). In the folder containing `three-tones.epub`, run this Python 3 example once. It reads only the synthetic fixture and creates three new files without overwriting existing ones. The two altered files are test inputs only; do not play or publish them.

```python
from zipfile import ZipFile

with ZipFile("three-tones.epub") as book:
    audio = book.read("EPUB/Audio/tones.mp3")
assert len(audio) == 32391
for name, data in [
    ("original.mp3", audio),
    ("short.mp3", audio[:-4]),
    ("changed.mp3", audio[:-1] + bytes([audio[-1] ^ 1])),
]:
    with open(name, "xb") as output:
        output.write(data)
```

Open the extracted `index.html`, load `three-tones.epub`, select `EPUB/Audio/tones.mp3` and compare each standalone file in turn.

| Standalone file | Result | Next check for a real export |
| --- | --- | --- |
| original.mp3 | Size and CRC-32 match the directory | If playback still skips, inspect the SMIL boundaries and listen in the target reader. |
| short.mp3 | The EPUB entry is 4 bytes larger | Check which version you selected. Here the standalone copy is shorter, not the EPUB entry. |
| changed.mp3 | Same size, different CRC-32 | Check metadata edits, re-encoding and export versions. Different bytes need not mean different sound. |

The checker reads directory metadata, not the embedded audio stream. For equal, nonzero sizes up to 256 MiB, it computes the standalone CRC-32. A match does not verify the embedded bytes or playback. Never convert a byte difference into missing seconds.

[Abogen issue 238](https://github.com/denizsafak/abogen/issues/238) describes the opposite size direction: the reporter found the embedded recording 33,917 bytes shorter. The examples above demonstrate how to read the comparison, not a reproduction of that incident.
