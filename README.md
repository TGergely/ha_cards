# HA Cards for Home Assistant

A growing collection of Lovelace dashboard cards, installed once through the Home Assistant Marketplace (HACS before 2026.11). Every card follows your Home Assistant theme (light and dark) and can be switched to another language with a `language` option.

![Water meter duo card, dark and light theme](docs/images/example-cards.png)

This integration only provides the cards. It has no settings and creates no entities. Your sensors stay as they are.

## Cards

<!-- cards:start -->
| Card | Type | Docs |
|---|---|---|
| Water meter duo: Cold + hot meter in one round card with rolling drums | `custom:water-meter-duo-card` | [docs/cards/water-meter-duo-card.md](docs/cards/water-meter-duo-card.md) |
| UPS: Battery charge on a gauge ring with status, runtime and load | `custom:ups-card` | [docs/cards/ups-card.md](docs/cards/ups-card.md) |
<!-- cards:end -->

Each card has its own page with all options and a YAML example. More cards will be added; see [CONTRIBUTING.md](CONTRIBUTING.md) for how a card is added.

## Install

**Home Assistant 2026.11 or newer (Marketplace)**

1. Open **Settings → Marketplace** and accept the community-content warning.
2. Select **Add from link** (upper right), enter `TGergely/ha_cards` under **GitHub link** and select **Add**. If asked for the type, choose **Integration**.
3. Open **HA Cards** in the list and select **Install**.
4. Finish the setup that opens, or add it under **Settings → Devices & services → Add integration → HA Cards**. One click, nothing to fill in.
5. Reload your browser tab. All cards load on every dashboard by themselves, so there is no dashboard resource to add.

**Older versions (HACS)**: in HACS use **three dots → Custom repositories**, add `https://github.com/TGergely/ha_cards` as type **Integration**, download it, restart Home Assistant, then continue with step 4.

## Languages

Cards are in English. Each card has a `language` option (for example `language: sk`); without it the card follows your Home Assistant language. Available: English, Slovak (`sk`), Hungarian (`hu`). A missing language falls back to English. To add yours, see [CONTRIBUTING.md](CONTRIBUTING.md#adding-a-language).

## Updating

Update in the Marketplace (or HACS) and reload the browser tab. The frontend files are served with an ETag, so a new version is picked up without restarting Home Assistant.

<!-- ha-marketplace:exclude-start -->
## Project layout

```
custom_components/ha_cards/
  __init__.py, config_flow.py, const.py, manifest.json   integration (serves the frontend)
  frontend/index.js                                       entry, imports every card
  frontend/cards/                                         one file per card
  frontend/translations/                                  one JSON file per language
  frontend/shared/                                        helpers shared by all cards
docs/cards/                                               one doc page per card
cards.json                                                card index (README table is generated from it)
```
<!-- ha-marketplace:exclude-end -->

## License

MIT
