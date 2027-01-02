# Appliance cycles card (`custom:appliance-cycles-card`)

For appliances on a smart plug that stays switched on. The card does not read the plug's switch: it reads the **power** in watts. While the power is above a threshold the appliance is running. When the power has been back at (almost) 0 W for a while, the program has finished. The card shows when the current run started, when the last run finished, how long it lasted and how much energy it used.

![Dark and light theme](../images/appliance-cycles-card.png)

Add the card from the card picker and set it up in the **visual editor** (add, remove and reorder devices there), or use YAML:

```yaml
type: custom:appliance-cycles-card
title: Appliances
threshold_w: 5
idle_minutes: 10
devices:
  - power_entity: sensor.dishwasher_power
    name: Dishwasher
    icon: mdi:dishwasher
    idle_minutes: 20      # only for this device
  - sensor.washer_power   # short form: only the power sensor
```

## Card options

| Option | Required | Description |
|---|---|---|
| `devices` | yes | List of devices, see below |
| `title` | no | Card title (default "Appliances" in the card language) |
| `show_title` | no | `false` hides the title (default `true`). The running badge stays |
| `threshold_w` | no | Power in watts above which the device counts as running (default `5`) |
| `idle_minutes` | no | The device counts as finished after its power has stayed below the threshold this many minutes (default `10`). Shorter pauses, for example between the phases of a dishwasher program, stay in the same run |
| `history_hours` | no | How far back the card looks for the last run (default `72`, at most `720`) |
| `tap_action` | no | `history` (default): tap a device to open its run history. `more-info`: open the normal Home Assistant dialog. `none`: do nothing |
| `language` | no | Card language (`en`, `sk`, `hu`). Default: your Home Assistant language; English if not available |
| `size` | no | Maximum width in pixels (default: full width) |

## Device options

| Option | Required | Description |
|---|---|---|
| `power_entity` | yes | Sensor with the power in W (for example a smart plug's power sensor) |
| `name` | no | Name of the device (default: the sensor name without "power") |
| `icon` | no | Any `mdi:` icon (default: the icon of the sensor, otherwise a plug icon) |
| `threshold_w` | no | Running above this power, only for this device (default: `threshold_w` of the card) |
| `idle_minutes` | no | Finished after this many minutes, only for this device (default: `idle_minutes` of the card) |

## What the lines mean

- **Running since 14:20 · 1 h 05 min**: the power is above the threshold now. Green.
- **Paused since 14:50**: the power dropped below the threshold less than `idle_minutes` ago. Amber. The run is not finished yet.
- **Finished 21:02 · 52 min**: the last run ended at 21:02 and lasted 52 minutes. Grey.
- **No run in the last 72 h**: no run was found in the history window.
- **Last run: 20:10 – 21:02 · 52 min**: shown under a running or paused device, so the run before is still visible.
- The **Wh / kWh** value at the end of a line is the energy of that run (so far, while it is running or paused). It is calculated from the power history, so it is as accurate as the sensor's update rate.
- The number on the right is the current power.

## Run history

![Run history dialog](../images/appliance-cycles-card-history.png)

Tap a device to see all its runs of the last **24 hours**, **7 days** or **30 days**: start, finish, length and energy, with the number of runs, the total energy and the averages above. Tap a run in the list to see its power curve; hover or touch the curve for exact values. The averages use finished runs only.

Home Assistant keeps detailed history for 10 days by default. To see older runs, raise `purge_keep_days` of the [recorder](https://www.home-assistant.io/integrations/recorder/). When there is less history than the chosen period, the dialog says where it starts. A finished run that had already started before the first reading is left out.

## How a run is detected

1. The card reads the state history of each power sensor for the last `history_hours`.
2. A run starts when the power rises above `threshold_w`.
3. It ends when the power has stayed at or below `threshold_w` for `idle_minutes`.
4. Blips are ignored: runs shorter than one minute or with less than 1 Wh, for example a drain pump that starts again after the program.
5. While the sensor is unavailable, its power counts as 0 W.

The full history is loaded once. After that the card loads only the new readings, every minute and at once when a device crosses the threshold. The durations on the screen update every 30 seconds.

## Notes

- Use a power sensor that reports regularly. A plug that reports only when the power changes still works, because the card reads the history of state changes.
- A run that started before `history_hours` ago shows the start of the window as its start time.
- If an appliance idles above the threshold (for example a standby light of 6 W), raise `threshold_w` of that device above that value.
- Available languages: English, Slovak, Hungarian. See [Adding a language](../../CONTRIBUTING.md#adding-a-language).
