# UPS card (`custom:ups-card`)

Battery charge of a UPS on a gauge ring, with status, remaining runtime, load and input voltage. Works with any UPS sensors, for example from the NUT or apcupsd integration. Only `battery_entity` is required.

![Dark and light theme](../images/ups-card-themes.png)

```yaml
type: custom:ups-card
battery_entity: sensor.ups_battery_charge
status_entity: sensor.ups_status
runtime_entity: sensor.ups_battery_runtime
load_entity: sensor.ups_load
input_voltage_entity: sensor.ups_input_voltage
```

![Online, on battery, low battery](../images/ups-card.png)

| Option | Required | Description |
|---|---|---|
| `battery_entity` | yes | Battery charge in percent. Drives the gauge ring and the big number |
| `status_entity` | no | UPS status text. Understands NUT (`OL`, `OB`, `LB`, `CHRG`, `RB`, `BYPASS`, `OVER`, also combined like `OL CHRG`), apcupsd (`ONLINE`, `ONBATT`) and names like "On Battery" |
| `runtime_entity` | no | Remaining runtime (seconds, minutes or hours, taken from the sensor unit) |
| `load_entity` | no | UPS load in percent. Adds a blue inner ring |
| `input_voltage_entity` | no | Input voltage in V |
| `runtime_unit` | no | `s`, `min` or `h`, only if the runtime sensor has no unit (default `min`) |
| `title` | no | Label above the number (default "Battery" in the card language) |
| `language` | no | Card language (`en`, `sk`, `hu`). Default: your Home Assistant language; English if not available |
| `size` | no | Maximum width in pixels (default 320) |

- The ring is green above 50 %, amber below 50 % and red below 20 %. On battery the ring turns amber, on low battery or a battery that needs replacing it turns red.
- A status the card does not recognise is shown as the text of the sensor.
- A configured entity that does not exist is shown in red under the number.
- Available languages: English, Slovak, Hungarian. See [Adding a language](../../CONTRIBUTING.md#adding-a-language).
