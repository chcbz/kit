#!/usr/bin/env python3
"""Run from the checkout: uv run --no-project --python 3.11 --with rasterio==1.4.3 python ops/check-gdal-world-file-sidecar.py"""
from hashlib import sha256
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import warnings

from affine import Affine
import numpy as np
import rasterio
from rasterio.errors import NotGeoreferencedWarning


def main():
    fixtures = Path(__file__).resolve().parents[1] / "public/collections/print"
    a, d, b, e, c, f = map(float, (fixtures / "fictional-rotated-grid.tfw").read_text().splitlines())
    pixels = np.arange(6, dtype="uint8").reshape(2, 3)
    records = {}
    with TemporaryDirectory(prefix="kit-gdal-sidecar-") as temp:
        base = Path(temp)
        for name, dx, dy in (("corner", 0, 0), ("center", (a + b) / 2, (d + e) / 2)):
            folder = base / name
            folder.mkdir()
            png = folder / "grid.png"
            sidecar = png.with_suffix(".pgw")
            if name == "corner":
                # Use an unreferenced seed: the PNG bytes hold pixels, not our rotated transform.
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore", NotGeoreferencedWarning)
                    with rasterio.open(png, "w", driver="PNG", width=3, height=2, count=1,
                                       dtype="uint8") as dataset:
                        dataset.write(pixels, 1)
                assert sorted(p.name for p in folder.iterdir()) == ["grid.png"]
                shutil.copyfile(fixtures / "fictional-rotated-grid.tfw", sidecar)
            else:
                shutil.copyfile(base / "corner/grid.png", png)
                # Simulate shifting the sidecar so the expected center becomes GDAL's corner.
                sidecar.write_text("\n".join(str(v) for v in (a, d, b, e, c + dx, f + dy)) + "\n")
            reported = json.loads((fixtures / f"fictional-rotated-grid-{name}.json").read_text())
            with rasterio.open(png) as dataset:
                transform = dataset.transform
                assert list(transform.to_gdal()) == reported, (name, transform, reported)
                assert np.array_equal(dataset.read(1), pixels)
                assert dataset.crs is None
            records[name] = {
                "png_sha256": sha256(png.read_bytes()).hexdigest(),
                "gdal_transform": list(transform.to_gdal()),
                "outer_corners": [list(transform * p) for p in ((0, 0), (3, 0), (0, 2), (3, 2))],
            }
        control, shifted = records["corner"], records["center"]
        assert control["png_sha256"] == shifted["png_sha256"]
        deltas = [[x2 - x1, y2 - y1] for (x1, y1), (x2, y2) in
                  zip(control["outer_corners"], shifted["outer_corners"])]
        assert deltas == [[6.5, -4.0]] * 4
        # GeoTIFF can carry internal positioning as well as the external world file.
        tiff = base / "grid.tif"
        with rasterio.open(tiff, "w", driver="GTiff", width=3, height=2, count=1,
                           dtype="uint8", transform=Affine.from_gdal(*control["gdal_transform"])) as dataset:
            dataset.write(pixels, 1)
        shutil.copyfile(base / "center/grid.pgw", tiff.with_suffix(".tfw"))
        assert sorted(p.name for p in base.glob("grid.*")) == ["grid.tfw", "grid.tif"]
        geotiff = {}
        for label, options, expected in (
            ("default", {}, control["gdal_transform"]),
            ("internal_only", {"GEOREF_SOURCES": "INTERNAL"}, control["gdal_transform"]),
            ("worldfile_only", {"GEOREF_SOURCES": "WORLDFILE"}, shifted["gdal_transform"]),
        ):
            with rasterio.open(tiff, **options) as dataset:
                actual = list(dataset.transform.to_gdal())
                assert actual == expected, (label, actual, expected)
                assert np.array_equal(dataset.read(1), pixels)
                assert dataset.crs is None
            geotiff[label] = actual
    print(json.dumps({"rasterio": rasterio.__version__, "gdal": rasterio.__gdal_version__,
                      **records, "shift_minus_control": deltas, "geotiff": geotiff,
                      "crs": None}, indent=2))


if __name__ == "__main__":
    main()
