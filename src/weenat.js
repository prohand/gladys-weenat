// -----------------------------------------------------------------------------
// Weenat cloud API client.
//
// Weenat exposes the data of its agro-weather stations through the API its own
// web and mobile apps use (https://api-prod.weenat.com/api):
//   - POST /api-token-auth/             { email, password } -> { token }
//   - GET  /v2/access/plots/            the plots (fields) the account can read
//   - GET  /v2/access/plots/{id}/measures/?start=<s>&end=<s>
//         hourly measures, keyed by UNIX timestamp (seconds):
//         { "1713362400": { "T": 15.3, "U": 54, "RR": 0, ... }, ... }
// Requests are authenticated with an `Authorization: JWT <token>` header (the
// server announces `WWW-Authenticate: JWT realm="api"`). There is no local
// API: the stations only talk to the Weenat cloud over the cellular network.
//
// The token is kept in memory only (never logged, never written to disk) and
// renewed once when the API answers 401.
// -----------------------------------------------------------------------------

export const API_BASE_URL = 'https://api-prod.weenat.com/api';

// Aborts a request that hangs: the scene actions and widget acks are awaited
// for a bounded time by Gladys.
const REQUEST_TIMEOUT_MS = 15000;

/** The Weenat account refused the credentials. */
export class WeenatAuthError extends Error {
  constructor(message = 'Invalid Weenat credentials') {
    super(message);
    this.name = 'WeenatAuthError';
  }
}

/** Any other API failure (network, 5xx, unexpected payload). */
export class WeenatApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'WeenatApiError';
    this.status = status;
  }
}

export class WeenatClient {
  /**
   * @param {object} options
   * @param {string} options.email Weenat account e-mail
   * @param {string} options.password Weenat account password
   * @param {typeof fetch} [options.fetch] injected in the tests (no network)
   * @param {string} [options.baseUrl]
   */
  constructor({ email, password, fetch = globalThis.fetch, baseUrl = API_BASE_URL }) {
    this.email = email;
    this.password = password;
    this.fetch = fetch;
    this.baseUrl = baseUrl;
    this.token = null;
  }

  async login() {
    let response;
    try {
      response = await this.fetch(`${this.baseUrl}/api-token-auth/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: this.email, password: this.password }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new WeenatApiError(`Weenat unreachable: ${err.message}`);
    }
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new WeenatAuthError();
    }
    if (!response.ok) {
      throw new WeenatApiError(`Weenat login failed (HTTP ${response.status})`, response.status);
    }
    const body = await response.json();
    // `token` is the documented field; `access` covers a SimpleJWT-style answer.
    const token = body?.token ?? body?.access;
    if (typeof token !== 'string' || token.length === 0) {
      throw new WeenatApiError('Weenat login answered without a token');
    }
    this.token = token;
    return token;
  }

  async get(path, query = {}, retried = false) {
    if (!this.token) {
      await this.login();
    }
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, String(value));
    }
    let response;
    try {
      response = await this.fetch(url.toString(), {
        headers: { Authorization: `JWT ${this.token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new WeenatApiError(`Weenat unreachable: ${err.message}`);
    }
    if (response.status === 401 && !retried) {
      // Expired token: log in again, once.
      this.token = null;
      return this.get(path, query, true);
    }
    if (response.status === 401 || response.status === 403) {
      throw new WeenatAuthError();
    }
    if (!response.ok) {
      throw new WeenatApiError(`Weenat request failed (HTTP ${response.status})`, response.status);
    }
    return response.json();
  }

  /**
   * The plots of the account. Only the fields this integration uses are kept.
   * @returns {Promise<Array<{ id: string, name: string, latitude: number|null, longitude: number|null, deviceCount: number|null }>>}
   */
  async listPlots() {
    const body = await this.get('/v2/access/plots/');
    // A paginated answer ({ results: [...] }) is accepted too.
    const list = Array.isArray(body) ? body : Array.isArray(body?.results) ? body.results : null;
    if (!list) {
      throw new WeenatApiError('Unexpected answer to the plot list');
    }
    return list
      .filter((plot) => plot && plot.id !== undefined && plot.id !== null)
      .map((plot) => ({
        id: String(plot.id),
        name:
          typeof plot.name === 'string' && plot.name.trim() ? plot.name.trim() : `Plot ${plot.id}`,
        latitude: Number.isFinite(plot.latitude) ? plot.latitude : null,
        longitude: Number.isFinite(plot.longitude) ? plot.longitude : null,
        deviceCount: Number.isFinite(plot.device_count) ? plot.device_count : null,
      }));
  }

  /**
   * Raw measures of a plot between two dates.
   * @param {string} plotId
   * @param {number} start UNIX seconds
   * @param {number} end UNIX seconds
   */
  async getMeasures(plotId, start, end) {
    const body = await this.get(`/v2/access/plots/${encodeURIComponent(plotId)}/measures/`, {
      start: Math.floor(start),
      end: Math.floor(end),
    });
    if (!body || typeof body !== 'object') {
      throw new WeenatApiError('Unexpected answer to the measures request');
    }
    return body;
  }
}
