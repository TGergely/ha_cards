![Both, cold only, hot only](../images/example-modes.png)

# Water meter duo card (`custom:water-meter-duo-card`)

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
| `cold_title` / `hot_title` | no | Names on the card (default "Cold water" / "Hot water") |
| `cold_unit` / `hot_unit` | no | `m³` or `L`, only if the sensor has no unit |
| `show` | no | `both` (default), `cold` or `hot`: which meter the card shows. With one meter the ring is one colour (blue for cold, red for hot) |
| `tap_to_switch` | no | `true`: tap the card to cycle both → cold → hot |
| `language` | no | Language of "5 min ago" and the date (`sk`, `hu`, `en`, `de` ...). Default: your Home Assistant language |
| `size` | no | Maximum width in pixels (default 320) |

- The time is always shown in 24-hour format.
- The drums roll like an odometer: a drum creeps forward while the drum below passes 9.
- The titles are not translated. Set `cold_title` and `hot_title` in your language.
