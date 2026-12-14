# Adding a card

1. Create `src/cards/<name>.js`. Each card file is a self-contained ES module that calls `customElements.define(...)` and pushes itself to `window.customCards`. It may import from `src/shared/`.
2. Document the card and its options in `docs/cards/<name>.md` and add its screenshot under `docs/images/`.
3. Add the card to `cards.json` (name, title, category, description, screenshot; the category is the card type shown in the README menu, reuse an existing one when it fits).
4. Add a line to `CHANGELOG.md` (the top version heading is the release version).
5. Run `python scripts/build.py` (writes `dist/ha_cards.js`), then `python scripts/cards.py readme` (updates the README menu), then `python scripts/cards.py check`. CI runs the same check and fails if anything is missing or `dist/ha_cards.js` is out of date.

The Marketplace installs exactly the published file and builds nothing, so **`dist/ha_cards.js` is committed**. Never edit it by hand.

Every card also needs a visual editor: register one with `defineEditor()` from `src/shared/editor.js` and return it from `static getConfigElement()`. Editor labels are `editor_<option>` in `src/translations/en.json`. A card with a list of items (like the devices of `battery-devices-card`) passes a list description as the fourth argument of `defineEditor()`, see the comment at the top of `src/shared/editor.js`.

Conventions: card element names are lowercase with dashes; colours must follow the Home Assistant theme (light and dark); no external dependencies. Constants may be reused between cards, because the build puts every card in its own block.

Scratch work (previews, raw screenshots, logs) goes in the gitignored `_dev/` folder.

## Language

All code, docs and screenshots are in **English**. Every card has a `language` option that switches the card language; without it the card uses the Home Assistant language and falls back to English.

User-visible texts of a card go into `src/translations/en.json` under the card name, never into the card code. Load them with `getStrings()` from `src/shared/i18n.js`.

## Adding a language

1. Copy `src/translations/en.json` to `<code>.json` (for example `de.json`, `pt-BR.json`).
2. Translate the values, keep the keys.
3. Run `python scripts/build.py` (embeds the language in `dist/ha_cards.js`) and `python scripts/cards.py check` (it reports missing or unknown keys), then open a pull request.

No code changes are needed: the build picks up every file in `src/translations/`.

## History dialog

Cards that show a measured value open a history dialog when tapped. Use `openHistory()` from `src/shared/history-dialog.js` with `barChart()` or `lineChart()` from `src/shared/chart.js` and the data helpers in `src/shared/history-data.js`; see `ups-card.js` and `water-meter-duo-card.js`. Texts shared by all dialogs are under `shared` in `translations/en.json`.
