import { Rpc } from '@opencode/plugin/rpc';
import { Schema } from 'effect';

const empty = { type: 'object', additionalProperties: false } as const;
const window = Schema.Struct({
  durationSeconds: Schema.Int,
  remainingPercent: Schema.Finite,
  resetAt: Schema.optionalKey(Schema.Finite),
  group: Schema.optionalKey(Schema.String),
});
const exhausted = Schema.Struct({
  limitReached: Schema.Literal(true),
  group: Schema.String,
});
const limit = Schema.Union([window, exhausted]);
const output = Schema.toStandardSchemaV1(
  Schema.Struct({ windows: Schema.Array(limit) }),
);

export const limitErrors = {
  noSubscription: 'Connect a Codex subscription in OpenCode with /connect.',
  unsupportedLogin:
    'This login does not expose Codex limits in OpenCode.\nView your usage in ChatGPT:\nhttps://chatgpt.com/settings/usage',
  signInRequired: 'Reconnect Codex in OpenCode with /connect.',
  accessDenied: 'Access to Codex usage was denied.',
  unavailable: 'Codex usage is temporarily unavailable.',
};

export const codexPeek = Rpc.define({
  id: 'codex-peek',
  methods: {
    limits: {
      input: empty,
      output,
      errors: {
        noSubscription: empty,
        unsupportedLogin: empty,
        signInRequired: empty,
        accessDenied: empty,
        unavailable: empty,
      },
    },
  },
  events: {},
});
