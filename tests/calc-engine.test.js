import test from 'node:test';
import assert from 'node:assert/strict';
import { projectFromCurrentValue } from '../public/calc-engine.js';

test('projectFromCurrentValue grows larger when step-up is applied', () => {
  const flat = projectFromCurrentValue(100000, 10000, 10, 24, 0);
  const stepped = projectFromCurrentValue(100000, 10000, 10, 24, 10);

  assert.ok(stepped > flat, 'stepped-up projections should exceed flat SIP projections');
});
