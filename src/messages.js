// -----------------------------------------------------------------------------
// User-facing messages, in the four languages of the manifest. Gladys picks the
// language of the user (English fallback) from these multi-language objects.
// -----------------------------------------------------------------------------

import { WeenatAuthError } from './weenat.js';

export class MissingCredentialsError extends Error {
  constructor() {
    super('The Weenat e-mail and password are not configured');
    this.name = 'MissingCredentialsError';
  }
}

export const MESSAGES = {
  missingCredentials: {
    en: 'Enter the e-mail and password of your Weenat account.',
    fr: "Saisissez l'e-mail et le mot de passe de votre compte Weenat.",
    de: 'Geben Sie die E-Mail-Adresse und das Passwort Ihres Weenat-Kontos ein.',
    es: 'Introduzca el correo electrónico y la contraseña de su cuenta Weenat.',
  },
  authFailed: {
    en: 'Weenat refused the e-mail or the password.',
    fr: "Weenat a refusé l'e-mail ou le mot de passe.",
    de: 'Weenat hat die E-Mail-Adresse oder das Passwort abgelehnt.',
    es: 'Weenat rechazó el correo electrónico o la contraseña.',
  },
  unreachable: {
    en: 'Weenat cannot be reached: new try at the next refresh.',
    fr: 'Weenat est injoignable : nouvel essai au prochain rafraîchissement.',
    de: 'Weenat ist nicht erreichbar: neuer Versuch bei der nächsten Aktualisierung.',
    es: 'Weenat no está disponible: nuevo intento en la próxima actualización.',
  },
};

/** Message shown to the user for an error of the Weenat API. */
export function errorMessage(err) {
  if (err instanceof MissingCredentialsError) {
    return MESSAGES.missingCredentials;
  }
  if (err instanceof WeenatAuthError) {
    return MESSAGES.authFailed;
  }
  return MESSAGES.unreachable;
}

/** Result of the "Test the connection" action. */
export function connectionOkMessage(count) {
  return {
    en: `Connected to Weenat: ${count} plot(s) found.`,
    fr: `Connecté à Weenat : ${count} parcelle(s) trouvée(s).`,
    de: `Mit Weenat verbunden: ${count} Parzelle(n) gefunden.`,
    es: `Conectado a Weenat: ${count} parcela(s) encontrada(s).`,
  };
}

/** "x min ago" style age of a measure, for the widget. */
export function ageText(measuredAt, now) {
  if (measuredAt === null) {
    return { en: 'No measure', fr: 'Aucune mesure', de: 'Keine Messung', es: 'Sin medida' };
  }
  const minutes = Math.max(0, Math.round((now - measuredAt) / 60000));
  if (minutes < 60) {
    return {
      en: `${minutes} min ago`,
      fr: `il y a ${minutes} min`,
      de: `vor ${minutes} Min.`,
      es: `hace ${minutes} min`,
    };
  }
  const hours = Math.round(minutes / 60);
  if (hours < 48) {
    return {
      en: `${hours} h ago`,
      fr: `il y a ${hours} h`,
      de: `vor ${hours} Std.`,
      es: `hace ${hours} h`,
    };
  }
  const days = Math.round(hours / 24);
  return {
    en: `${days} days ago`,
    fr: `il y a ${days} jours`,
    de: `vor ${days} Tagen`,
    es: `hace ${days} días`,
  };
}
