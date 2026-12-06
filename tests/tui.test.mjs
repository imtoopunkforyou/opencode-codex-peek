import assert from 'node:assert/strict';
import process from 'node:process';
import test from 'node:test';

import './source-loader.mjs';

const { default: plugin } = await import('../src/tui.js');

/**
@typedef {Parameters<typeof plugin.setup>[0]} Context
*/
/**
@typedef {ReturnType<Parameters<Context['keymap']['layer']>[0]>} Layer
*/
/**
@typedef {{ windows: readonly import('../src/limits.js').Limit[] }} Success
*/

/**
@param {Success | { type: string }} response
@param {{ defaultLocation?: boolean, error?: unknown }} [settings]
*/
async function setup(response, settings = {}) {
  /**
  @type {Layer | undefined}
  */
  let layer;
  let requests = 0;
  /**
  @type {string[]}
  */
  const messages = [];
  const location = { directory: '/test/project' };
  const context = {
    location: settings.defaultLocation === true ? undefined : location,
    data: { location: { default: () => location } },
    get client() {
      requests += 1;
      return {
        rpc: () => ({
          /**
          @param {unknown} input @param {{ location: typeof location, signal?: AbortSignal }} options
          */
          limits(input, options) {
            assert.deepEqual(input, {});
            assert.equal(options.location, location);
            if ('error' in settings) throw settings.error;
            if (options.signal?.aborted === true) {
              return Promise.reject(new Error('Transport cancelled'));
            }
            return 'type' in response
              ? Promise.reject(
                  Object.assign(new Error('test transport error'), response),
                )
              : Promise.resolve(response);
          },
        }),
      };
    },
    keymap: {
      /**
      @param {() => Layer} factory
      */
      layer(factory) {
        layer = factory();
      },
    },
    ui: {
      dialog: {
        /**
        @param {{ title: string, message: string }} dialog
        */
        alert(dialog) {
          assert.equal(dialog.title, 'Codex subscription limits');
          messages.push(dialog.message);
          return Promise.resolve();
        },
      },
    },
  };
  // @ts-expect-error The fake supplies only the client, location, keymap and dialog.
  await plugin.setup(context);
  assert.equal(requests, 0);
  assert.equal(messages.length, 0);
  assert.ok(layer !== undefined);
  assert.ok(layer.commands !== undefined);
  assert.equal(layer.commands.length, 1);
  const registered = layer.commands[0];
  assert.ok(registered !== undefined);
  assert.equal(registered.id, 'codex-peek.limits');
  assert.equal(registered.palette, true);
  assert.ok(registered.slash !== undefined);
  assert.equal(registered.slash.name, 'codex-peek');
  assert.deepEqual(registered.slash.aliases, ['peek']);
  return async (name = 'codex-peek') => {
    const command = layer?.commands?.find(
      (item) =>
        item.slash?.name === name ||
        item.slash?.aliases?.includes(name) === true,
    );
    if (command === undefined)
      assert.fail('Expected a registered slash command');
    await command.run();
    assert.equal(requests, 1);
    assert.equal(messages.length, 1);
    return messages[0] ?? assert.fail('Expected a dialog message');
  };
}

for (const [remainingPercent, bar, percent] of /** @type {const} */ ([
  [0, '[░░░░░░░░░░░░░░░░░░░░]', '0'],
  [50, '[██████████░░░░░░░░░░]', '50'],
  [72, '[██████████████░░░░░░]', '72'],
  [81, '[████████████████░░░░]', '81'],
  [100, '[████████████████████]', '100'],
  [0.1, '[░░░░░░░░░░░░░░░░░░░░]', '0.1'],
  [0.001, '[░░░░░░░░░░░░░░░░░░░░]', '<0.01'],
  [99.9, '[████████████████████]', '99.9'],
])) {
  await test(`displays a remaining quota bar for ${String(remainingPercent)}%`, async () => {
    const invoke = await setup({
      windows: [{ durationSeconds: 604800, remainingPercent }],
    });
    assert.equal(
      await invoke(),
      `7d — ${bar} ${percent}% remaining\n  reset time unknown`,
    );
  });
}

