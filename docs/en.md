# Weenat

The [Weenat](https://weenat.com) agro-weather stations in Gladys: temperature, humidity, rain, wind, dew point, solar radiation, leaf wetness and soil temperature of your plots, with frost, rain and offline-station alerts.

The integration reads the Weenat cloud (the online service behind the Weenat app). The stations have no local access: they send their measures to Weenat over the cellular network.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Weenat** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

In the **Configuration** tab of the integration:

- **E-mail** and **Password**: those of your Weenat account (the app, or [app.weenat.com](https://app.weenat.com)). The password stays in Gladys and is never written in the logs.
- **Refresh interval**: how often Weenat is read, 900 seconds (15 minutes) by default. The stations send their measures every 15 to 60 minutes: reading faster brings nothing.
- **Frost alert threshold**: the frost alert starts when the temperature of a plot falls to this value (0 °C by default) and ends half a degree above it.
- **Offline after**: a station without a new measure for this many hours (6 by default) is reported offline.

Save: the integration connects and shows its status. The **Test the connection** button tells how many plots were found, or why it failed (credentials refused, Weenat unreachable).

## Devices

Each **plot** of your Weenat account becomes a "Weenat _plot name_" device in the **Discovery** tab. Add the ones you need. A plot without any sensor is not offered.

A device only has the measures its sensors actually send:

| Measure                 | Weenat code | Unit    |
| ----------------------- | ----------- | ------- |
| Temperature             | `T`         | °C      |
| Humidity                | `U`         | %       |
| Rainfall, last hour     | `RR`        | mm      |
| Rainfall, last 24 hours | `RR`        | mm      |
| Wind speed              | `FF`        | km/h    |
| Wind gust               | `FXY`       | km/h    |
| Dew point               | `T_DEW`     | °C      |
| Wet-bulb temperature    | `T_WET`     | °C      |
| Soil temperature        | `T_SOIL`    | °C      |
| Solar radiation         | `SSI`       | W/m²    |
| Leaf wetness duration   | `LW_D`      | minutes |

If you add a sensor to a plot, run a new search in **Discovery** and click **Update**.

## Scenes and dashboards

### Triggers

Each one can be limited to one plot:

- **New Weenat measure**: a plot received a new measure. Variables: plot, temperature, humidity, rain of the last hour and of 24 hours, wind, measure time.
- **Frost alert**: the temperature fell to the frost threshold (**Started**), or rose half a degree above it again (**Ended**). Variables: plot, alert, temperature, threshold.
- **Rain started or stopped**: rain fell over the last hour after a dry hour (**Started**), or the rain stopped (**Stopped**). Variables: plot, status, rain of the last hour.
- **Station offline or back online**: no measure for the configured delay (**Offline**), or measures came back (**Online**). Variables: plot, status, last measure time.

Each event is fired once per change: a lasting frost does not repeat its alert, and restarting the integration during a frost does not fire it again.

### Actions

- **Refresh Weenat**: reads the latest measures of every plot now. Outputs: plots read, plots with a new measure. The triggers this read reveals are fired at the next refresh, so a scene can never loop.
- **Read the measures of a plot**: makes the temperature, humidity, rain (1 h and 24 h), wind, measure time and station status available to the next actions (for a message, a condition…).

### Widget

The **Weenat plot** widget shows, for the chosen plot (or the first one of the account): temperature, humidity, rain over 24 hours and wind, the temperature curve of the last 24 hours, the age of the last measure, the station and frost status, and a **Refresh** button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-weenat/issues).
