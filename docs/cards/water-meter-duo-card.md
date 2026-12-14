# Water meter duo card (`custom:water-meter-duo-card`)

![Both, cold only, hot only](../images/example-modes.png)

Add the card from the card picker and set it up in the **visual editor**, or use YAML:

```yaml
type: custom:water-meter-duo-card
cold_entity: sensor.cold_water_total
hot_entity: sensor.hot_water_total
hot_last_seen_entity: sensor.hot_water_last_seen
```

| Option | Required | Description |
|---|---|---|
| `cold_entity` | yes | Total of the cold water meter, in m³ or L |
| `hot_entity` | yes | Total of the hot water meter, in m³ or L |
| `cold_last_seen_entity` | no | Timestamp sensor of the last reading, shown as `14:32 (5 min ago)` |
| `hot_last_seen_entity` | no | The same for hot water |
| `cold_title` / `hot_title` | no | Names on the card. Default: "Cold water" / "Hot water" in the card language |
| `cold_unit` / `hot_unit` | no | `m³` or `L`, only if the sensor has no unit |
| `show` | no | `both` (default), `cold` or `hot`: which meter the card shows. With one meter the ring is one colour (blue for cold, red for hot) |
| `tap_action` | no | `history` (default): tap a meter to open its usage chart. `none`: no history dialog |
| `tap_to_switch` | no | `true`: tap the card outside the meters to cycle both → cold → hot |
| `language` | no | Card language: texts, "5 min ago" and the date (`en`, `sk`, `hu`). Default: your Home Assistant language; English if the language is not available yet |
| `size` | no | Maximum width in pixels (default 320) |

- The time is always shown in 24-hour format.
- The drums roll like an odometer: a drum creeps forward while the drum below passes 9.
- Available languages: English, Slovak, Hungarian. See [Adding a language](../../CONTRIBUTING.md#adding-a-language).

## History chart

Tap a meter to open a dialog with the usage as bars: per hour (**Day**), per day (**Week**, **Month**) or per month (**Year**). The tapped meter is shown first; the other one can be switched on with the chips above the chart. Hover or touch a bar for the exact value. Above the chart: total per meter, average and highest per hour / day / month. **Open in Home Assistant** opens the normal Home Assistant dialog.

![History dialog](../images/water-meter-duo-card-history.png)

The usage comes from the long-term statistics of the sensor (it needs `state_class: total_increasing`). A sensor without statistics falls back to its state history, which only reaches back as far as the recorder keeps history.
