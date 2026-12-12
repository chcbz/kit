# Defer link resolution on the tool directory

The directory no longer looks up every tool link's pathname on initial render or
for a name search. A visitor who searches by Kit URL pays that cost once; later
URL queries reuse the paths. Static tool and fictional-example links, their
accessible names, and the sitemap are unchanged. All eight English and Chinese
directory pages use the revised script.

An alternating Chromium run at 360 px with 4× CPU slowdown measured the script
body (10 loads per variant and language, not page load or field data). English
initialization fell from 15.2 to 3.9 ms median; Chinese fell from 14.6 to 7.2 ms.
Pathname reads fell from one per tool to zero on startup and on name search.
A proposed accessible-label markup rewrite was dropped after it increased
the English homepage gzip payload by about 6 KB in the local experiment.

This changes navigation cost, not search ranking, acquisition or revenue.
