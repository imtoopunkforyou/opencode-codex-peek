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
    })?.map((window) => window.group),
    [undefined, 'Extra'],
  );
});

await test('labels an unnamed additional quota separately from the main quota', () => {
  assert.deepEqual(
    parseLimits({
      rate_limit: {
        secondary_window: { ...exhaustedWindow, used_percent: 0 },
      },
      additional_rate_limits: [
        { limit_name: ' ', rate_limit: { primary_window: exhaustedWindow } },
      ],
    }),
    [
      { durationSeconds: 604800, remainingPercent: 100 },
      {
        durationSeconds: 604800,
        remainingPercent: 0,
        group: 'Additional quota',
      },
    ],
  );
});

await test('keeps the exhausted code review quota separate from the weekly quota', () => {
  assert.deepEqual(
    parseLimits({
      rate_limit: {
        secondary_window: { ...exhaustedWindow, used_percent: 0 },
      },
      code_review_rate_limit: { primary_window: exhaustedWindow },
    }),
    [
      { durationSeconds: 604800, remainingPercent: 100 },
      { durationSeconds: 604800, remainingPercent: 0, group: 'Code review' },
    ],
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

await test('preserves an exhausted main quota even without any main windows', () => {
  assert.deepEqual(
    parseLimits({
      rate_limit: { allowed: false, limit_reached: true },
      code_review_rate_limit: {
        primary_window: { ...exhaustedWindow, used_percent: 0 },
      },
    }),
    [
      { limitReached: true, group: 'Main quota' },
      { durationSeconds: 604800, remainingPercent: 100, group: 'Code review' },
    ],
  );
});

await test('preserves main quota exhaustion alongside a weekly window with capacity', () => {
  /**
   * @type {unknown}
   */
  const input = JSON.parse(
    '{"rate_limit":{"allowed":false,"limit_reached":true,"primary_window":null,"secondary_window":{"used_percent":10,"limit_window_seconds":604800}}}',
  );
  assert.deepEqual(parseLimits(input), [
    { limitReached: true, group: 'Main quota' },
    { durationSeconds: 604800, remainingPercent: 90 },
  ]);
});

await test('recognizes explicit empty quota groups', () => {
  assert.deepEqual(parseLimits({ plan_type: 'free' }), []);
  assert.deepEqual(
    parseLimits({ additional_rate_limits: [], credits: {} }),
    [],
  );
  assert.deepEqual(
    parseLimits(
      JSON.parse(
        '{"rate_limit":{"primary_window":null},"code_review_rate_limit":null}',
      ),
    ),
    [],
  );
});

await test('recognizes a named additional quota without a rate limit', () => {
  assert.deepEqual(
    parseLimits({
      additional_rate_limits: [
        { limit_name: 'Extra', metered_feature: 'extra' },
      ],
    }),
    [],
  );
});

await test('rejects payloads with no recognized quota data', () => {
  for (const input of [
    false,
    { error: 'unexpected response' },
    { rate_limit: false },
    { rate_limit: { error: 'unexpected response' } },
    { rate_limit: { primary_window: false }, additional_rate_limits: [] },
    { additional_rate_limits: [{}] },
  ]) {
    assert.equal(parseLimits(input), undefined);
  }
});

await test('rejects invalid window durations and percentages', () => {
  for (const duration of ['60', 0, -1, 1.5, Infinity]) {
    assert.equal(
      parseLimits({
        rate_limit: {
          primary_window: { ...shortWindow, limit_window_seconds: duration },
        },
      }),
      undefined,
    );
  }
  for (const used of ['0', -1, 101, NaN]) {
    assert.equal(
      parseLimits({
        rate_limit: { primary_window: { ...shortWindow, used_percent: used } },
      }),
      undefined,
    );
  }
});

await test('omits invalid reset timestamps without dropping the window', () => {
  for (const reset of ['soon', 0, -1, NaN, Infinity]) {
    assert.deepEqual(
      parseLimits({
        rate_limit: { primary_window: { ...shortWindow, reset_at: reset } },
      }),
      [{ durationSeconds: 18000, remainingPercent: 72 }],
    );
  }
});

await test('recognizes empty status and additional quota groups', () => {
  assert.deepEqual(
    parseLimits({ rate_limit: { allowed: true, limit_reached: false } }),
    [],
  );
  assert.deepEqual(
    parseLimits(JSON.parse('{"additional_rate_limits":null}')),
    [],
  );
  assert.deepEqual(
    parseLimits({ rate_limit: { secondary_window: undefined } }),
    [],
  );
});

await test('preserves metered feature names and additional exhaustion', () => {
  assert.deepEqual(
    parseLimits({
      additional_rate_limits: [
        {
          metered_feature: 'Extra',
          rate_limit: { limit_reached: true, primary_window: exhaustedWindow },
        },
        false,
      ],
    }),
    [
      { limitReached: true, group: 'Extra' },
      { durationSeconds: 604800, remainingPercent: 0, group: 'Extra' },
    ],
  );
  assert.equal(parseLimits({ additional_rate_limits: false }), undefined);
  assert.equal(parseLimits({ additional_rate_limits: [false] }), undefined);
});
