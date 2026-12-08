// -----------------------------------------------------------------------------
// Manifest actions (manifest `actions`): buttons of the Configuration screen,
// registered by index.js with `gladys.onAction(key, ...)`. The resolved
// message is shown under the button; a thrown error is shown too.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { errorMessage } from './messages.js';

const logger = createLogger({ name: 'actions' });

export const ACTIONS = {
  // Log in with the saved e-mail and password and count the plots.
  async test_connection(service) {
    logger.info('Action test_connection');
    try {
      return await service.testConnection();
    } catch (err) {
      logger.warn(`Connection test failed: ${err.message}`);
      return errorMessage(err);
    }
  },
};
