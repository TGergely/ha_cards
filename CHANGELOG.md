# Changelog

## 0.5.5
- `appliance-cycles-card`: runs that use less than 1 Wh are ignored, for example a drain pump that starts for a minute after the program. They no longer appear as cycles or lower the averages.

## 0.5.4
- `appliance-cycles-card`: `threshold_w` and `idle_minutes` can now be set for each device, also in the visual editor. Without them the device uses the values of the card.
- `appliance-cycles-card`: lighter loading. The full power history is loaded once, after that only the new readings. A failed update no longer replaces the card with an error message.

## 0.5.3
- `appliance-cycles-card`: tap an appliance to open its run history (24 hours, 7 days or 30 days): every run with start, finish, length and energy, the totals and averages, and the power curve of the selected run. New option `tap_action`: `history` (default), `more-info` or `none`.
- `appliance-cycles-card`: a plug that is unavailable now counts as 0 W. Before, its last reading kept counting until the plug came back.

## 0.5.2
- New option `show_title: false` for `battery-devices-card` and `ups-card` hides the title (toggle "Show title" in the visual editor).
- New card: `appliance-cycles-card`. For appliances on a smart plug: shows whether the appliance is running, when the current run started, and when the last run finished, how long it lasted and how much energy it used. A run starts when the power rises above `threshold_w` (default 5 W) and ends after `idle_minutes` below it (default 10), so short pauses inside a program stay in one run. Read from the power history, so it survives a reload.

## 0.5.1
- Fix: card styles leaked into other cards on the same dashboard (for example the "last seen" line of the water card was no longer centred when a battery card was present). Every card's CSS is now scoped to its own element.

## 0.5.0
- New card: `battery-devices-card`, a list of battery powered devices with a custom icon, battery level, link quality and last seen for each device. Tap a device for a history chart (battery and link quality, 7 / 30 / 90 days, other devices switchable). Sorting, low battery count, stale device warning, visual editor with an add / remove / reorder device list.
- The shared editor (`src/shared/editor.js`) can now show a list of items, one collapsible form per item.

## 0.4.2
- Live preview in the Home Assistant card picker ('By card' tab). The preview uses your real water / UPS sensors when it finds them, otherwise sample values (`demo: true`, removed as soon as you pick an entity).

## 0.4.1
- Visual editor for `water-meter-duo-card` and `ups-card` (entity pickers, dropdowns, language). The shared editor code is in `src/shared/editor.js`.

## 0.4.0
- HA Cards is now a **dashboard** repository instead of an integration: no restart, no setup step, the Marketplace adds the dashboard resource itself. The cards are built into one file, `dist/ha_cards.js` (`python scripts/build.py`).
- The Python integration was removed. If you installed an earlier version, uninstall it first and install HA Cards again as a dashboard (see README).
- Cards and options are unchanged.

## 0.3.0
- History dialog (tap a value): usage bars per hour / day / month for `water-meter-duo-card`, battery / load / runtime lines with outages for `ups-card`. Option `tap_action: none` turns it off.
- Shared chart and dialog code in `frontend/shared/` for future cards.

## 0.2.0
- New card: `ups-card` (battery gauge, status, runtime, load, input voltage).

## 0.1.0
- First release: HA Cards, a pack of Lovelace cards (integration domain `ha_cards`).
- Cards: `water-meter-duo-card`.