for (const name of ['codex-peek', 'peek']) {
  await test(`${name} displays an empty response with one request and dialog`, async () => {
    const invoke = await setup({ windows: [] });
    const message = await invoke(name);
    assert.equal(message, 'Codex reported no subscription windows.');
    assert.doesNotMatch(message, /\[/u);
  });

  await test(`${name} displays a safe error with one request and dialog`, async () => {
    const invoke = await setup({ type: 'unavailable' });
    const message = await invoke(name);
    assert.match(message, /unavailable/iu);
    assert.doesNotMatch(message, /\[/u);
  });
}

await test('displays two lines per window, 0% remaining and local reset times', async () => {
  process.env['TZ'] = 'Etc/GMT+5';
  const invoke = await setup({
    windows: [
      { durationSeconds: 18000, remainingPercent: 72, resetAt: 1796389200000 },
      { durationSeconds: 604800, remainingPercent: 0, group: 'Extra' },
    ],
  });
  const message = await invoke();
  const lines = message.split('\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[0], '5h — [██████████████░░░░░░] 72% remaining');
  assert.match(lines[1] ?? '', /^ {2}resets Dec 4, 2026.*08:00.*GMT-5/u);
  assert.equal(lines[2], 'Extra: 7d — [░░░░░░░░░░░░░░░░░░░░] 0% remaining');
  assert.equal(lines[3], '  reset time unknown');
});

await test('formats minute and second windows at the default location', async () => {
  const invoke = await setup(
    {
      windows: [
        { durationSeconds: 120, remainingPercent: 50 },
        { durationSeconds: 90, remainingPercent: 25 },
      ],
    },
    { defaultLocation: true },
  );
  assert.equal(
    await invoke(),
    '2m — [██████████░░░░░░░░░░] 50% remaining\n  reset time unknown\n90s — [█████░░░░░░░░░░░░░░░] 25% remaining\n  reset time unknown',
  );
});

await test('sanitizes arbitrary transport errors', async () => {
  for (const error of [
    'test-secret-marker',
    JSON.parse('null'),
    new Error('test-secret-marker'),
  ]) {
    const invoke = await setup({ windows: [] }, { error });
    const message = await invoke();
    assert.match(message, /unavailable/iu);
    assert.doesNotMatch(message, /test-secret-marker/u);
    assert.doesNotMatch(message, /\[/u);
  }
});

await test('distinguishes an empty response from exhaustion', async () => {
  const invoke = await setup({ windows: [] });
  const message = await invoke();
  assert.match(message, /no .*windows/iu);
  assert.doesNotMatch(message, /0%/u);
});

await test('shows the exhausted main quota next to available code review usage', async () => {
  const invoke = await setup({
    windows: [
      { limitReached: true, group: 'Main quota' },
      { durationSeconds: 604800, remainingPercent: 100, group: 'Code review' },
    ],
  });
  assert.equal(
    await invoke(),
    'Main quota exhausted\nCode review: 7d — [████████████████████] 100% remaining\n  reset time unknown',
  );
});

await test('formats fractional percentages without subtraction artifacts', async () => {
  const invoke = await setup({
    windows: [
      { durationSeconds: 18000, remainingPercent: 100 - 99.9 },
      { durationSeconds: 604800, remainingPercent: 0.001 },
    ],
  });
  assert.equal(
    await invoke(),
    '5h — [░░░░░░░░░░░░░░░░░░░░] 0.1% remaining\n  reset time unknown\n7d — [░░░░░░░░░░░░░░░░░░░░] <0.01% remaining\n  reset time unknown',
  );
});

await test('bounds an unresponsive OpenCode transport', async (context) => {
  context.mock.method(globalThis.AbortSignal, 'timeout', () =>
    globalThis.AbortSignal.abort(),
  );
  const invoke = await setup({ windows: [] });
  assert.match(await invoke(), /unavailable/iu);
});

for (const [type, wording] of /** @type {const} */ ([
  ['noSubscription', /\/connect/u],
  ['unsupportedLogin', /https:\/\/chatgpt\.com\/settings\/usage/u],
  ['signInRequired', /reconnect/iu],
  ['accessDenied', /access to codex usage was denied/iu],
  ['unavailable', /unavailable/iu],
  ['rpc.internal', /unavailable/iu],
])) {
  await test(`shows an actionable message for ${type}`, async () => {
    const invoke = await setup({ type });
    const message = await invoke();
    assert.match(message, wording);
    assert.doesNotMatch(message, /\[/u);
  });
}
