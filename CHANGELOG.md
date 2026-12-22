# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-08

### Added

- First version of the Weenat integration, created from the Gladys JavaScript template.
- Weenat cloud account (e-mail and password), with a "Test the connection" button.
- One device per Weenat plot, with the measures its sensors report: temperature,
  humidity, rainfall over the last hour and the last 24 hours, wind speed and gust,
  dew point, wet-bulb temperature, soil temperature, solar radiation and leaf
  wetness duration.
- Scene triggers: new measure, frost alert (configurable threshold), rain started or
  stopped, station offline or back online.
- Scene actions: refresh Weenat, read the measures of a plot.
- "Weenat plot" dashboard widget: latest measures, 24-hour temperature curve, station
  and frost status, refresh button.
- Manifest texts and user documentation in English, French, German and Spanish.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The demonstration devices, the Open-Meteo example and the example scene trigger,
  scene action and widget of the template.

[Unreleased]: https://github.com/prohand/gladys-weenat/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-weenat/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-weenat/releases/tag/v1.1.0
