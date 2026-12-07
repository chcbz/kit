"""Verify the generated PDF with an independent strict parser (pypdf)."""
from pathlib import Path
import re
import sys

from pypdf import PdfReader


PAIRS = [(16, 1), (2, 15), (14, 3), (4, 13), (12, 5), (6, 11), (10, 7), (8, 9)]
SIZES = {"a4": (841.89, 595.28), "letter": (792, 612)}


def main(directory):
    for size, (width, height) in SIZES.items():
        pdf = PdfReader(directory / f"booklet-proof-16-{size}.pdf", strict=True)
        assert len(pdf.pages) == 8
        seen = set()
        for idx, (page, pair) in enumerate(zip(pdf.pages, PAIRS)):
            assert (float(page.mediabox.width), float(page.mediabox.height)) == (width, height)
            assert page.rotation == 0
            positions = []

            def capture(text, cm, tm, font, point_size):
                if re.fullmatch(r"PAGE \d+\s*", text):
                    positions.append((int(text.split()[1]), tm[4], tm[5], point_size))

            text = page.extract_text(visitor_text=capture)
            assert f"Sheet {idx // 2 + 1} of 4 | {'Inside' if idx % 2 else 'Outside'} face" in text
            assert text.count("TOP") == 3  # Two panel markers and one instruction.
            assert "FOLD" in text and "no booklet mode" in text
            assert [x[0] for x in positions] == list(pair), positions
            for i, (num, x, y, font_size) in enumerate(positions):
                assert i * width / 2 < x < (i + 1) * width / 2 - 140
                assert height / 2 < y < height - 96
                assert font_size == 46
                seen.add(num)
        assert seen == set(range(1, 17))
        duplex = PdfReader(directory / f"booklet-duplex-sheet-1-{size}.pdf", strict=True)
        assert len(duplex.pages) == 2
        for single, full in zip(duplex.pages, pdf.pages[:2]):
            assert single.mediabox == full.mediabox
            assert single.rotation == full.rotation
            assert single.get_contents().get_data() == full.get_contents().get_data()
            assert single.extract_text() == full.extract_text()
        print(f"{size}: eight imposed faces and exact two-face duplex subset verified")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
