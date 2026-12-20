"""Run with PyAV 18.1.1 in the directory containing the four synthetic clips."""
from fractions import Fraction
from pathlib import Path
import hashlib
import struct
import av

hashes = set()
for label, sar, dar in [('16-15', (16, 15), (4, 3)), ('64-45', (64, 45), (16, 9)),
                        ('1-1', (1, 1), (5, 4)), ('unspecified', None, None)]:
    path = Path(f'sd-{label}.mp4')
    raw = path.read_bytes()
    # This is a fixture assertion for known files, not an MP4 parser.
    assert raw.count(b'pasp') == int(sar is not None)
    if sar:
        assert struct.unpack_from('>II', raw, raw.index(b'pasp')+4) == sar
    with av.open(str(path)) as media:
        assert len(media.streams) == 1
        stream = media.streams.video[0]
        assert stream.sample_aspect_ratio == (Fraction(*sar) if sar else None)
        assert stream.display_aspect_ratio == (Fraction(*dar) if dar else None)
        assert stream.average_rate == 25
        digest = hashlib.sha256()
        count = 0
        for frame in media.decode(stream):
            assert (frame.width, frame.height, frame.format.name) == (720, 576, 'yuv420p')
            assert frame.pts * frame.time_base == Fraction(count, 25)
            # Exclude alignment padding in each plane.
            for plane in frame.planes:
                data = bytes(plane)
                for i in range(plane.height):
                    start = plane.line_size * i
                    digest.update(data[start:start+plane.width])
            count += 1
        assert count == 25
        hashes.add(digest.hexdigest())
        print(path, stream.sample_aspect_ratio, stream.display_aspect_ratio, digest.hexdigest())
assert len(hashes) == 1
