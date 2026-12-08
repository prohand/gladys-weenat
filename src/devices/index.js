// -----------------------------------------------------------------------------
// Device registry.
//
// The integration publishes a single device type, the Weenat plot
// (./plot.js). This module re-exports its helpers for the rest of the code.
// -----------------------------------------------------------------------------

export {
  DEVICE_TYPE,
  buildPlotDevice,
  createdMeasureKeys,
  plotExternalId,
  plotIds,
  plotStates,
} from './plot.js';
