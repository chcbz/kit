"""Generate the original three-tone fixture. Run with uv run --script ops/generate-smil-tones.py."""
# /// script
# requires-python = ">=3.10"
# dependencies = ["lameenc==1.8.1"]
# ///
from pathlib import Path
from math import pi, sin
from struct import pack
import lameenc

rate = 44100
samples = bytearray(rate * 4 * 2)
for at, hz in [(0.35, 440), (1.1, 660), (2.1, 880)]:
    start = round(rate * at)
    length = rate // 4
    for i in range(length):
        ramp = min(i, length - i, 441) / 441
        samples[2*(start+i):2*(start+i+1)] = pack('<h', round(4600 * ramp * sin(2*pi*hz*i/rate)))
enc = lameenc.Encoder()
enc.set_in_sample_rate(rate)
enc.set_channels(1)
enc.set_bit_rate(64)
enc.set_quality(2)
Path(__file__).with_name('smil-tones.mp3').write_bytes(enc.encode(bytes(samples)) + enc.flush())
