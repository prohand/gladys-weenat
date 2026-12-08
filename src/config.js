// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it
// (`gladys.getConfig()`) and notifies every change (`gladys.onConfigUpdated()`).
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined` or with numbers typed as
// strings in a form.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  email: '',
  password: '',
  // Seconds between two reads of the Weenat cloud. The stations send their
  // measures every 15 minutes to one hour: polling faster only costs requests.
  poll_frequency: 900,
  // Temperature (°C) at or below which the frost alert starts.
  frost_threshold: 0,
  // Hours without a new measure before a station is reported offline.
  offline_after_hours: 6,
};

// Bounds of the numeric fields, mirroring the manifest `min`/`max`: a value
// outside them (typed through the API, or an older config) is clamped.
const BOUNDS = {
  poll_frequency: [300, 3600],
  frost_threshold: [-10, 10],
  offline_after_hours: [1, 72],
};

function toNumber(key, raw) {
  const value = Number(raw ?? DEFAULT_CONFIG[key]);
  if (!Number.isFinite(value)) {
    return DEFAULT_CONFIG[key];
  }
  const [min, max] = BOUNDS[key];
  return Math.min(max, Math.max(min, value));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    email: typeof raw.email === 'string' ? raw.email.trim() : DEFAULT_CONFIG.email,
    password: typeof raw.password === 'string' ? raw.password : DEFAULT_CONFIG.password,
    poll_frequency: toNumber('poll_frequency', raw.poll_frequency),
    frost_threshold: toNumber('frost_threshold', raw.frost_threshold),
    offline_after_hours: toNumber('offline_after_hours', raw.offline_after_hours),
  };
}

/** True when the Weenat account credentials are filled in. */
export function hasCredentials(config) {
  return config.email.length > 0 && config.password.length > 0;
}
