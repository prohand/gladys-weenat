import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, hasCredentials, normalizeConfig } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values and trims the e-mail', () => {
  const config = normalizeConfig({ email: ' farmer@example.com ', password: ' p@ss ' });
  assert.equal(config.email, 'farmer@example.com');
  assert.equal(config.password, ' p@ss ', 'a password is never altered');
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({
    poll_frequency: '600',
    frost_threshold: '-2',
    offline_after_hours: '12',
  });
  assert.equal(config.poll_frequency, 600);
  assert.equal(config.frost_threshold, -2);
  assert.equal(config.offline_after_hours, 12);
});

test('normalizeConfig clamps the numbers to the manifest bounds', () => {
  const config = normalizeConfig({
    poll_frequency: 10,
    frost_threshold: 50,
    offline_after_hours: 'abc',
  });
  assert.equal(config.poll_frequency, 300);
  assert.equal(config.frost_threshold, 10);
  assert.equal(config.offline_after_hours, DEFAULT_CONFIG.offline_after_hours);
});

test('hasCredentials needs both the e-mail and the password', () => {
  assert.equal(hasCredentials(normalizeConfig()), false);
  assert.equal(hasCredentials(normalizeConfig({ email: 'a@b.c' })), false);
  assert.equal(hasCredentials(normalizeConfig({ email: 'a@b.c', password: 'x' })), true);
});
