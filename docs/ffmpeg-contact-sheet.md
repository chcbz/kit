# FFmpeg tile: make a contact sheet from ten numbered PNGs

The editor picks “third row, second image.” Which file is that? On this grid it is **take-10.png**, not take-12.png. Two slots are empty. The answer depends on the order of the files, not just the size of the sheet.

![A 4 by 3 contact sheet numbered 01 to 10, with two black slots at the end](ffmpeg-contact-sheet.png)

## Reproduce it without your own footage

Run this from the repository root with Python 3.9+ and FFmpeg on your PATH. The [standalone script](ffmpeg-contact-sheet.py) also works by itself. It uses no network, fonts, or third-party Python packages.

~~~sh
python3 docs/ffmpeg-contact-sheet.py
~~~

The script creates ten labeled frames in a temporary directory, renders a sheet, then decodes the PNG and checks every RGB pixel against the expected layout. It writes **proof.png** to the current directory and refuses to replace an existing file. Tested with FFmpeg 7.0.2.

## Use your own frames

In a folder containing 320 × 180 PNGs named take-01.png through take-10.png, run:

~~~sh
ffmpeg -n -start_number 1 -i "take-%02d.png" -vf "format=rgb24,tile=layout=4x3:nb_frames=10:margin=16:padding=8" -frames:v 1 proof.png
~~~

The [tile filter](https://ffmpeg.org/ffmpeg-filters.html#tile) consumes consecutive frames. It does not pick representative moments in a video. The RGB conversion drops transparency. If a number is missing, check the sequence before interpreting black cells as unused slots.

- Width: 4 × 320 + 3 × 8 + 2 × 16 = **1,336 px**.
- Height: 3 × 180 + 2 × 8 + 2 × 16 = **588 px**.
- Frame 10 starts one column and two rows from the first tile. Its zero-based corner is **(16 + 328, 16 + 2 × 188) = (344, 392)**.

[Change the column count in the contact sheet calculator](https://kit.chcbz.net/tools/contact-sheet-layout/#example). Try five columns: the same ten files fill two rows, the canvas becomes 1,664 × 400, and frame 10 starts at (1,328, 204). For a shoot with nonnumeric names, keep the ordered filenames alongside the proof and [map client selections back to files](https://kit.chcbz.net/tools/proof-contact-sheet-index/).
