"""Render and verify ten synthetic PNGs. Requires Python 3.9+ and FFmpeg."""
import os
from pathlib import Path
import struct
import subprocess
import tempfile
import zlib

FFMPEG = os.environ.get("FFMPEG", "ffmpeg")
FILTER = "format=rgb24,tile=layout=4x3:nb_frames=10:margin=16:padding=8"
DIGITS = ("111101101101111", "010110010010111", "111001111100111",
          "111001111001111", "101101111001001", "111100111001111",
          "111100111101111", "111001010010010", "111101111101111",
          "111101111001111")


def thumbnail(number):
    """Each row contains exactly 320 RGB pixels. No fonts or image libraries."""
    label = f"{number:02d}"
    rows = []
    for y in range(180):
        color = bytes((18 + number * 3, 43 + y // 4, 85 + number * 10))
        row = bytearray(color * 320)
        if 30 <= y < 150:
            for i, digit in enumerate(label):
                for col in range(3):
                    if DIGITS[int(digit)][(y - 30) // 24 * 3 + col] == "1":
                        x = 76 + 96 * i + 24 * col
                        row[x * 3:(x + 24) * 3] = b"\xff" * 72
        rows.append(bytes(row))
    return rows


def chunk(kind, data):
    return (struct.pack(">I", len(data)) + kind + data
            + struct.pack(">I", zlib.crc32(kind + data)))


def png(rows):
    header = struct.pack(">IIBBBBB", 320, 180, 8, 2, 0, 0, 0)
    raw = b"".join(b"\0" + row for row in rows)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def verify(pixels, frames):
    expected = bytearray(1336 * 588 * 3)
    for i, rows in enumerate(frames):
        x, y = 16 + i % 4 * 328, 16 + i // 4 * 188
        for dy, row in enumerate(rows):
            start = ((y + dy) * 1336 + x) * 3
            expected[start:start + len(row)] = row
    if pixels != expected:
        raise ValueError("Unexpected RGB pixels: check the grid, order, gaps and blank cells.")


def main():
    frames = [thumbnail(i) for i in range(1, 11)]
    with tempfile.TemporaryDirectory() as tmp:
        for i, rows in enumerate(frames, 1):
            (Path(tmp) / f"take-{i:02d}.png").write_bytes(png(rows))
        proof = Path(tmp) / "proof.png"
        subprocess.run([FFMPEG, "-v", "error", "-n", "-start_number", "1",
                        "-i", str(Path(tmp) / "take-%02d.png"), "-vf", FILTER,
                        "-frames:v", "1", str(proof)], check=True)
        image = proof.read_bytes()
        if struct.unpack(">II", image[16:24]) != (1336, 588):
            raise ValueError("Unexpected PNG dimensions.")
        pixels = subprocess.check_output([FFMPEG, "-v", "error", "-i", str(proof),
                                          "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
        verify(pixels, frames)
        with open("proof.png", "xb") as output:
            output.write(image)
    print("Verified proof.png: 1336 x 588, frame 10 at (344, 392), two empty slots.")


if __name__ == "__main__":
    main()
