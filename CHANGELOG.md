# Changelog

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
