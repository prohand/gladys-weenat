// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by index.js with
// `gladys.onSceneAction(key, ...)`. Each handler receives the RESOLVED fields
// and resolves the declared `outputs` (scalars only).
//
// Scene TRIGGERS are the other direction: see src/events.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

const valueOrNull = (value) => (Number.isFinite(value) ? value : null);

export const SCENE_ACTIONS = {
  // Read Weenat now instead of waiting for the next scheduled refresh. No
  // scene event is fired from here (a scene bound to it would loop): the
  // transitions are reported by the next scheduled refresh.
  async refresh(service) {
    logger.info('Scene action refresh');
    const { plots, updated } = await service.refresh({ emitEvents: false });
    return { plots, updated };
  },

  // Latest measures of one plot, for the following actions of the scene
  // (a message, a condition on an output...).
  async get_measurements(service, { fields }) {
    logger.info(`Scene action get_measurements <- ${fields.device}`);
    const entry = await service.getPlot(fields.device);
    const { values, measuredAt } = entry.summary;
    return {
      plot: entry.plot.name,
      temperature: valueOrNull(values.temperature),
      humidity: valueOrNull(values.humidity),
      rainfall_1h: valueOrNull(values.rainfall_1h),
      rainfall_24h: valueOrNull(values.rainfall_24h),
      wind_speed: valueOrNull(values.wind_speed),
      measured_at: measuredAt === null ? '' : new Date(measuredAt).toISOString(),
      online: service.isOnline(entry),
    };
  },
};
