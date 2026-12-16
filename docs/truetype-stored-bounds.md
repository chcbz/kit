# Why can a TrueType glyph have two different yMax values?

For Ø (U+00D8), the test returned **1545** from the glyph header but **1544** from the points. Both values are in font units. A one-unit difference is enough to change an apparent overrun into exact contact if the boundary falls between the two readings.

## Check the stored data

Open the [local TTF clipping checker](https://kit.chcbz.net/tools/opentype-windows-glyph-clip-review/#input-heading), choose DejaVuSans-ExtraLight.ttf, enter U+00D8 and select **Read glyph bounds**, then **Run**. On the build below the reader finds glyph 154. Its stored bounds are −60 to 1545. The OS/2 limits are −483 to 1901, leaving 423 units below and 356 above.

Now change only the ascent field to 1544. The tool reports a one-unit overrun at the top. This is a hypothetical limit, not an edit to the file or a recommendation to change the font.

## Check the loaded points independently

Save this as cbox.c. It asks FreeType for the control box of the loaded outline, not for a rasterized image or a tight Bézier bounding box.

```c
#include <stdio.h>
#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_OUTLINE_H

int main(int argc, char **argv) {
    FT_Library lib;
    FT_Face face;
    if (argc != 2 || FT_Init_FreeType(&lib)) return 1;
    if (FT_New_Face(lib, argv[1], 0, &face)) return 2;
    FT_UInt gid = FT_Get_Char_Index(face, 0x00D8);
    if (!gid || FT_Load_Glyph(face, gid,
            FT_LOAD_NO_SCALE | FT_LOAD_NO_HINTING | FT_LOAD_NO_BITMAP)) return 3;
    if (face->glyph->format != FT_GLYPH_FORMAT_OUTLINE) return 4;
    FT_BBox box;
    FT_Outline_Get_CBox(&face->glyph->outline, &box);
    printf("glyph %u: yMin %ld, yMax %ld\n", gid, box.yMin, box.yMax);
    FT_Done_Face(face);
    FT_Done_FreeType(lib);
    return 0;
}
```

```sh
cc cbox.c $(pkg-config --cflags --libs freetype2) -o cbox
./cbox DejaVuSans-ExtraLight.ttf
# glyph 154: yMin -60, yMax 1544
```

The two methods read different things. The [glyf header](https://learn.microsoft.com/en-us/typography/opentype/spec/glyf) records a box; [FT_Outline_Get_CBox](https://freetype.org/freetype2/docs/reference/ft2-outline_processing.html#ft_outline_get_cbox) computes extrema from the points. Neither test proves clipping in a particular application.

| Code point | Glyph | Stored yMin / yMax | Control box yMin / yMax |
|---|---:|---:|---:|
| U+00B3 | 117 | 707 / 1520 | 708 / 1520 |
| U+00D8 | 154 | −60 / 1545 | −60 / 1544 |
| U+00F8 | 186 | −86 / 1206 | −85 / 1206 |

To repeat the other rows, change the code point constant in the C example and the lookup value in the browser. Font versions matter: this test used FreeType 2.9.1 and DejaVu Sans ExtraLight from dejavu-sans-fonts 2.35-7.el8 (SHA-256: 4f837ead14be745396ff5779aecd04b0dbb3f32a04d31ebf2fef0d09f225518d). No font is distributed here.
