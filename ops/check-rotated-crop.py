"""uv run --no-project --python 3.11 --with rasterio==1.4.3 python ops/check-rotated-crop.py"""
from argparse import ArgumentParser
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo

import numpy as np
import rasterio
from affine import Affine
from rasterio.windows import Window

DEST = Path(__file__).resolve().parents[1] / 'public/collections/print'
NOTE = """Rotated grid test | fictional, no CRS
Open source.json, then match.json or drift.json as the output report.
Window: 10,4,80,30. Tolerance: 0.05. The maximum differences are 0 and 0.10.
The two resized images have identical sample values, not identical georeferencing.
JSON extracts contain only size and geoTransform. To compare with your GDAL:
gdalinfo -json source.tif
gdalinfo -json match.tif
gdalinfo -json drift.tif
https://kit.chcbz.net/collections/print/map-delivery-coordinate-readback.html#rotated-crop-files
"""


def create(folder):
    def write(name, data, transform):
        with rasterio.open(folder / name, 'w', driver='GTiff', count=1, dtype='uint8',
                           width=data.shape[1], height=data.shape[0], transform=transform) as ds:
            ds.write(data, 1)
    write('source.tif', np.arange(20000, dtype='uint8').reshape(100, 200),
          Affine.from_gdal(100, 10, 3, 200, 2, -10))
    with rasterio.open(folder / 'source.tif') as ds:
        window = Window(10, 4, 80, 30)
        pixels = ds.read(1, window=window, out_shape=(10, 40))
        grid = ds.window_transform(window) * Affine.scale(window.width / 40, window.height / 10)
    write('match.tif', pixels, grid)
    write('drift.tif', pixels, Affine(grid.a, grid.b, grid.c, grid.d, grid.e + .01, grid.f))
    for path in folder.glob('*.tif'):
        with rasterio.open(path) as ds:
            doc = dict(size=[ds.width, ds.height], geoTransform=ds.transform.to_gdal())
            path.with_suffix('.json').write_text(json.dumps(doc) + '\n')
    (folder / 'README.txt').write_text(NOTE)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--write-new', type=Path, help='Write to a new ZIP instead of checking the shipped ZIP')
    args = parser.parse_args()
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        create(folder)
        if args.write_new:
            with ZipFile(args.write_new, 'x') as archive:
                for path in sorted(folder.iterdir()):
                    archive.writestr(ZipInfo(path.name), path.read_bytes())
        with ZipFile(args.write_new or DEST / 'rotated-crop.zip') as archive:
            assert sorted(archive.namelist()) == sorted(p.name for p in folder.iterdir())
            for path in folder.iterdir():
                assert archive.read(path.name) == path.read_bytes(), path.name
        with rasterio.open(folder / 'match.tif') as good, rasterio.open(folder / 'drift.tif') as bad:
            assert np.array_equal(good.read(), bad.read())
            assert good.transform.to_gdal() == (212, 20, 9, 180, 4, -30)
            for col, row in [(0, 0), (40, 0), (0, 10), (40, 10)]:
                delta = np.subtract(bad.transform * (col, row), good.transform * (col, row))
                np.testing.assert_allclose(delta, [0, .01 * row], atol=1e-10)
        print('GDAL', rasterio.__gdal_version__, 'verified seven members, identical output pixels, both bottom corners +0.10')


if __name__ == '__main__':
    main()
