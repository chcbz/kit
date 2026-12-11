'use strict';
// Run in a scratch directory with @turf/boolean-point-in-polygon@7.5.1.
// Geometry-only control: never overwrite bounds on your production data.
const assert = require('node:assert/strict');
const {booleanPointInPolygon: pip} = require('@turf/boolean-point-in-polygon');
const {version} = require('@turf/boolean-point-in-polygon/package.json');
const rect = (west, east) => [[
  [west, -10], [east, -10], [east, 10], [west, 10], [west, -10],
]];
const geometry = {type: 'MultiPolygon', coordinates: [rect(170, 180), rect(-180, -170)]};
const withBounds = {...geometry, bbox: [170, -10, -170, 10]};
const points = [[175, 0], [-175, 0], [0, 0], [175, 12]];
const baseline = [[false, true], [false, true], [false, false], [false, false]];
const observations = points.map(point => [pip(point, withBounds), pip(point, geometry)]);
console.log('Turf ' + version + ' | with wrapped bbox / without bbox');
points.forEach((point, i) => console.log(JSON.stringify(point) + '\t' + observations[i].join(' / ')));
if (version === '7.5.1') {
  assert.deepEqual(observations, baseline, 'The tested 7.5.1 baseline changed');
} else {
  console.log('Different version: observations only; do not assume the 7.5.1 baseline.');
}
