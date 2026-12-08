# Weenat

The [Weenat](https://weenat.com) agro-weather stations in Gladys: temperature, humidity, rain, wind, dew point, solar radiation, leaf wetness and soil temperature of every plot of a Weenat account, with frost, rain and offline-station scene triggers, scene actions and a dashboard widget.

_Les stations agro-météo Weenat dans Gladys._

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

It reads the Weenat cloud API (`https://api-prod.weenat.com/api`) with the account e-mail and password: the stations have no local API.

## Install

From Gladys: **Integrations** → external integrations store → **Weenat** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-weenat · Open in a codespace: https://codespaces.new/prohand/gladys-weenat

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-weenat:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
