# 3. Languages

**Status:** accepted, 2026-12-23

## Decision

English is the source. Spanish, French, Swedish and Japanese are written by AI whenever English changes. The language is chosen in the browser, from the saved preference or else the browser's own languages, because static files have no server to choose for them.

Files are named with standard language codes, so Swedish is `sv` and Japanese is `ja`. The same code sets `<html lang>`, which screen readers use to pick a voice. `sw` would announce Swahili, and `jp` is a country, not a language.

## Staying in step

`translated.lock` holds a fingerprint of each English string as it was when last translated. `yarn i18n:check` compares it with `en.json`, so an edited string counts as untranslated until its translations are revisited. This proves that translations were revisited, not that they are good. Translations are best-effort.

## Consequence

Pages are prerendered in English, so readers of other languages briefly see English on first load.
