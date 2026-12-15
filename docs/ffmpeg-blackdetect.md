# Is a 1 ms gap in a blackdetect review a black frame?

No frame count follows from that number alone. It measures the gap between two approvals. You can reproduce the distinction without using a client video.

## Generate a known signal

This command makes two seconds of black followed by one second of white at 25 fps. It writes no video file. Ending on white gives the detector an explicit transition out of black.

```sh
ffmpeg -hide_banner -nostats -f lavfi -i "color=black:s=64x64:r=25:d=2[b];color=white:s=64x64:r=25:d=1[w];[b][w]concat=n=2:v=1:a=0" -vf "blackdetect=d=0.1" -f null -
```

With FFmpeg 7.0.2, the run completed with 75 frames. Look for this part of the log on stderr:

```text
black_start:0 black_end:2 black_duration:2
```

The [blackdetect filter](https://ffmpeg.org/ffmpeg-filters.html#blackdetect) reports the detected interval. It has no information about editorial intent.

## Subtract two approvals

Paste just that line into the [blackdetect interval checker](https://kit.chcbz.net/tools/blackdetect-approved-interval-review/#input-heading). Use these two lines in the approval field:

```text
00:00:00,00:00:01
00:00:01.001,00:00:02
```

Run the check and download the exceptions CSV. The middle millisecond is not covered by either approval:

```csv
log_line,start_seconds,end_seconds,duration_seconds
1,1,1.001,0.001
```

Keep the log fixed and change only the second approval's start:

| Start | Uncovered time | Interpretation |
| --- | ---: | --- |
| 00:00:01.000 | 0 ms | The intervals touch. The CSV has only a header. |
| 00:00:01.001 | 1 ms | The approval gap is shorter than one frame period. |
| 00:00:01.040 | 40 ms | The gap spans exactly one frame period at 25 fps. |

The generated video has the same 50 black frames every time. A smaller gap does not remove a frame. For real work, verify the time origin and the approved edit boundaries, then inspect playback. Do not round away a finding just to clear the report. Use elapsed times, not SMPTE frame labels.
