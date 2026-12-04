import assert from 'node:assert/strict';
import test from 'node:test';

import './source-loader.mjs';

const { default: plugin } = await import('../src/index.js');

/**
@typedef {(typeof import('../src/rpc.js'))['codexPeek']} Definition
*/
/**
@typedef {import('@opencode/plugin/promise/rpc').RpcHandlers<Definition>['limits']} LimitsHandler
*/

const secret = 'test-secret-marker';
const usage = {
  account_id: secret,
  credits: { balance: secret },
  rate_limit: {
    primary_window: { used_percent: 28, limit_window_seconds: 18000 },
  },
};

/**
 * @param {string} [method]
 * @param {string} [account]
 */
function connection(method, account = 'account-one') {
  if (method === undefined) return;
  if (method === 'key') return { type: 'key', key: secret };
  return {
    type: 'oauth',
    methodID: method,
    access: `${secret}-${account}`,
    metadata: { accountID: account },
  };
}

/**
@param {ReturnType<typeof connection>} [current]
@param {() => Promise<ReturnType<typeof connection>>} [resolve]
*/
async function setup(current, resolve = () => Promise.resolve(current)) {
  /**
  @type {LimitsHandler | undefined}
  */
  let handler;
  const context = {
    integration: {
      connection: {
        /**
        @param {string} id
        */
        active: (id) => {
          assert.equal(id, 'openai');
          return Promise.resolve(
            current === undefined
              ? undefined
              : { type: 'credential', method: current.type },
          );
        },
        resolve,
      },
    },
    rpc: {
      /**
      @param {Definition} definition @param {{ limits: LimitsHandler }} handlers
      */
      register: (definition, handlers) => {
        assert.equal(definition.id, 'codex-peek');
        handler = handlers.limits;
        return Promise.resolve();
      },
    },
  };
  // @ts-expect-error The fake only supplies the two SDK domains used by setup.
  await plugin.setup(context);
  return {
    /**
    @param {ReturnType<typeof connection>} credential
    */
    select(credential) {
      current = credential;
    },
    async call(signal = new globalThis.AbortController().signal) {
      if (handler === undefined)
        assert.fail('Expected a registered RPC handler');
      return handler(
        {},
        {
          signal,
          // @ts-expect-error OpenCode's internal error brand is absent from the test double.
          error: (type, message, data) => ({ type, message, data }),
        },
      );
    },
  };
}

await test('skips Codex for missing credentials, API keys and token sharing', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', () =>
    assert.fail('unexpected request'),
  );
  const rpc = await setup();
  const absent = await rpc.call();
  assert.ok('type' in absent);
  assert.equal(absent.type, 'noSubscription');
  rpc.select(connection('key'));
  const keyed = await rpc.call();
  assert.ok('type' in keyed);
  assert.equal(keyed.type, 'noSubscription');
  rpc.select(connection('chatgpt-token-sharing'));
  const unsupported = await rpc.call();
  assert.ok('type' in unsupported);
  assert.equal(unsupported.type, 'unsupportedLogin');
  assert.equal(fetch.mock.callCount(), 0);
});

await test('resolves the current account for every request and only returns windows', async (context) => {
  const accounts = ['account-one', 'account-two'];
  /**
  @type {typeof globalThis.fetch}
  */
  const request = (url, options) => {
    const account = accounts.shift();
    if (account === undefined) assert.fail('Unexpected extra request');
    const sent = new globalThis.Request(url, options);
    assert.equal(sent.url, 'https://chatgpt.com/backend-api/wham/usage');
    assert.equal(sent.method, 'GET');
    assert.equal(sent.redirect, 'error');
    const { headers } = sent;
    assert.equal(headers.get('Authorization'), `Bearer ${secret}-${account}`);
    assert.equal(headers.get('ChatGPT-Account-Id'), account);
    return Promise.resolve(globalThis.Response.json(usage));
  };
  const fetch = context.mock.method(globalThis, 'fetch', request);
  const rpc = await setup(connection('chatgpt-browser'));
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(await rpc.call(), {
    windows: [{ durationSeconds: 18000, remainingPercent: 72 }],
  });
  rpc.select(connection('chatgpt-headless', 'account-two'));
  assert.deepEqual(await rpc.call(), {
    windows: [{ durationSeconds: 18000, remainingPercent: 72 }],
  });
  assert.equal(fetch.mock.callCount(), 2);
});

