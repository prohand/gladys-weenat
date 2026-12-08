// -----------------------------------------------------------------------------
// Weenat service: the single owner of the cloud session and of the plot cache.
//
// One refresh = the plot list + the last 25 hours of measures of every plot,
// then:
//   - the plot devices are (re)published when the list or the measures a plot
//     reports changed, or on demand (startup, scan);
//   - the latest values are published with `publishChangedStates` (only the
//     changed ones, plus an hourly heartbeat);
//   - the transitions of src/events.js fire their scene triggers;
//   - the application-level connection status follows the outcome.
//
// The refresh runs on its own timer, at the interval of the config: Weenat
// stations report every 15 to 60 minutes, far slower than the once-a-minute
// pace of the Gladys device polling.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { hasCredentials } from './config.js';
import {
  buildPlotDevice,
  createdMeasureKeys,
  plotExternalId,
  plotStates,
} from './devices/index.js';
import { evaluatePlot } from './events.js';
import {
  DEFAULT_MEASURE_KEYS,
  MEASURES,
  MEASURES_WINDOW_SECONDS,
  parseMeasures,
  summarize,
} from './measures.js';
import { MissingCredentialsError, connectionOkMessage, errorMessage } from './messages.js';
import { WeenatAuthError, WeenatClient } from './weenat.js';

const logger = createLogger({ name: 'weenat' });

// Re-send an unchanged value once an hour, so a stable value stays recently
// dated in Gladys.
const STATE_HEARTBEAT_MS = 60 * 60 * 1000;

const MEASURE_ORDER = MEASURES.map((measure) => measure.key);

export class WeenatService {
  /**
   * @param {object} gladys SDK client
   * @param {object} [options]
   * @param {(credentials: { email: string, password: string }) => WeenatClient} [options.createClient]
   * @param {() => number} [options.now] milliseconds
   * @param {() => void} [options.onChange] called when the displayed data changed
   */
  constructor(gladys, { createClient, now = Date.now, onChange = () => {} } = {}) {
    this.gladys = gladys;
    this.createClient = createClient ?? ((credentials) => new WeenatClient(credentials));
    this.now = now;
    this.onChange = onChange;
    this.config = null;
    this.client = null;
    // Weenat plot id -> { plot, measureKeys: Set, summary, eventState }
    this.plots = new Map();
    this.discoverySignature = null;
    this.connectionKey = null;
    this.pending = null;
    this.timer = null;
  }

  /**
   * Apply a (normalized) configuration. Returns true when the account changed:
   * the cache then starts over.
   */
  setConfig(config) {
    const accountChanged =
      !this.config ||
      this.config.email !== config.email ||
      this.config.password !== config.password;
    this.config = config;
    if (accountChanged) {
      this.client = null;
      this.plots.clear();
      this.discoverySignature = null;
    }
    return accountChanged;
  }

  getClient() {
    if (!this.config || !hasCredentials(this.config)) {
      throw new MissingCredentialsError();
    }
    if (!this.client) {
      this.client = this.createClient({ email: this.config.email, password: this.config.password });
    }
    return this.client;
  }

  /** Cached entry of a plot device, from its Gladys external id. */
  findPlot(deviceExternalId) {
    for (const entry of this.plots.values()) {
      if (plotExternalId(this.gladys, entry.plot.id) === deviceExternalId) {
        return entry;
      }
    }
    return undefined;
  }

  /** Cached plot entries, in the order of the Weenat plot list. */
  listPlots() {
    return [...this.plots.values()];
  }

  isOnline(entry) {
    const measuredAt = entry?.summary?.measuredAt ?? null;
    return (
      measuredAt !== null &&
      this.now() - measuredAt <= this.config.offline_after_hours * 3600 * 1000
    );
  }

  /**
   * Refresh every plot. Concurrent calls share the running refresh.
   * @param {object} [options]
   * @param {boolean} [options.publishDevices] publish the devices even unchanged
   * @param {boolean} [options.emitEvents] fire the scene triggers. False for a
   *   refresh asked by a scene action: an event fired as its consequence could
   *   loop through the scene. The transitions are then left to the next
   *   scheduled refresh, which compares against the last evaluated state.
   * @returns {Promise<{ plots: number, updated: number }>}
   */
  refresh(options = {}) {
    if (!this.pending) {
      this.pending = this.runRefresh(options).finally(() => {
        this.pending = null;
      });
    }
    return this.pending;
  }

  async runRefresh({ publishDevices = false, emitEvents = true }) {
    try {
      const client = this.getClient();
      await this.loadPlots(client);
      let updated = 0;
      let failure = null;
      let failed = 0;
      for (const entry of this.plots.values()) {
        const previousMeasuredAt = entry.summary?.measuredAt ?? null;
        try {
          await this.fetchPlot(client, entry);
        } catch (err) {
          if (err instanceof WeenatAuthError) {
            throw err;
          }
          // One plot the API cannot serve must not hide the others: it keeps
          // its previous values until the next refresh.
          logger.warn(`Measures of plot ${entry.plot.id} unavailable: ${err.message}`);
          failure = err;
          failed += 1;
          continue;
        }
        if (entry.summary.measuredAt !== null && entry.summary.measuredAt !== previousMeasuredAt) {
          updated += 1;
        }
      }
      if (failure && failed === this.plots.size) {
        throw failure;
      }
      await this.publishDevices(publishDevices);
      await this.publishStates();
      if (emitEvents) {
        await this.fireEvents();
      }
      await this.setStatus(true);
      if (updated > 0 || publishDevices) {
        this.onChange();
      }
      return { plots: this.plots.size, updated };
    } catch (err) {
      if (err instanceof WeenatAuthError) {
        // A refused password stays refused: log in again from scratch next time.
        this.client = null;
      }
      await this.setStatus(false, err);
      throw err;
    }
  }

