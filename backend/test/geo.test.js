import test from 'node:test';
import assert from 'node:assert/strict';
import { haversineKm, isValidCoordinate } from '../src/geo.js';

test('haversineKm returns zero for the same point', () => {
  assert.equal(haversineKm(-2.13, 106.11, -2.13, 106.11), 0);
});

test('haversineKm calculates a usable distance between locations', () => {
  const distance = haversineKm(-2.13, 106.11, -2.14, 106.12);
  assert.ok(distance > 1.5 && distance < 1.7);
});

test('isValidCoordinate rejects coordinates outside geographic bounds', () => {
  assert.equal(isValidCoordinate(-2.13, 106.11), true);
  assert.equal(isValidCoordinate(91, 106.11), false);
  assert.equal(isValidCoordinate(-2.13, Number.NaN), false);
});