for (const [status, type] of /** @type {const} */ ([
  [401, 'signInRequired'],
  [403, 'accessDenied'],
  [429, 'unavailable'],
  [503, 'unavailable'],
])) {
  await test(`reports HTTP ${String(status)} without returning the response body`, async (context) => {
    context.mock.method(globalThis, 'fetch', () =>
      Promise.resolve(new globalThis.Response(secret, { status })),
    );
    const rpc = await setup(connection('chatgpt-browser'));
    const result = await rpc.call();
    assert.ok('type' in result);
    assert.equal(result.type, type);
    assert.doesNotMatch(JSON.stringify(result), /test-secret-marker/u);
  });
}

await test('a failed OAuth refresh is unavailable and makes no usage request', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', () =>
    assert.fail('unexpected request'),
  );
  const rpc = await setup(connection('chatgpt-browser'), () =>
    Promise.reject(new Error(`Network failure: ${secret}`)),
  );
  const result = await rpc.call();
  assert.ok('type' in result);
  assert.equal(result.type, 'unavailable');
  assert.doesNotMatch(JSON.stringify(result), /test-secret-marker/u);
  assert.equal(fetch.mock.callCount(), 0);
});

await test('a successful HTTP status with an unrecognized body is unavailable', async (context) => {
  context.mock.method(globalThis, 'fetch', () =>
    Promise.resolve(globalThis.Response.json({ error: 'unexpected response' })),
  );
  const rpc = await setup(connection('chatgpt-browser'));
  const result = await rpc.call();
  assert.ok('type' in result);
  assert.equal(result.type, 'unavailable');
});

await test('a recognized payload with no windows still succeeds', async (context) => {
  context.mock.method(globalThis, 'fetch', () =>
    Promise.resolve(new globalThis.Response('{"rate_limit":null}')),
  );
  const rpc = await setup(connection('chatgpt-browser'));
  assert.deepEqual(await rpc.call(), { windows: [] });
});

await test('uses a deadline and forwards RPC cancellation to fetch', async (context) => {
  const deadline = new globalThis.AbortController();
  const rpcAbort = new globalThis.AbortController();
  context.mock.method(globalThis.AbortSignal, 'timeout', () =>
    deadline.signal.aborted
      ? new globalThis.AbortController().signal
      : deadline.signal,
  );
  /**
  @type {typeof globalThis.fetch}
  */
  const request = (_url, options) => {
    const signal = options?.signal;
    if (signal === undefined || signal === null)
      assert.fail('Missing fetch cancellation signal');
    return new Promise((_resolve, reject) => {
      signal.addEventListener(
        'abort',
        () => {
          reject(new Error(secret));
        },
        { once: true },
      );
      if (deadline.signal.aborted) rpcAbort.abort();
      else deadline.abort();
    });
  };
  context.mock.method(globalThis, 'fetch', request);
  const rpc = await setup(connection('chatgpt-browser'));
  for (const signal of [undefined, rpcAbort.signal]) {
    const result = await rpc.call(signal);
    assert.ok('type' in result);
    assert.equal(result.type, 'unavailable');
    assert.doesNotMatch(JSON.stringify(result), /test-secret-marker/u);
  }
});

await test('the deadline covers credential refresh and prevents a late fetch', async (context) => {
  const credential = connection('chatgpt-browser');
  const deadline = new globalThis.AbortController();
  const refresh = new globalThis.AbortController();
  /**
  @type {Promise<ReturnType<typeof connection>>}
  */
  const pending = new Promise((resolve) => {
    refresh.signal.addEventListener(
      'abort',
      () => {
        resolve(credential);
      },
      { once: true },
    );
  });
  context.mock.method(globalThis.AbortSignal, 'timeout', () => deadline.signal);
  const fetch = context.mock.method(globalThis, 'fetch', () =>
    assert.fail('unexpected request'),
  );
  const rpc = await setup(credential, () => {
    deadline.abort();
    return pending;
  });

  const result = await rpc.call();
  assert.ok('type' in result);
  assert.equal(result.type, 'unavailable');
  refresh.abort();
  await pending;
  assert.equal(fetch.mock.callCount(), 0);
});

await test('requires sign-in when refresh no longer returns OAuth', async (context) => {
  context.mock.method(globalThis, 'fetch', () =>
    assert.fail('unexpected request'),
  );
  for (const credential of [undefined, connection('key')]) {
    const rpc = await setup(connection('chatgpt-browser'), () =>
      Promise.resolve(credential),
    );
    const result = await rpc.call();
    assert.ok('type' in result);
    assert.equal(result.type, 'signInRequired');
    assert.doesNotMatch(JSON.stringify(result), /test-secret-marker/u);
  }
});
