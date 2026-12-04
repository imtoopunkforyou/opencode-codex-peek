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

for (const name of ['codex-peek', 'peek']) {
  await test(`${name} displays an empty response with one request and dialog`, async () => {
    const invoke = await setup({ windows: [] });
    assert.equal(await invoke(name), 'Codex reported no subscription windows.');
  });

  await test(`${name} displays a safe error with one request and dialog`, async () => {
    const invoke = await setup({ type: 'unavailable' });
    assert.match(await invoke(name), /unavailable/iu);
  });
}

await test('displays one line per window, 0% remaining and local reset times', async () => {
  process.env['TZ'] = 'Etc/GMT+5';
  const invoke = await setup({
    windows: [
      { durationSeconds: 18000, remainingPercent: 72, resetAt: 1796389200000 },
      { durationSeconds: 604800, remainingPercent: 0, group: 'Extra' },
    ],
  });
  const message = await invoke();
  const lines = message.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0] ?? '', /5h.*72%.*Dec 4, 2026.*08:00.*GMT-5/u);
  assert.match(lines[1] ?? '', /Extra.*7d.*0%.*reset time unknown/u);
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
    '2m — 50% remaining · reset time unknown\n90s — 25% remaining · reset time unknown',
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
  assert.match(
    await invoke(),
    /^Main quota exhausted\nCode review: 7d.*100% remaining/u,
  );
});

await test('formats fractional percentages without subtraction artifacts', async () => {
  const invoke = await setup({
    windows: [
      { durationSeconds: 18000, remainingPercent: 100 - 99.9 },
      { durationSeconds: 604800, remainingPercent: 0.001 },
    ],
  });
  assert.match(
    await invoke(),
    /5h.* 0\.1% remaining.*\n7d.* <0\.01% remaining/u,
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
    assert.match(await invoke(), wording);
  });
}
