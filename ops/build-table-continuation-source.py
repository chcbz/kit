"""Build the fictional continuation-page source PDF used in Kit's CSV scorecard."""

import re
import sys
from pathlib import Path

from pypdf import PdfReader
from reportlab.pdfgen.canvas import Canvas


def build(output):
    pages = (
        (("Row ID", "Zone", "Status"), ("D-100", "West", "Open"), ("D-101", "East", "Closed")),
        (("D-102", "North", "Open"), ("D-103", "WITHHELD", "Closed")),
    )
    pdf = Canvas(str(output), pagesize=(440, 270), invariant=1)
    pdf.setTitle("Fictional dispatch table — continuation")
    pdf.setAuthor("Kit")
    for i, rows in enumerate(pages, 1):
        pdf.setFont("Helvetica-Bold", 15)
        pdf.drawString(40, 231, "Fictional dispatch table")
        for index, row in enumerate(rows):
            y = 190 - index * 35
            pdf.setFont("Helvetica-Bold" if i == 1 and index == 0 else "Helvetica", 12)
            pdf.line(38, y - 10, 402, y - 10)
            for x, item in zip((40, 168, 300), row):
                pdf.drawString(x, y, item)
        pdf.setFont("Helvetica", 10)
        pdf.drawString(40, 40, f"Page {i} of 2")
        if i == 2:
            pdf.drawString(40, 59, "One source value is not provided in this exercise.")
        pdf.showPage()
    pdf.save()

    first, second = PdfReader(output).pages
    def lines(page):
        return [re.split(r" {2,}", line.strip())
                for line in page.extract_text(extraction_mode="layout").splitlines() if line.strip()]
    assert lines(first)[1:4] == [list(row) for row in pages[0]]
    assert lines(second)[1:3] == [list(row) for row in pages[1]]
    assert "South" not in second.extract_text()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: build-table-continuation-source.py OUTPUT.pdf")
    build(Path(sys.argv[1]))
