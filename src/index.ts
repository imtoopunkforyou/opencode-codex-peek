import { Plugin } from '@opencode/plugin';
import type { RpcHandlers } from '@opencode/plugin/promise/rpc';

import { parseLimits } from './limits.js';
import { codexPeek, limitErrors } from './rpc.js';

type LimitsHandler = RpcHandlers<typeof codexPeek>['limits'];
type Call = Parameters<LimitsHandler>[1];
type LimitsResult = Awaited<ReturnType<LimitsHandler>>;
type Connection = Plugin.Context['integration']['connection'];
type Credential = Awaited<ReturnType<Connection['resolve']>>;
type OAuth = Extract<Credential, { type: 'oauth' }>;

const USAGE_URL = 'https://chatgpt.com/backend-api/wham/usage';
const REQUEST_TIMEOUT_MS = 5000;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;

function signInRequired(call: Call): LimitsResult {
  return call.error('signInRequired', limitErrors.signInRequired, {});
}

function unavailable(call: Call): LimitsResult {
  return call.error('unavailable', limitErrors.unavailable, {});
}

async function requestUsage(
  credential: OAuth,
  signal: AbortSignal,
  call: Call,
): Promise<LimitsResult> {
  const account = credential.metadata?.['accountID'];
  const headers = new Headers({ authorization: `Bearer ${credential.access}` });
  if (typeof account === 'string') headers.set('ChatGPT-Account-Id', account);
  const response = await fetch(USAGE_URL, {
    headers,
    redirect: 'error',
    signal,
  });
  if (!response.ok) return await reportHttpError(response, call);
  const input: unknown = await response.json();
  const windows = parseLimits(input);
  return windows === undefined ? unavailable(call) : { windows };
}

async function reportHttpError(
  response: Response,
  call: Call,
): Promise<LimitsResult> {
  await response.body?.cancel();
  if (response.status === UNAUTHORIZED) return signInRequired(call);
  return response.status === FORBIDDEN
    ? call.error('accessDenied', limitErrors.accessDenied, {})
    : unavailable(call);
}

async function loadLimits(
  connection: Connection,
  call: Call,
  signal: AbortSignal,
): Promise<LimitsResult> {
  const selected = await connection.active('openai');
  signal.throwIfAborted();
  return selected?.type === 'credential' && selected.method === 'oauth'
    ? await loadOAuthLimits(connection, selected, call, signal)
    : call.error('noSubscription', limitErrors.noSubscription, {});
}

async function loadOAuthLimits(
  connection: Connection,
  selected: NonNullable<Awaited<ReturnType<Connection['active']>>>,
  call: Call,
  signal: AbortSignal,
): Promise<LimitsResult> {
  const credential = await connection.resolve(selected);
  signal.throwIfAborted();
  if (credential?.type !== 'oauth') return signInRequired(call);
  if (
    credential.methodID !== 'chatgpt-browser' &&
    credential.methodID !== 'chatgpt-headless'
  ) {
    return call.error('unsupportedLogin', limitErrors.unsupportedLogin, {});
  }
  return await requestUsage(credential, signal, call);
}

async function loadBeforeDeadline(
  connection: Connection,
  call: Call,
): Promise<LimitsResult> {
  const signal = AbortSignal.any([
    call.signal,
    AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  ]);
  signal.throwIfAborted();
  const listener = new AbortController();
  const deadline = new Promise<LimitsResult>((resolve) => {
    signal.addEventListener(
      'abort',
      () => {
        resolve(unavailable(call));
      },
      { once: true, signal: listener.signal },
    );
  });
  try {
    return await Promise.race([deadline, loadLimits(connection, call, signal)]);
  } finally {
    listener.abort();
  }
}

export default Plugin.define({
  id: 'codex-peek',
  async setup(context): Promise<void> {
    await context.rpc.register(codexPeek, {
      limits: async (...[, call]): Promise<LimitsResult> => {
        try {
          return await loadBeforeDeadline(context.integration.connection, call);
        } catch {
          return unavailable(call);
        }
      },
    });
  },
});
