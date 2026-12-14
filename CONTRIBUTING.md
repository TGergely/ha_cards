# Adding a card

1. Create `custom_components/ha_cards/frontend/cards/<name>.js`. Each card file is a self-contained ES module that calls `customElements.define(...)` and pushes itself to `window.customCards`.
2. Add `import "./cards/<name>.js";` to `frontend/index.js`.
3. Document the card and its options in `docs/cards/<name>.md` and list it in the README.
4. Add a line to `CHANGELOG.md` and bump `version` in `manifest.json`.

Conventions: card element names are lowercase with dashes; colours must follow the Home Assistant theme (light and dark); no build step, no external dependencies.
5. Add the card to `cards.json` (name, title, category, description, screenshot; the category is the card type shown in the README menu, reuse an existing one when it fits) and put its screenshot under `docs/images/`.
6. Run `python scripts/cards.py readme` to update the README table, then `python scripts/cards.py check`. CI runs the same check and fails if anything is missing.

Scratch work (previews, raw screenshots, logs) goes in the gitignored `_dev/` folder.

## Language

All code, docs and screenshots are in **English**. Every card has a `language` option that switches the card language; without it the card uses the Home Assistant language and falls back to English.

User-visible texts of a card go into `frontend/translations/en.json` under the card name, never into the card code. Load them with `getStrings()` from `frontend/shared/i18n.js`.

## Adding a language

1. Copy `custom_components/ha_cards/frontend/translations/en.json` to `<code>.json` (for example `de.json`, `pt-BR.json`).
2. Translate the values, keep the keys.
3. Run `python scripts/cards.py check` (it reports missing or unknown keys) and open a pull request.

No code changes are needed: the card loads the file for the chosen language by its name.

## History dialog

Cards that show a measured value open a history dialog when tapped. Use `openHistory()` from `frontend/shared/history-dialog.js` with `barChart()` or `lineChart()` from `frontend/shared/chart.js` and the data helpers in `frontend/shared/history-data.js`; see `ups-card.js` and `water-meter-duo-card.js`. Texts shared by all dialogs are under `shared` in `translations/en.json`.
