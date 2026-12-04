import assert from 'node:assert/strict';
import test from 'node:test';

import './source-loader.mjs';

const { parseLimits } = await import('../src/limits.js');

const shortWindow = {
  used_percent: 28,
  limit_window_seconds: 18000,
  reset_at: 1796389200,
};
const exhaustedWindow = { used_percent: 100, limit_window_seconds: 604800 };

await test('preserves both windows, including exactly 0% and an unknown reset', () => {
  assert.deepEqual(
    parseLimits({
      rate_limit: {
        primary_window: shortWindow,
        secondary_window: exhaustedWindow,
      },
    }),
    [
      { durationSeconds: 18000, remainingPercent: 72, resetAt: 1796389200000 },
      { durationSeconds: 604800, remainingPercent: 0 },
    ],
  );
});

await test('preserves additional groups, even when durations match', () => {
  assert.deepEqual(
    parseLimits({
      rate_limit: { primary_window: shortWindow },
      additional_rate_limits: [
        {
          limit_name: 'Extra',
          rate_limit: { primary_window: shortWindow },
        },
      ],
    }).map((window) => window.group),
    [undefined, 'Extra'],
  );
});

await test('keeps a valid window alongside an invalid one', () => {
  assert.deepEqual(
    parseLimits({
      rate_limit: {
        primary_window: { ...shortWindow, used_percent: 101 },
        secondary_window: exhaustedWindow,
      },
    }),
    [{ durationSeconds: 604800, remainingPercent: 0 }],
  );
});

await test('does not mistake missing or malformed windows for exhaustion', () => {
  assert.deepEqual(
    parseLimits({ additional_rate_limits: [], credits: {} }),
    [],
  );
  assert.deepEqual(parseLimits({ rate_limit: { primary_window: false } }), []);
  assert.deepEqual(parseLimits(false), []);
});
