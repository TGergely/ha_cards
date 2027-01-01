# HA Cards for Home Assistant

A growing collection of Lovelace dashboard cards, installed once through the Home Assistant Marketplace (HACS before 2026.11). Every card follows your Home Assistant theme (light and dark) and can be switched to another language with a `language` option.

**[Cards](#cards)** · **[Install](#install)** · **[Languages](#languages)** · **[Updating](#updating)** · **[Contributing](CONTRIBUTING.md)**

HA Cards is a **dashboard** repository: it only provides cards. No restart, no integration to set up, no entities are created. Your sensors stay as they are.

## Cards

<!-- cards:start -->
**Card types:** **[Water](#water)** · **[Power](#power)** · **[Devices](#devices)**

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

#### Appliance cycles

When each appliance ran: start, finish and length of the last run, from the power of a smart plug. Card type: `custom:appliance-cycles-card`

<a href="docs/cards/appliance-cycles-card.md"><img src="docs/images/appliance-cycles-card.png" width="460" alt="Appliance cycles"></a>

[Options and examples](docs/cards/appliance-cycles-card.md)

### Devices

#### Battery devices

Battery powered devices in one list: custom icon, battery level, link quality and last seen. Card type: `custom:battery-devices-card`

<a href="docs/cards/battery-devices-card.md"><img src="docs/images/battery-devices-card.png" width="460" alt="Battery devices"></a>

[Options and examples](docs/cards/battery-devices-card.md)
<!-- cards:end -->

More cards will be added. See [CONTRIBUTING.md](CONTRIBUTING.md) for how a card is added.

## Install

**Home Assistant 2026.11 or newer (Marketplace)**

1. Open **Settings → Marketplace** and accept the community-content warning.
2. Select **Add from link** (upper right), enter `TGergely/ha_cards` under **GitHub link** and select **Add**. If asked for the type, choose **Dashboard**.
3. Open **HA Cards** in the list and select **Install**.
4. Reload your browser tab. The Marketplace has added the dashboard resource itself, so the cards are ready in the card picker.

**Older versions (HACS)**: in HACS use **three dots → Custom repositories**, add `https://github.com/TGergely/ha_cards` as type **Dashboard**, download it and reload your browser tab.

**YAML dashboards:** if you manage dashboard resources in YAML, the Marketplace cannot add the resource. Add it yourself:

```yaml
resources:
  - url: /local/community/ha_cards/ha_cards.js
    type: module
```

**Coming from version 0.3 or older:** those versions were an integration. Remove the **HA Cards** integration in **Settings → Devices & services** and uninstall it in the Marketplace (or HACS) first, then install it again as above.

## Languages

Cards are in English. Each card has a `language` option (for example `language: sk`); without it the card follows your Home Assistant language. Available: English, Slovak (`sk`), Hungarian (`hu`). A missing language falls back to English. To add yours, see [CONTRIBUTING.md](CONTRIBUTING.md#adding-a-language).

## Updating

Update in the Marketplace (or HACS) and reload the browser tab. No restart is needed. If the old version stays, do a hard refresh (Ctrl+F5).

<!-- ha-marketplace:exclude-start -->
## Project layout

```
src/cards/            one file per card
src/shared/           helpers shared by all cards (charts, history dialog, translations loader)
src/translations/     one JSON file per language
dist/ha_cards.js      all cards in one file, built by scripts/build.py (this is what gets installed)
docs/cards/           one doc page per card
cards.json            card index (the README card menu is generated from it)
```
<!-- ha-marketplace:exclude-end -->

## License

MIT
