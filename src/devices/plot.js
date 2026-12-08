// -----------------------------------------------------------------------------
// Device type: WEENAT PLOT
//
// Weenat organizes its data by plot (a field, an orchard, a vineyard block):
// the sensors installed on a plot report their measures to it. One plot is
// one Gladys device, its measures read-only sensor features.
//
// External ids: `gladys.externalIds('plot', <Weenat plot id>)`. The plot id is
// the numeric id Weenat gives the plot, stable for its whole life; the plot
// name is a label the user can change in the Weenat app, never part of an id.
// -----------------------------------------------------------------------------

import { MEASURES, MEASURE_BY_KEY } from '../measures.js';

export const DEVICE_TYPE = 'plot';

export function plotIds(gladys, plotId) {
  return gladys.externalIds(DEVICE_TYPE, String(plotId));
}

export function plotExternalId(gladys, plotId) {
  return plotIds(gladys, plotId).device;
}

/**
 * Discovery payload of a plot.
 * @param {object} gladys SDK client
 * @param {{ id: string, name: string }} plot
 * @param {Iterable<string>} measureKeys MEASURES keys the plot reports
 */
export function buildPlotDevice(gladys, plot, measureKeys) {
  const ids = plotIds(gladys, plot.id);
  const keys = new Set(measureKeys);
  return {
    name: `Weenat ${plot.name}`,
    external_id: ids.device,
    // Refreshed by the integration's own timer (src/service.js), at the
    // interval of the config: no Gladys polling.
    should_poll: false,
    features: MEASURES.filter((measure) => keys.has(measure.key)).map((measure) => ({
      name: measure.name,
      external_id: ids.feature(measure.key),
      category: measure.category,
      type: measure.type,
      ...(measure.unit ? { unit: measure.unit } : {}),
      min: measure.min,
      max: measure.max,
      read_only: true,
      has_feedback: false,
      keep_history: true,
    })),
  };
}

/**
 * States of a plot, in the publishStates format, from a summary
 * (src/measures.js `summarize`). Only the measures of `measureKeys` are
 * published: a feature the device does not have would be dropped by Gladys.
 */
export function plotStates(gladys, plotId, summary, measureKeys) {
  const ids = plotIds(gladys, plotId);
  const keys = new Set(measureKeys);
  return Object.entries(summary.values)
    .filter(([key]) => keys.has(key) && MEASURE_BY_KEY.has(key))
    .map(([key, value]) => ({ device_feature_external_id: ids.feature(key), state: value }));
}

/**
 * MEASURES keys of a device already created in Gladys, read from its
 * features: a feature the user created is never dropped from a later
 * publication, even when its sensor is silent for a day.
 */
export function createdMeasureKeys(device) {
  const keys = [];
  for (const feature of device?.features ?? []) {
    const key = String(feature.external_id ?? '')
      .split(':')
      .pop();
    if (MEASURE_BY_KEY.has(key)) {
      keys.push(key);
    }
  }
  return keys;
}
