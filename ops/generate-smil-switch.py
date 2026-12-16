"""Generate the original 30-second outgoing recording. Run with uv run --script ops/generate-smil-switch.py."""
# /// script
# requires-python = ">=3.10"
# dependencies = ["lameenc==1.8.1"]
# ///
from pathlib import Path
from math import pi, sin
from struct import pack
import lameenc

rate = 44100
samples = bytearray(rate * 30 * 2)
for at, seconds, hz in [(0.25, 4.5, 330), (6.0, 0.30, 1320)]:
    start = round(rate * at)
    length = round(rate * seconds)
    for i in range(length):
        ramp = min(i, length - i, 441) / 441
        samples[2*(start+i):2*(start+i+1)] = pack('<h', round(4600 * ramp * sin(2*pi*hz*i/rate)))
enc = lameenc.Encoder()
enc.set_in_sample_rate(rate)
enc.set_channels(1)
enc.set_bit_rate(64)
enc.set_quality(2)
Path(__file__).with_name('smil-switch.mp3').write_bytes(enc.encode(bytes(samples)) + enc.flush())
