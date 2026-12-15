# /// script
# requires-python = ">=3.11"
# dependencies = ["fpdf2==2.9.0", "Pillow==13.0.0"]
# ///
"""Print a real pdfimages listing for one image used three ways. No input files."""
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from fpdf import FPDF
from PIL import Image, ImageDraw


def make_pdf(path):
    scan = Image.new("L", (2550, 3300), "white")
    ink = ImageDraw.Draw(scan)
    ink.rectangle((15, 15, 2534, 3284), outline=0, width=10)
    ink.line((0, 0, 2549, 3299), fill=0, width=5)
    letter = (612, 792)
    oversized = tuple(pixels * 72 / 96 for pixels in scan.size)
    pdf = FPDF(unit="pt", format=letter)
    pdf.set_auto_page_break(False)
    for paper, image in ((letter, letter), (letter, oversized), (oversized, oversized)):
        pdf.add_page(format=paper)
        pdf.image(scan, x=0, y=0, w=image[0], h=image[1])
    pdf.output(path)


def main():
    with TemporaryDirectory() as folder:
        path = Path(folder) / "placement.pdf"
        make_pdf(path)
        subprocess.run(["pdfinfo", "-f", "1", "-l", "3", "-box", path],
                       stdout=sys.stderr, check=True)
        subprocess.run(["pdfimages", "-list", path], check=True)


if __name__ == "__main__":
    main()
