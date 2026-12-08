// -----------------------------------------------------------------------------
// Scene triggers: what HAPPENS on a plot.
//
// The values themselves (temperature, rain...) are device features: a scene
// can already compare them. The triggers below are TRANSITIONS, detected once
// per change and never repeated while the situation lasts:
//   - new_measurement        a station sent a newer measure;
//   - frost_alert            the temperature crossed the frost threshold of
//                            the config (started), then rose again (ended);
//   - rain_status_changed    rain started / stopped over the last hour;
//   - station_status_changed no measure for `offline_after_hours` (offline),
//                            then measures again (online).
//
// The first evaluation of a plot only records the situation: restarting the
// container in the middle of a frost does not fire a second alert.
// -----------------------------------------------------------------------------

export const SCENE_TRIGGERS = {
  NEW_MEASUREMENT: 'new_measurement',
  FROST_ALERT: 'frost_alert',
  RAIN_STATUS_CHANGED: 'rain_status_changed',
  STATION_STATUS_CHANGED: 'station_status_changed',
};

export const SCENE_TRIGGER_KEYS = Object.values(SCENE_TRIGGERS);

// The frost alert ends only half a degree above the threshold: a temperature
// hovering around it does not fire a burst of alerts.
export const FROST_HYSTERESIS = 0.5;

const valueOrNull = (value) => (Number.isFinite(value) ? value : null);

function isFrost(temperature, threshold, wasFrost) {
  if (!Number.isFinite(temperature)) {
    return wasFrost ?? null;
  }
  return wasFrost ? temperature <= threshold + FROST_HYSTERESIS : temperature <= threshold;
}

function isRaining(rainfall, wasRaining) {
  if (!Number.isFinite(rainfall)) {
    return wasRaining ?? null;
  }
  return rainfall > 0;
}

/**
 * Evaluate a plot after a refresh.
 *
 * @param {object|undefined} previous state returned by the previous call
 * @param {object} input
 * @param {string} input.device device external id
 * @param {string} input.plot plot name
 * @param {{ measuredAt: number|null, values: Record<string, number> }} input.summary
 * @param {number} input.now milliseconds
 * @param {{ frost_threshold: number, offline_after_hours: number }} input.config
 * @returns {{ state: object, events: Array<{ key: string, data: object }> }}
 */
export function evaluatePlot(previous, { device, plot, summary, now, config }) {
  const { values, measuredAt } = summary;
  const state = {
    measuredAt,
    frost: isFrost(values.temperature, config.frost_threshold, previous?.frost),
    raining: isRaining(values.rainfall_1h, previous?.raining),
    online: measuredAt !== null && now - measuredAt <= config.offline_after_hours * 3600 * 1000,
  };
  if (!previous) {
    return { state, events: [] };
  }

  const base = {
    device,
    plot,
    measured_at: measuredAt === null ? null : new Date(measuredAt).toISOString(),
  };
  const events = [];
  if (measuredAt !== null && (previous.measuredAt === null || measuredAt > previous.measuredAt)) {
    events.push({
      key: SCENE_TRIGGERS.NEW_MEASUREMENT,
      data: {
        ...base,
        temperature: valueOrNull(values.temperature),
        humidity: valueOrNull(values.humidity),
        rainfall_1h: valueOrNull(values.rainfall_1h),
        rainfall_24h: valueOrNull(values.rainfall_24h),
        wind_speed: valueOrNull(values.wind_speed),
      },
    });
  }
  if (state.frost !== null && previous.frost !== null && state.frost !== previous.frost) {
    events.push({
      key: SCENE_TRIGGERS.FROST_ALERT,
      data: {
        ...base,
        status: state.frost ? 'started' : 'ended',
        temperature: valueOrNull(values.temperature),
        threshold: config.frost_threshold,
      },
    });
  }
  if (state.raining !== null && previous.raining !== null && state.raining !== previous.raining) {
    events.push({
      key: SCENE_TRIGGERS.RAIN_STATUS_CHANGED,
      data: {
        ...base,
        status: state.raining ? 'started' : 'stopped',
        rainfall_1h: valueOrNull(values.rainfall_1h),
      },
    });
  }
  if (state.online !== previous.online) {
    events.push({
      key: SCENE_TRIGGERS.STATION_STATUS_CHANGED,
      data: { ...base, status: state.online ? 'online' : 'offline' },
    });
  }
  return { state, events };
}
