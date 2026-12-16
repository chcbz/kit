"""After a site build, uv run --script ops/check-smil-tones.py. Synthetic Kit fixture only."""
# /// script
# requires-python = ">=3.10"
# dependencies = ["miniaudio==1.61"]
# ///
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import miniaudio

folder = Path(__file__).resolve().parents[1] / 'public/tools/epub-smil-audio-clip-continuity-review'
rate = 44100
with ZipFile(folder/'three-tones.epub') as book:
    raw = book.read('EPUB/Audio/tones.mp3')
    samples = miniaudio.decode(raw, nchannels=1, sample_rate=rate).samples
    assert len(samples) >= rate * 4
    for part, expected in [(1, [440,660,880]), (2, [440,880,880])]:
        root = ET.fromstring(book.read(f'EPUB/Timing/part{part}.smil'))
        clips = []
        for audio in root.iter('{http://www.w3.org/ns/SMIL}audio'):
            assert audio.get('src') == '../Audio/tones.mp3'
            start, end = [round(rate*float(audio.get(k).removesuffix('s'))) for k in ('clipBegin','clipEnd')]
            clips.append(samples[start:end])
        assert sum(map(len, clips)) == 4 * rate and len(clips) == 3
        measured = []
        for clip in clips:
            active = [i for i,v in enumerate(clip) if abs(v)>1500]
            mid = (min(active)+max(active))//2
            segment = clip[mid-rate//10:mid+rate//10]
            measured.append(5*sum(a<=0<b for a,b in zip(segment,segment[1:])))
        print(part, measured, 'Hz')
        assert all(abs(a-b)<=5 for a,b in zip(measured,expected))

with ZipFile(folder/'stop-at-five.epub') as book:
    root = ET.fromstring(book.read('EPUB/Timing/switch.smil'))
    assert [(x.get('src'),x.get('clipBegin'),x.get('clipEnd')) for x in root.iter('{http://www.w3.org/ns/SMIL}audio')] == [
        ('../Audio/a.mp3','0s','2.5s'), ('../Audio/a.mp3','2.5s','5s'), ('../Audio/b.mp3','0s','4s')]
    assert book.read('EPUB/Audio/b.mp3') == raw
    a = miniaudio.decode(book.read('EPUB/Audio/a.mp3'), nchannels=1, sample_rate=rate).samples
    assert 30*rate <= len(a) < 30.1*rate
    for start, hz in [(2.4,330),(6.06,1320)]:
        seg = a[round(rate*start):round(rate*start)+rate//5]
        actual = 5*sum(x<=0<y for x,y in zip(seg,seg[1:]))
        assert abs(actual-hz) <= 5 and max(seg)>1500
        print(start,actual,'Hz')
    assert max(map(abs,a[5*rate:round(5.95*rate)])) < 100
    assert max(map(abs,a[6*rate:round(6.5*rate)])) > 1500
