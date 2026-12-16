"""Synthetic two-shot turnover test. No project inputs. Requires FFmpeg on PATH.

uv run --no-project --python 3.11 --with opentimelineio==0.18.1 python ops/otio-handle-control.py

Each temporary package moves before readback. Fail on a wrong observed outcome.
Tests OTIO JSON and lossless PPM markers, not any application, EXR or sound.
"""
from fractions import Fraction
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import opentimelineio as otio

RT, TR = otio.opentime.RationalTime, otio.opentime.TimeRange
SHOTS = {"A": 1001, "B": 2001}
CUT, HANDLE = 48, 4


def marker(shot, frame):
    return bytes((ord(shot), frame >> 8, frame & 255)) * 16 * 16


def build(root, rate, case):
    track = otio.schema.Track(kind=otio.schema.TrackKind.Video)
    timeline = otio.schema.Timeline(name=case)
    timeline.tracks.append(track)
    clock = float(rate)
    timeline.metadata["rate_pair"] = [rate.numerator, rate.denominator]
    for shot, first in SHOTS.items():
        folder = root / shot
        folder.mkdir(parents=True)
        short = shot == "B" and case != "full"
        count = CUT + 2 * HANDLE
        available = count - (HANDLE if short and case == "short" else 0)
        ref = otio.schema.ImageSequenceReference(
            target_url_base=shot + "/", name_prefix="frame-", name_suffix=".ppm",
            start_frame=first, frame_zero_padding=4, rate=clock,
            available_range=TR(RT(first, clock), RT(available, clock)))
        track.append(otio.schema.Clip(name=shot, media_reference=ref,
                     source_range=TR(RT(first + HANDLE, clock), RT(CUT, clock))))
        for frame in range(first, first + count - (HANDLE if short else 0)):
            (folder / f"frame-{frame:04d}.ppm").write_bytes(
                b"P6\n16 16\n255\n" + marker(shot, frame))
    otio.adapters.write_to_file(timeline, str(root / "cuts.otio"))


def verify(root, rate, case):
    timeline = otio.adapters.read_from_file(str(root / "cuts.otio"))
    track = timeline.tracks[0]
    assert list(timeline.metadata["rate_pair"]) == [rate.numerator, rate.denominator]
    assert timeline.duration().value == 96
    assert [clip.name for clip in track] == ["A", "B"]
    missing_range, missing_media, decoded = [], [], []
    for pos, clip in enumerate(track):
        ref, cut, avail = clip.media_reference, clip.source_range, clip.available_range()
        first = SHOTS[clip.name]
        for r in (cut, avail):
            assert r.start_time.rate == r.duration.rate == float(rate)
        assert cut.duration.value == CUT and cut.start_time.value == first + HANDLE
        assert clip.range_in_parent().start_time.value == pos * CUT
        assert avail.start_time.value == first
        # Plan from the cut, not the clamped pull: otherwise the four missing
        # frames disappear from both the request and its verification.
        for frame in range(first, first + CUT + 2 * HANDLE):
            key = (clip.name, frame)
            if not avail.contains(RT(frame, float(rate))):
                missing_range.append(key)
                continue
            path = root / ref.target_url_for_image_number(frame - first)
            if not path.is_file():
                missing_media.append(key)
                continue
            if frame in (first + HANDLE, first + HANDLE + CUT - 1):
                pixels = subprocess.check_output([
                    "ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
                    "-frames:v", "1", "-threads", "1", "-pix_fmt", "rgb24",
                    "-f", "rawvideo", "-"])
                assert pixels == marker(*key)
                decoded.append(key)
    tail = [("B", f) for f in range(2053, 2057)]
    assert missing_range == (tail if case == "short" else [])
    assert missing_media == (tail if case == "stale" else [])
    assert decoded == [("A", 1005), ("A", 1052), ("B", 2005), ("B", 2052)]
    print(rate, case, "cut=96", "outside range:", missing_range,
          "absent files:", missing_media, "decoded:", decoded,
          "REJECT" if missing_range or missing_media else "ACCEPT")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run with Python assertions enabled.")
    for fps in (Fraction(24), Fraction(2997, 100), Fraction(30000, 1001)):
        for scenario in ("full", "short", "stale"):
            with TemporaryDirectory() as tmp:
                initial = Path(tmp) / "original"
                build(initial, fps, scenario)
                verify(initial.rename(Path(tmp) / "moved"), fps, scenario)