  async loadPlots(client) {
    const plots = await client.listPlots();
    const seen = new Set();
    for (const plot of plots) {
      // A plot without any sensor has no measure to show.
      if (plot.deviceCount === 0) {
        continue;
      }
      seen.add(plot.id);
      const entry = this.plots.get(plot.id);
      if (entry) {
        entry.plot = plot;
      } else {
        this.plots.set(plot.id, {
          plot,
          measureKeys: new Set(),
          summary: null,
          eventState: undefined,
        });
      }
    }
    for (const id of [...this.plots.keys()]) {
      if (!seen.has(id)) {
        this.plots.delete(id);
      }
    }
  }

  async fetchPlot(client, entry) {
    const end = Math.floor(this.now() / 1000);
    const raw = await client.getMeasures(entry.plot.id, end - MEASURES_WINDOW_SECONDS, end);
    entry.summary = summarize(parseMeasures(raw));
    for (const key of Object.keys(entry.summary.values)) {
      entry.measureKeys.add(key);
    }
    return entry;
  }

  /** MEASURES keys published for a plot, in catalog order. */
  publishedKeys(entry) {
    const created = this.gladys.devices?.find(
      (device) => device.external_id === plotExternalId(this.gladys, entry.plot.id),
    );
    const keys = new Set([...entry.measureKeys, ...createdMeasureKeys(created)]);
    if (keys.size === 0) {
      DEFAULT_MEASURE_KEYS.forEach((key) => keys.add(key));
    }
    return MEASURE_ORDER.filter((key) => keys.has(key));
  }

  buildDevices() {
    return this.listPlots().map((entry) =>
      buildPlotDevice(this.gladys, entry.plot, this.publishedKeys(entry)),
    );
  }

  async publishDevices(force) {
    const devices = this.buildDevices();
    const signature = JSON.stringify(devices);
    if (!force && signature === this.discoverySignature) {
      return;
    }
    await this.gladys.publishDiscoveredDevices(devices);
    this.discoverySignature = signature;
  }

  async publishStates() {
    const states = this.listPlots().flatMap((entry) =>
      entry.summary
        ? plotStates(this.gladys, entry.plot.id, entry.summary, this.publishedKeys(entry))
        : [],
    );
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states, { heartbeat: STATE_HEARTBEAT_MS });
    }
  }

  async fireEvents() {
    for (const entry of this.listPlots()) {
      if (!entry.summary) {
        continue;
      }
      const { state, events } = evaluatePlot(entry.eventState, {
        device: plotExternalId(this.gladys, entry.plot.id),
        plot: entry.plot.name,
        summary: entry.summary,
        now: this.now(),
        config: this.config,
      });
      entry.eventState = state;
      for (const event of events) {
        try {
          await this.gladys.publishSceneEvent(event.key, event.data);
        } catch (err) {
          // One refused event must not stop the others nor the refresh.
          logger.warn(`Scene event ${event.key} refused: ${err.message}`);
        }
      }
    }
  }

  /** Report the cloud session state in the Configuration screen, on change only. */
  async setStatus(connected, err) {
    const message = connected ? undefined : errorMessage(err);
    const key = connected ? 'ok' : message.en;
    if (key === this.connectionKey) {
      return;
    }
    this.connectionKey = key;
    if (connected) {
      logger.info('Connected to Weenat');
    } else {
      logger.warn(`Weenat session failed: ${err.message}`);
    }
    try {
      await this.gladys.setConnectionStatus(connected, message);
    } catch (statusErr) {
      this.connectionKey = null;
      logger.error('Could not report the connection status', statusErr);
    }
  }

  /** Handler of the `test_connection` manifest action: a fresh login. */
  async testConnection() {
    if (!this.config || !hasCredentials(this.config)) {
      throw new MissingCredentialsError();
    }
    const client = this.createClient({ email: this.config.email, password: this.config.password });
    const plots = await client.listPlots();
    return connectionOkMessage(plots.filter((plot) => plot.deviceCount !== 0).length);
  }

  /**
   * Latest data of one plot, from the cache, read from Weenat when the cache
   * has nothing yet. Throws for a device this integration does not know.
   */
  async getPlot(deviceExternalId) {
    let entry = this.findPlot(deviceExternalId);
    if (!entry) {
      await this.loadPlots(this.getClient());
      entry = this.findPlot(deviceExternalId);
    }
    if (!entry) {
      throw new Error(`Unknown Weenat plot: ${deviceExternalId}`);
    }
    if (!entry.summary) {
      await this.fetchPlot(this.getClient(), entry);
    }
    return entry;
  }

  /** Start the refresh timer, at the interval of the config. */
  start() {
    this.stop();
    const tick = async () => {
      try {
        await this.refresh();
      } catch (err) {
        logger.debug(`Scheduled refresh failed: ${err.message}`);
      }
      if (this.timer) {
        this.timer = setTimeout(tick, this.config.poll_frequency * 1000);
      }
    };
    this.timer = setTimeout(tick, this.config.poll_frequency * 1000);
  }

  stop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
