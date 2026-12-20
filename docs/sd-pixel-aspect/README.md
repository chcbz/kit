# Check 720 × 576 MP4 pixel aspect ratios in a player or editor

[Browser calculator and individual clips](https://kit.chcbz.net/tools/mp4-pasp-display-aspect-preview/#sd-test-clips) · [Download the offline kit](https://github.com/chcbz/kit/releases/tag/sd-pixel-aspect-v1.0.0)

Extract the release ZIP first. Open **index.html** with the four MP4s beside it. Compare browser-reported dimensions, then import those same files into your editor. If your browser lacks H.264 support, the manual worksheet still works. The ZIP is a test fixture, not evidence of a defect in any particular player.

For a 1280 × 720 timeline, fit the whole image and preserve its display shape. Disable cropping, rotation, stretching, proxies and explicit pixel-ratio overrides. Measure the picture, excluding bars.

| File | Sample aspect ratio | Display shape | Expected picture | Left and right bars |
| --- | --- | --- | --- | --- |
| sd-16-15.mp4 | 16:15 | 4:3 | 960 × 720 | 160 px each |
| sd-64-45.mp4 | 64:45 | 16:9 | 1280 × 720 | none |
| sd-1-1.mp4 | 1:1 | 5:4 | 900 × 720 | 190 px each |
| sd-unspecified.mp4 | not declared | record fallback | no target | no target |

Multiply coded width by the pixel ratio before fitting. For the first clip, 720 × 16/15 = 768 square-pixel equivalents at height 576. At height 720 that becomes 960. If every clip looks 900 pixels wide, check whether the app is treating the raster as square pixels. Compare import, preview and export separately. A proxy or timeline override can mask the original behavior.

**Save observations as CSV** records browser dimensions and your manual widths. The signed difference is observed minus expected. A zero means width matched. A blank means no comparison was made. Import the two ratio columns as text in spreadsheets to avoid time conversion. Include the app version, OS, stage tested and fit settings separately in your report. No network connection is required.

## Reproduce the controls

Each file contains one second of synthetic FFmpeg testsrc2 video at 25 fps, no audio. All four decode to the same 25 YUV420P frames. The checker compares the decoded planes without padding and reads the pixel ratio; it does not render the video. The files need not be byte-identical across encoders.

From a Kit source checkout, build the ZIP using Python 3.11:

    python3 ops/build-sd-pixel-aspect.py sd-pixel-aspect.zip

For an independent check, install PyAV 18.1.1 and run these commands from the repository root:

    (cd public/collections/media && python3 ../../../ops/check-sd-pixel-aspect.py)

To regenerate the MP4s, run the included script with sh /path/to/generate-sd-pixel-aspect.sh from an empty directory with FFmpeg and libx264 available. The original generation used FFmpeg 7.0.2. The generator does not overwrite existing clips.

The Kit code and synthetic fixtures are provided under the included MIT license. No encoder or decoder is bundled.
