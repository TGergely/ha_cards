# HA Cards for Home Assistant

A growing collection of Lovelace dashboard cards, installed once through the Home Assistant Marketplace (HACS before 2026.11). Every card follows your Home Assistant theme (light and dark) and can be switched to another language with a `language` option.

**[Cards](#cards)** · **[Install](#install)** · **[Languages](#languages)** · **[Updating](#updating)** · **[Contributing](CONTRIBUTING.md)**

This integration only provides the cards. It has no settings and creates no entities. Your sensors stay as they are.

## Cards

<!-- cards:start -->
**Card types:** **[Water](#water)** · **[Power](#power)**

### Water

#### Water meter duo

Cold + hot meter in one round card with rolling drums. Card type: `custom:water-meter-duo-card`

<a href="docs/cards/water-meter-duo-card.md"><img src="docs/images/example-cards.png" width="460" alt="Water meter duo"></a>

[Options and examples](docs/cards/water-meter-duo-card.md)

### Power

#### UPS

Battery charge on a gauge ring with status, runtime and load. Card type: `custom:ups-card`

<a href="docs/cards/ups-card.md"><img src="docs/images/ups-card.png" width="460" alt="UPS"></a>

[Options and examples](docs/cards/ups-card.md)
<!-- cards:end -->

More cards will be added. See [CONTRIBUTING.md](CONTRIBUTING.md) for how a card is added.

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
