# 01:00 review — crop versus printer bleed (2026-12-02 Asia/Shanghai)

**Finding:** the sample previously promised “full bleed to the specified finished size” immediately before disclaiming extra trim allowance. A full-bleed production file commonly extends **beyond** the final cut; the sample actually measured only the pixels visible **inside** it. The tool accepted whole images without telling users how to handle a bleed-inclusive export. This was verified in our product; no claim that customers have complained.

**Two independent printers, examined on their official pages (HTTP 200):**
- [PrintingCenterUSA poster printing](https://www.printingcenterusa.com/printing/poster-printing) distinguishes bleed beyond the trim area from the finished poster. [Photoshop setup](https://www.printingcenterusa.com/help-center/knowledge-base/bleeds-photoshop/) specifies their 0.125″ each-side bleed and extension of edge artwork. Provider-specific—not a universal allowance.
- [MOO US standard cards, design guidelines](https://www.moo.com/us/business-cards/standard-size) distinguishes bleed area (design background must extend), trim, and safe area (important content inside). A second printer illustrates terminology; its card dimensions were **not** applied to wall art.

**Before → after:**
- Sample: “full bleed … no extra trim allowance” → finished-print pixel coverage only; extra artwork beyond the cut is not checked.
- Input: upload or enter any dimensions → if bleed or crop marks are present, enter trim-only pixel dimensions, not the full export.
- Outputs: “Image area trimmed / % trimmed” → “Image cropped to fit / % cropped”; downloaded buyer text distinguishes aspect crop from printer bleed and notes that bleed and safe areas are not validated. No new product features, print settings, or price changes.

**Acceptance example:** hypothetically a lab needs ⅛″ each edge around an 8×10″ finished image at 300 PPI. That export is 8.25×10.25″ (2475×3075 px), but the trim-only image is 2400×3000. Entering the full file returns 307.5 PPI and 0.6% aspect crop—misleading for the finished artwork. Following the corrected instructions returns 300 PPI, “No crop”; the buyer guide explicitly does not certify bleed. Calculator cannot detect bleed automatically.

Verification: 7/7 Node tests, Chromium browser smoke (including download and article demo), and HTTPS byte equality for every published changed asset. No outreach, expense, order or incident report.
