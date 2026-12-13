# HA Cards for Home Assistant

A pack of Lovelace dashboard cards, installed once through the Home Assistant Marketplace (HACS before 2026.11). More cards are added over time. The first card shows your **cold and hot water meter in one round card**, with rolling drum digits like a real meter: five black drums for m³ and three coloured drums for litres, then a solid **m³**. The ring is blue on top (cold) and red at the bottom (hot). Colours follow your Home Assistant theme (light and dark).

![Water meter duo card, dark and light theme](docs/images/example-cards.png)

The same card with `show: both`, `show: cold` and `show: hot`:

![Both, cold only, hot only](docs/images/example-modes.png)

This integration only provides the cards. It has no settings and creates no entities. Your sensors (for example from an ESPHome wM-Bus receiver) stay as they are.

## Install

1. **Home Assistant 2026.11 or newer:** open **Settings → Marketplace**, add `https://github.com/TGergely/ha_cards` as a custom repository (type **Integration**; see the Marketplace documentation) and install **HA Cards**.
   **Older versions:** in HACS use **three dots → Custom repositories** with the same URL and type **Integration**, download it, restart Home Assistant.
2. **Settings → Devices & services → Add integration → HA Cards** and confirm. One click, nothing to fill in.
3. Reload your browser tab. All cards load on every dashboard by themselves, so there is no dashboard resource to add.

## Cards

<!-- cards:start -->
| Card | Type | Docs |
|---|---|---|
| Water meter duo: Cold + hot meter in one round card with rolling drums | `custom:water-meter-duo-card` | [docs/cards/water-meter-duo-card.md](docs/cards/water-meter-duo-card.md) |
<!-- cards:end -->

More cards will be added to this pack; see [CONTRIBUTING.md](CONTRIBUTING.md) for how a card is added.

## Languages

Cards are in English. Each card has a `language` option (for example `language: sk`); without it the card follows your Home Assistant language. Available: English, Slovak (`sk`), Hungarian (`hu`). A missing language falls back to English. To add yours, see [CONTRIBUTING.md](CONTRIBUTING.md#adding-a-language).

## Updating

Update in the Marketplace (or HACS) and reload the browser tab. The frontend files are served with an ETag, so a new version is picked up without restarting Home Assistant.

## Project layout

```
custom_components/ha_cards/
  __init__.py, config_flow.py, const.py, manifest.json   integration (serves the frontend)
  frontend/index.js                                       entry, imports every card
  frontend/cards/                                         one file per card
  frontend/translations/                                  one JSON file per language
  frontend/shared/                                        helpers shared by all cards
docs/cards/                                               one doc page per card
```

## License

MIT
