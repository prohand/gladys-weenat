// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`), registered by index.js with
// `gladys.onWidgetGet` / `gladys.onWidgetAction`.
//
// `plot_overview`: the essentials of one Weenat plot — the main measures as
// tiles, the temperature of the last 24 hours, the age of the last measure,
// the station and frost status, and a refresh button. The plot is chosen per
// widget instance (setting `device`); without a choice, the first plot.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS, createLogger } from '@gladysassistant/integration-sdk';
import { hasCredentials } from './config.js';
import { plotExternalId, plotIds } from './devices/index.js';
import { MESSAGES, ageText, errorMessage } from './messages.js';

const logger = createLogger({ name: 'widgets' });

export const PLOT_OVERVIEW_WIDGET = 'plot_overview';

const WIDGET_ACTIONS = { REFRESH: 'refresh' };

// Tiles, in display order: measure key, label, icon, unit shown on a tile
// that is not bound to a Gladys device.
const TILES = [
  {
    key: 'temperature',
    icon: 'thermometer',
    unit: '°C',
    label: { en: 'Temperature', fr: 'Température', de: 'Temperatur', es: 'Temperatura' },
  },
  {
    key: 'humidity',
    icon: 'droplet',
    unit: '%',
    label: { en: 'Humidity', fr: 'Humidité', de: 'Feuchtigkeit', es: 'Humedad' },
  },
  {
    key: 'rainfall_24h',
    icon: 'cloud-rain',
    unit: 'mm',
    label: { en: 'Rain 24 h', fr: 'Pluie 24 h', de: 'Regen 24 h', es: 'Lluvia 24 h' },
  },
  {
    key: 'wind_speed',
    icon: 'wind',
    unit: 'km/h',
    label: { en: 'Wind', fr: 'Vent', de: 'Wind', es: 'Viento' },
  },
];

const TEXTS = {
  noPlot: {
    en: 'No Weenat plot yet: check the integration configuration.',
    fr: "Aucune parcelle Weenat pour l'instant : vérifiez la configuration de l'intégration.",
    de: 'Noch keine Weenat-Parzelle: Prüfen Sie die Konfiguration der Integration.',
    es: 'Aún no hay parcelas Weenat: compruebe la configuración de la integración.',
  },
  chartTitle: {
    en: 'Temperature, 24 h',
    fr: 'Température, 24 h',
    de: 'Temperatur, 24 h',
    es: 'Temperatura, 24 h',
  },
  lastMeasure: {
    en: 'Last measure',
    fr: 'Dernière mesure',
    de: 'Letzte Messung',
    es: 'Última medida',
  },
  station: { en: 'Station', fr: 'Station', de: 'Station', es: 'Estación' },
  online: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  frost: { en: 'Frost', fr: 'Gel', de: 'Frost', es: 'Helada' },
  frostAlert: { en: 'Frost alert', fr: 'Alerte gel', de: 'Frostwarnung', es: 'Alerta de helada' },
  noFrost: { en: 'No frost', fr: 'Pas de gel', de: 'Kein Frost', es: 'Sin helada' },
  refresh: { en: 'Refresh', fr: 'Rafraîchir', de: 'Aktualisieren', es: 'Actualizar' },
};

function refreshedToast(count) {
  return {
    en: `${count} plot(s) refreshed.`,
    fr: `${count} parcelle(s) rafraîchie(s).`,
    de: `${count} Parzelle(n) aktualisiert.`,
    es: `${count} parcela(s) actualizada(s).`,
  };
}

function frostStatus(service, entry) {
  const temperature = entry.summary.values.temperature;
  const frost =
    entry.eventState?.frost ??
    (Number.isFinite(temperature) ? temperature <= service.config.frost_threshold : null);
  if (frost === null) {
    return null;
  }
  return {
    label: TEXTS.frost,
    icon: 'alert-triangle',
    value: frost ? TEXTS.frostAlert : TEXTS.noFrost,
    color: frost ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
  };
}

function tiles(service, entry) {
  const ids = plotIds(service.gladys, entry.plot.id);
  // A tile bound to a device feature is live, but only once the user created
  // the device in Gladys: until then, the cached value is shown.
  const created = service.gladys.devices?.some((device) => device.external_id === ids.device);
  const published = new Set(service.publishedKeys(entry));
  return TILES.filter((tile) => published.has(tile.key)).map((tile) => {
    const base = { type: 'value', label: tile.label, icon: tile.icon };
    if (created) {
      return { ...base, device_feature: ids.feature(tile.key) };
    }
    const value = entry.summary?.values[tile.key];
    return { ...base, value: Number.isFinite(value) ? value : '-', unit: tile.unit };
  });
}

function plotContent(service, entry) {
  const components = [
    { type: 'text', variant: 'heading', text: entry.plot.name },
    ...tiles(service, entry),
  ];
  const curve = entry.summary?.temperatureCurve ?? [];
  if (curve.length >= 2) {
    components.push({
      type: 'chart',
      chart_type: 'line',
      title: TEXTS.chartTitle,
      unit: '°C',
      series: [{ name: 'T', points: curve.slice(-300) }],
    });
  }
  const online = service.isOnline(entry);
  const status = [
    {
      label: TEXTS.lastMeasure,
      icon: 'clock',
      value: ageText(entry.summary?.measuredAt ?? null, service.now()),
      color: WIDGET_COLORS.NEUTRAL,
    },
    {
      label: TEXTS.station,
      icon: online ? 'wifi' : 'wifi-off',
      value: online ? TEXTS.online : TEXTS.offline,
      color: online ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
    },
  ];
  if (entry.summary) {
    const frost = frostStatus(service, entry);
    if (frost) {
      status.push(frost);
    }
  }
  components.push({ type: 'status', items: status });
  components.push({
    type: 'button',
    label: TEXTS.refresh,
    icon: 'refresh-cw',
    style: 'secondary',
    action: { key: WIDGET_ACTIONS.REFRESH },
  });
  return components;
}

export const WIDGETS = {
  [PLOT_OVERVIEW_WIDGET]: {
    async get(service, { settings = {} }) {
      logger.debug(`onWidgetGet <- ${PLOT_OVERVIEW_WIDGET}`);
      if (!service.config || !hasCredentials(service.config)) {
        return {
          ttl_seconds: 300,
          components: [{ type: 'text', variant: 'body', text: MESSAGES.missingCredentials }],
        };
      }
      let entry;
      try {
        entry = settings.device ? await service.getPlot(settings.device) : service.listPlots()[0];
        if (!entry) {
          await service.refresh({ emitEvents: false });
          entry = service.listPlots()[0];
        }
        if (entry && !entry.summary) {
          entry = await service.getPlot(plotExternalId(service.gladys, entry.plot.id));
        }
      } catch (err) {
        logger.warn(`Widget content unavailable: ${err.message}`);
        return {
          ttl_seconds: 60,
          components: [{ type: 'text', variant: 'body', text: errorMessage(err) }],
        };
      }
      if (!entry) {
        return {
          ttl_seconds: 300,
          components: [{ type: 'text', variant: 'body', text: TEXTS.noPlot }],
        };
      }
      // The service nudges the widget after every refresh that brought new
      // measures: the TTL only keeps the "x min ago" text fresh.
      return { ttl_seconds: 300, components: plotContent(service, entry) };
    },

    async action(service, { actionKey }) {
      logger.info(`onWidgetAction <- ${PLOT_OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey === WIDGET_ACTIONS.REFRESH) {
        // A tap is not a scene: the transitions it reveals fire their triggers.
        const { plots } = await service.refresh();
        return refreshedToast(plots);
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask every open dashboard to re-pull the widgets now. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
