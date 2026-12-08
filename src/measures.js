// -----------------------------------------------------------------------------
// Weenat measures: catalog and parsing.
//
// Each entry of MEASURES becomes one feature of a plot device. `key` is the
// feature key (part of the external id: never rename it), `code` the Weenat
// measure code read in the API answer. The rainfall features are computed:
// Weenat reports the rain of each measure period (`RR`), summed here over the
// last hour and the last 24 hours, whatever the period of the station.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

const HOUR = 3600;
const DAY = 24 * HOUR;

const temperature = (key, code, name) => ({
  key,
  code,
  name,
  category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
  type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
  unit: DEVICE_FEATURE_UNITS.CELSIUS,
  min: -40,
  max: 60,
});

const rainfall = (key, window, name, max) => ({
  key,
  code: 'RR',
  window,
  name,
  category: DEVICE_FEATURE_CATEGORIES.PRECIPITATION_SENSOR,
  type: DEVICE_FEATURE_TYPES.PRECIPITATION_SENSOR.DECIMAL,
  unit: DEVICE_FEATURE_UNITS.MM,
  min: 0,
  max,
});

const wind = (key, code, name) => ({
  key,
  code,
  name,
  category: DEVICE_FEATURE_CATEGORIES.SPEED_SENSOR,
  type: DEVICE_FEATURE_TYPES.SPEED_SENSOR.DECIMAL,
  unit: DEVICE_FEATURE_UNITS.KILOMETER_PER_HOUR,
  min: 0,
  max: 250,
});

export const MEASURES = [
  temperature('temperature', 'T', 'Temperature'),
  {
    key: 'humidity',
    code: 'U',
    name: 'Humidity',
    category: DEVICE_FEATURE_CATEGORIES.HUMIDITY_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.PERCENT,
    min: 0,
    max: 100,
  },
  rainfall('rainfall_1h', HOUR, 'Rainfall (last hour)', 200),
  rainfall('rainfall_24h', DAY, 'Rainfall (last 24 hours)', 500),
  wind('wind_speed', 'FF', 'Wind speed'),
  wind('wind_gust', 'FXY', 'Wind gust'),
  temperature('dew_point', 'T_DEW', 'Dew point'),
  temperature('wet_temperature', 'T_WET', 'Wet-bulb temperature'),
  temperature('soil_temperature', 'T_SOIL', 'Soil temperature'),
  {
    // Gladys has no W/m² unit: the unit is in the name.
    key: 'solar_radiation',
    code: 'SSI',
    name: 'Solar radiation (W/m²)',
    category: DEVICE_FEATURE_CATEGORIES.LIGHT_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    min: 0,
    max: 2000,
  },
  {
    key: 'leaf_wetness',
    code: 'LW_D',
    name: 'Leaf wetness duration',
    category: DEVICE_FEATURE_CATEGORIES.DURATION,
    type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    unit: DEVICE_FEATURE_UNITS.MINUTES,
    min: 0,
    max: 1440,
  },
];

// Published when nothing tells which sensors a plot carries (first start with
// the API down): the measures every Weenat weather station reports.
export const DEFAULT_MEASURE_KEYS = ['temperature', 'humidity', 'rainfall_1h', 'rainfall_24h'];

export const MEASURE_BY_KEY = new Map(MEASURES.map((measure) => [measure.key, measure]));

/** Window to request so every computed feature can be filled (seconds). */
export const MEASURES_WINDOW_SECONDS = DAY + HOUR;

// A timestamp key may come in seconds (documented) or milliseconds.
function parseTimestamp(key) {
  if (/^\d+$/.test(key)) {
    const value = Number(key);
    return value > 1e12 ? Math.floor(value / 1000) : value;
  }
  const parsed = Date.parse(key);
  return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
}

/**
 * Turn the raw API answer into a list of `{ timestamp, values }` sorted by
 * time, `timestamp` in UNIX seconds, `values` the finite numbers only.
 */
export function parseMeasures(raw) {
  const entries = [];
  for (const [key, values] of Object.entries(raw ?? {})) {
    const timestamp = parseTimestamp(key);
    if (timestamp === null || !values || typeof values !== 'object') {
      continue;
    }
    const numbers = {};
    for (const [code, value] of Object.entries(values)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        numbers[code] = value;
      }
    }
    if (Object.keys(numbers).length > 0) {
      entries.push({ timestamp, values: numbers });
    }
  }
  return entries.sort((a, b) => a.timestamp - b.timestamp);
}

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * Summarize a parsed series: the latest value of every measure, the rainfall
 * sums and the temperature curve of the last 24 hours.
 *
 * @returns {{ measuredAt: number|null, values: Record<string, number>, temperatureCurve: Array<{ t: string, v: number }> }}
 *   `measuredAt` in milliseconds (null without any measure), `values` keyed
 *   by MEASURES key, only the measures the station reported.
 */
export function summarize(series) {
  if (series.length === 0) {
    return { measuredAt: null, values: {}, temperatureCurve: [] };
  }
  const latest = series[series.length - 1].timestamp;
  const values = {};
  for (const measure of MEASURES) {
    if (measure.window) {
      const window = series.filter(
        (entry) => entry.timestamp > latest - measure.window && measure.code in entry.values,
      );
      if (window.length > 0) {
        values[measure.key] = round(
          window.reduce((sum, entry) => sum + entry.values[measure.code], 0),
        );
      }
      continue;
    }
    // Latest value reported for this code (a sensor may skip a period).
    for (let i = series.length - 1; i >= 0; i -= 1) {
      if (measure.code in series[i].values) {
        values[measure.key] = round(series[i].values[measure.code]);
        break;
      }
    }
  }
  const temperatureCurve = series
    .filter((entry) => entry.timestamp > latest - DAY && 'T' in entry.values)
    .map((entry) => ({ t: new Date(entry.timestamp * 1000).toISOString(), v: entry.values.T }));
  return { measuredAt: latest * 1000, values, temperatureCurve };
}
