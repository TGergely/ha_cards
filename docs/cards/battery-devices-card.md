# Battery devices card (`custom:battery-devices-card`)

All your battery powered devices in one list. Every device has its own **icon**, **battery level**, **link quality** (signal bars) and **last seen**. Works with any battery sensors, for example from Zigbee2MQTT, ZHA, Z-Wave, Matter or Thread.

![Dark and light theme](../images/battery-devices-card.png)

Add the card from the card picker and set it up in the **visual editor** (add, remove and reorder devices there), or use YAML:

```yaml
type: custom:battery-devices-card
title: Batteries
sort: battery
devices:
  - battery_entity: sensor.front_door_battery
    name: Front door
    icon: mdi:door
    link_quality_entity: sensor.front_door_linkquality
    last_seen_entity: sensor.front_door_last_seen
  - battery_entity: sensor.hallway_motion_battery
    icon: mdi:motion-sensor
    link_quality_entity: sensor.hallway_motion_linkquality
  - sensor.tv_remote_battery   # short form: only the battery sensor
```

## Card options

| Option | Required | Description |
|---|---|---|
| `devices` | yes | List of devices, see below |
| `title` | no | Card title (default "Batteries" in the card language) |
| `show_title` | no | `false` hides the title (default `true`). The low battery badge stays |
| `sort` | no | `config` (default, as listed), `battery` (lowest first), `name`, `last_seen` (longest unseen first) |
| `low_threshold` | no | Percent. Red below this value, amber below twice this value (default 20) |
| `stale_hours` | no | A device not seen for longer than this is shown in amber. `0` turns it off (default 24) |
| `show_link_quality` | no | Show the signal bars. Set `false` to hide them on every device (default `true`). A device without `link_quality_entity` never shows bars |
| `show_last_seen` | no | Show the last seen line (default `true`) |
| `tap_action` | no | `history` (default): tap a device to open its history chart. `more-info`: open the normal Home Assistant dialog. `none`: do nothing |
| `language` | no | Card language (`en`, `sk`, `hu`). Default: your Home Assistant language; English if not available |
| `size` | no | Maximum width in pixels (default: full width) |

## Device options

| Option | Required | Description |
|---|---|---|
| `battery_entity` | yes | Battery level in percent. A `binary_sensor` with device class battery also works (`on` = low) |
| `name` | no | Name of the device (default: the sensor name without "battery") |
| `icon` | no | Any `mdi:` icon (default: the icon of the sensor, otherwise a battery icon that follows the level) |
| `link_quality_entity` | no | Link quality sensor. Understands LQI (0-255, for example Zigbee2MQTT `linkquality`), RSSI in dBm and percent |
| `last_seen_entity` | no | Sensor with a timestamp, for example the Zigbee2MQTT `last_seen` sensor. Default: the last update of the battery sensor |

- Signal bars: 4 bars from 75 %, 3 from 50 %, 2 from 25 %, 1 above 0. RSSI is mapped from -100 dBm (nothing) to -50 dBm (full). Hover the bars to see the raw value.
- The icon circle, the percentage and the bar share one colour: green, amber or red.
- The header shows how many devices are below `low_threshold`.
- A device with an unavailable battery sensor is shown in grey, a sensor that does not exist is shown in red.
- Available languages: English, Slovak, Hungarian. See [Adding a language](../../CONTRIBUTING.md#adding-a-language).

## History chart

![History dialog](../images/battery-devices-card-history.png)

Tap a device to open a dialog with its battery level and link quality (in percent) over **7 days**, **30 days** or **90 days**. Hover or touch the chart for exact values. The other devices are in the legend, switch their battery lines on to compare. **Open in Home Assistant** opens the normal Home Assistant dialog. 7 and 30 days use hourly, 90 days daily long-term statistics when the sensors have them.
