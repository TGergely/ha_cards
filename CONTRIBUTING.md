# Adding a card

1. Create `custom_components/ha_cards/frontend/cards/<name>.js`. Each card file is a self-contained ES module that calls `customElements.define(...)` and pushes itself to `window.customCards`.
2. Add `import "./cards/<name>.js";` to `frontend/index.js`.
3. Document the card and its options in `docs/cards/<name>.md` and list it in the README.
4. Add a line to `CHANGELOG.md` and bump `version` in `manifest.json`.

Conventions: card element names are lowercase with dashes; colours must follow the Home Assistant theme (light and dark); no build step, no external dependencies.
