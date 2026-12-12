"""Run in GIMP 3's Python batch interpreter; write only to KIT_GIMP_PROOF_DIR."""
import os
import struct
from pathlib import Path

from gi.repository import Gio, Gimp


OUT = Path(os.environ["KIT_GIMP_PROOF_DIR"])
W, H = 480, 768
ART = (28, 104, 178)
TOP = (220, 44, 58)
BOTTOM = (42, 176, 79)
WHITE = (255, 255, 255)


def ppm_source():
    # Colored ends reveal what was lost; a one-pixel stripe checks placement.
    row = bytes(ART) * 239 + bytes((5, 5, 5)) + bytes(ART) * 240
    data = bytes(TOP) * W * 32 + row * (H - 64) + bytes(BOTTOM) * W * 32
    path = OUT / "original.ppm"
    path.write_bytes(f"P6\n{W} {H}\n255\n".encode("ascii") + data)
    return path


def load(path):
    return Gimp.file_load(Gimp.RunMode.NONINTERACTIVE, Gio.File.new_for_path(str(path)))


def read_phys(path):
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    p = 8
    while p + 12 <= len(data):
        length, tag = struct.unpack_from(">I4s", data, p)
        if tag == b"pHYs":
            x_density, y_density, unit = struct.unpack_from(">IIB", data, p + 8)
            assert unit == 1
            return x_density * 0.0254, y_density * 0.0254
        p += 12 + length
    raise AssertionError("PNG has no pHYs chunk")


def export(image, name, ppi, size):
    assert image.set_resolution(ppi, ppi)
    path = OUT / name
    proc = Gimp.get_pdb().lookup_procedure("file-png-export")
    config = proc.create_config()
    config.set_property("run-mode", Gimp.RunMode.NONINTERACTIVE)
    config.set_property("image", image)
    config.set_property("file", Gio.File.new_for_path(str(path)))
    config.set_property("include-exif", False)
    assert proc.run(config).index(0) == Gimp.PDBStatusType.SUCCESS
    replay = load(path)
    assert (replay.get_width(), replay.get_height()) == size
    xppi, yppi = read_phys(path)
    assert all(abs(value - ppi) <= 0.02 for value in (xppi, yppi))
    print(f"{name}: {size[0]}×{size[1]}, PNG image PPI {xppi:.3f}×{yppi:.3f}")
    return replay


def check(image, expected):
    def srgb(linear):
        return 12.92 * linear if linear <= 0.0031308 else 1.055 * linear ** (1 / 2.4) - 0.055

    layer = image.get_layers()[0]
    for x, y, rgb in expected:
        color = layer.get_pixel(x, y).get_rgba()
        assert tuple(round(srgb(c) * 255) for c in color[:3]) == rgb, (x, y, color, rgb)


source = ppm_source()
label = load(source)
label_result = export(label, "metadata-only.png", 300, (W, H))
check(label_result, [(100, 0, TOP), (100, 767, BOTTOM), (239, 200, (5, 5, 5))])

fill = load(source)
assert fill.crop(480, 640, 0, 64)
fill_result = export(fill, "poster-fill.png", 480 / 3.6, (480, 640))
check(fill_result, [(100, 0, ART), (100, 639, ART), (239, 200, (5, 5, 5))])

fit = load(source)
assert fit.resize(576, 768, 48, 0)
white = Gimp.Layer.new(fit, "White border", 576, 768, Gimp.ImageType.RGB_IMAGE, 100, Gimp.LayerMode.NORMAL)
assert fit.insert_layer(white, None, 1)
assert white.fill(Gimp.FillType.WHITE)
assert fit.flatten()
fit_result = export(fit, "poster-fit.png", 160, (576, 768))
check(fit_result, [(47, 0, WHITE), (48, 0, TOP), (527, 767, BOTTOM), (528, 767, WHITE), (287, 200, (5, 5, 5))])
print("PASS: resolution-only control, crop and border exports; all edge pixels verified")
