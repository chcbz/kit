# Did the same recording make it into my EPUB?

Start with the final EPUB and the standalone recording intended for that edition. Compare the **uncompressed** size in the ZIP directory, not the book size or compressed size. A mismatch tells you to investigate the export before editing SMIL timings.

In the [online checker](https://kit.chcbz.net/tools/epub-smil-audio-clip-continuity-review/), open an EPUB with Media Overlays. Expand **Compare a standalone recording**, choose the corresponding **Declared audio entry**, select the standalone file and click **Compare recording**. Pick the track yourself: an audio declaration alone does not tell you which chapter uses it.

## Try a metadata-only difference without Python

[Download the Three tones EPUB and both MP3s](https://kit.chcbz.net/collections/print/epub-primary-reading-order.html#media-overlay-clip-continuity). The tagged file adds a 32-byte ID3v2.3 title before the same audio frames. The tool correctly reports that the EPUB entry is smaller. To verify this particular pair independently, run the following in the download directory:

```sh
tail -c +33 three-tones-title.mp3 | cmp - three-tones-original.mp3
```

No output and exit code 0 mean the remaining bytes match. The 32-byte offset is specific to this fixture; do not use it to strip tags from other recordings.

## Same MP3s, different seek results?

[Download three 20-second EPUBs and a seek worksheet](https://kit.chcbz.net/collections/print/epub-primary-reading-order.html#file-clock). The files vary the presence of SMIL clip ends. Their titles and identifiers differ so you can import them side by side. To compare their two audio members byte for byte, save all three in one directory and run:

```python
from zipfile import ZipFile

for audio in ("EPUB/Audio/a.mp3", "EPUB/Audio/b.mp3"):
    tracks = []
    for label in ("both", "neither", "second"):
        with ZipFile(f"seek-{label}.epub") as book:
            tracks.append(book.read(audio))
    print(audio, "identical" if tracks[0] == tracks[1] == tracks[2] else "different")
```

Both tracks should report identical across editions. At 75% the intended position is 15 seconds into the chapter, or five seconds into recording B. Equality of the MP3s does not establish that the reader maps the seek correctly.

## Try three controlled exports offline

Extract the [1.5.0 ZIP](https://github.com/chcbz/kit/releases/tag/epub-smil-lab-v1.5.0). In the folder containing `three-tones.epub`, run this Python 3 example once. It reads only the synthetic fixture and creates three new files without overwriting existing ones. The two altered files are test inputs only; do not play or publish them.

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
