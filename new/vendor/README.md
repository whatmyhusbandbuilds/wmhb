# Vendored files (version 39)

Loaded only when the app makes a PDF (`new/pdf.js`), never on start. Nothing here is fetched from a CDN or a service.

| What | Version | From | Licence |
| --- | --- | --- | --- |
| `pdf-lib/pdf-lib-1.17.1.min.js` | pdf-lib 1.17.1 | npm, `dist/pdf-lib.min.js`, unchanged | MIT, `pdf-lib/LICENSE.md` |
| `fontkit/fontkit-1.1.1.umd.min.js` | @pdf-lib/fontkit 1.1.1 | npm, `dist/fontkit.umd.min.js`, unchanged | MIT, `fontkit/LICENSE.md` |
| `inter-tight/InterTight-*.ttf` | Inter Tight (Google Fonts, v9) | the static weights 500, 600, 700, 800 and 900 as Google Fonts serves them, re-saved (below) | SIL Open Font License 1.1, `inter-tight/OFL.txt` |

Only the letters a PDF uses are embedded in it (a subset of the font).

The font files were re-saved with fontTools (`font['glyf'].padding = 4`), so each letter's data is padded to 4 bytes; the outlines,
spacing and names are unchanged. As Google Fonts serves them, some letters' data has an odd length, and fontkit's subsetter then
writes a font in which most letters are blank (pdf-lib with `subset: true`).
