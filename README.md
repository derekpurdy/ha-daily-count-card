# Daily Count Card

<!-- ha-marketplace:exclude-start -->
[![Add to Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=derekpurdy&repository=ha-daily-count-card&category=plugin)
<!-- ha-marketplace:exclude-end -->

A lightweight Home Assistant dashboard card that lays out daily totals horizontally, with each value above its day label. It shows today and the previous six days by default; choose a range from 1 to 31 days in the visual editor. The card reads the entity's recorded history, so Recorder must retain states for the days you want to display.

## Screenshots

Example counter values are shown in these card previews.

### Last 7 days

![Daily Count Card showing seven daily totals in a horizontal row, with weekday labels below](https://raw.githubusercontent.com/derekpurdy/ha-daily-count-card/main/screenshots/daily-count-7-days.png)

### Last 14 days

![Daily Count Card showing fourteen daily totals in a horizontal row, with dates below](https://raw.githubusercontent.com/derekpurdy/ha-daily-count-card/main/screenshots/daily-count-14-days.png)

<!-- ha-marketplace:exclude-start -->
## Installation

### HACS

1. Select **Add to Home Assistant** above to open this card in the Home Assistant Marketplace.
2. If prompted, add the repository to HACS, then install **Daily Count Card** from the **Frontend** category.
3. If HACS does not add the dashboard resource automatically, add `/hacsfiles/ha-daily-count-card/ha-daily-count-card.js` as a resource with type **JavaScript module**.
4. Hard-refresh the browser after installing or updating the card.

### Manual

1. Copy `ha-daily-count-card.js` into your Home Assistant `config/www` directory.
2. In **Settings → Dashboards → Resources**, add `/local/ha-daily-count-card.js` with type **JavaScript module**.
3. Hard-refresh the browser after adding or updating the resource.
<!-- ha-marketplace:exclude-end -->

## Add the card to a dashboard

1. Open a dashboard, select **Edit dashboard**, then **Add card**.
2. Find **Daily Count Card** and select a daily total sensor or counter.
3. Choose how many days to display and optionally set a title.
4. Save the card.

You can also configure it in YAML:

```yaml
type: custom:daily-count-card
entity: sensor.daily_total
days: 7
title: Daily total
```

| Option | Required | Default | Description |
| --- | --- | --- | --- |
| `entity` | Yes | — | Numeric `sensor` or `counter` entity that increases during the day and resets daily. |
| `days` | No | `7` | Calendar days to show, from 1 to 31. Today is included. |
| `title` | No | Entity name | Optional heading above the current value. |

> [!NOTE]
> The card reads the highest numeric state recorded on each day. This suits a daily counter that increases until it resets; it is not intended for counters that decrease during the day. Days without a numeric recorded state show a dash; the card does not infer or carry values forward.

Each day is a column. The total is shown above its weekday label, and today is highlighted with the active theme color. Longer ranges use date labels and can scroll horizontally on narrow cards.

If you do not already have a daily total entity, create a daily-cycle Utility Meter helper from a cumulative source, then select that helper as the card entity.

## Troubleshooting

- **Current value appears, but prior days show dashes:** hard-refresh after updating the card. If it says no prior-day history was found, open Home Assistant's History panel and check the same entity. If past states are missing there too, check Recorder retention and entity exclusions; the card cannot display states Recorder did not save.
- **Some days show dashes:** the entity has no numeric state recorded on those dates. Check its history in Home Assistant.
- **History unavailable:** check that Recorder is enabled and that your user can read the entity's history. The card displays history errors instead of hiding them.
- **Entity picker is empty:** confirm that a sensor or counter entity exists, then reload the dashboard if you just created it. The selected entity also needs Recorder history for historical rows.

## Development

The card has no build step or runtime dependencies. Check JavaScript syntax with:

```sh
node --check ha-daily-count-card.js
```
