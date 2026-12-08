// -----------------------------------------------------------------------------
// Handler registration, kept out of index.js so the tests can run it against
// the SDK's fake Gladys (`createFakeGladys()`), with a fake Weenat client.
// -----------------------------------------------------------------------------

import { logger } from '@gladysassistant/integration-sdk';
import { ACTIONS } from './actions.js';
import { hasCredentials, normalizeConfig } from './config.js';
import { MissingCredentialsError } from './messages.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WeenatService } from './service.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

/**
 * Register every handler on `gladys`, before `connect()`.
 * @param {object} gladys SDK client (or the fake Gladys of the tests)
 * @param {object} [options] passed to WeenatService (createClient, now)
 * @returns {{ service: WeenatService }}
 */
export function registerHandlers(gladys, options = {}) {
  const service = new WeenatService(gladys, {
    ...options,
    onChange: () => refreshWidgets(gladys),
  });
  service.setConfig(normalizeConfig());

  // Read the plots and publish them; never throws (the status says it).
  async function synchronize() {
    if (!hasCredentials(service.config)) {
      await service.setStatus(false, new MissingCredentialsError());
      service.stop();
      return;
    }
    try {
      await service.refresh({ publishDevices: true });
    } catch (err) {
      logger.warn(`Weenat refresh failed: ${err.message}`);
    }
    service.start();
  }

  // --- Discovery: the user opened the Discovery screen ------------------------
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> reading the Weenat plots');
    if (!hasCredentials(service.config)) {
      await service.setStatus(false, new MissingCredentialsError());
      return;
    }
    await service.refresh({ publishDevices: true });
  });

  // --- Manifest actions: buttons of the Configuration screen ------------------
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(service, { fields }));
  }

  // --- Scene actions -----------------------------------------------------------
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(service, { fields }));
  }

  // --- Dashboard widgets -------------------------------------------------------
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(service, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings } = {}) =>
      widget.action(service, { actionKey, params, settings }),
    );
  }

  // --- Configuration updated by the user ---------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    service.setConfig(normalizeConfig(newConfig));
    // New account, new interval or new thresholds: read everything again.
    await synchronize();
    refreshWidgets(gladys);
  });

  // --- Connection lifecycle ----------------------------------------------------
  gladys.on('connected', async () => {
    try {
      service.setConfig(normalizeConfig(await gladys.getConfig()));
    } catch (err) {
      logger.error('Could not read the configuration', err);
      return;
    }
    await synchronize();
    // Nudges sent while the socket was down were dropped: re-sync dashboards.
    refreshWidgets(gladys);
  });

  gladys.on('disconnected', () => {
    service.stop();
  });

  return { service };
}
