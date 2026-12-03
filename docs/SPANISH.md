# Spanish version (EN | ES toggle)

One set of pages, two languages. The toggle (`.lang-switch` in every header) swaps the text in the browser.

- `js/i18n.js` is the engine. It picks the language (`?lang=`, then `localStorage["loupeup-lang"]`, then the browser language), sets `<html lang>`, hides the page until the Spanish text is in (`html.i18n-pending`, 3 second failsafe) and watches for text that scripts add later.
- `js/i18n-es.js` is the dictionary: `[English, Spanish]` pairs and `{slot}` templates. Keys are the English text with spaces collapsed.
- Switching back to English restores the original text exactly. Nothing reloads, so the study app, library, forms and PWA keep their state.
- Mark text that must stay English with `lang="en"`, `translate="no"` or `data-no-i18n`.
- `.es-only` shows a note in Spanish only (for example, "study material is in English").

To add or change a string: add the English text and its Spanish text to `js/i18n-es.js` and bump `VERSION` in `sw.js`. `qa/spanish_qa.py` lists any English left on a page in Spanish mode.

SEO: there are no separate /es/ URLs, so there is no hreflang. Search engines index the English page.
