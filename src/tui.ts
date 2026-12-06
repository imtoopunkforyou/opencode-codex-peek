import { Plugin } from '@opencode/plugin/tui';

import type { Limit } from './limits.js';
import { codexPeek, limitErrors } from './rpc.js';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86400;
const RPC_TIMEOUT_MS = 8000;
const PROGRESS_BAR_CELLS = 20;
const PERCENT_PER_CELL = 5;
const errorMessages = new Map<unknown, string>(Object.entries(limitErrors));
const percentFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

function formatDuration(seconds: number): string {
  if (seconds % SECONDS_PER_DAY === 0)
    return `${String(seconds / SECONDS_PER_DAY)}d`;
  if (seconds % SECONDS_PER_HOUR === 0)
    return `${String(seconds / SECONDS_PER_HOUR)}h`;
  if (seconds % SECONDS_PER_MINUTE === 0)
    return `${String(seconds / SECONDS_PER_MINUTE)}m`;
  return `${String(seconds)}s`;
}

function formatProgressBar(remainingPercent: number): string {
  const filled = Math.round(remainingPercent / PERCENT_PER_CELL);
  return `[${'█'.repeat(filled)}${'░'.repeat(PROGRESS_BAR_CELLS - filled)}]`;
}

function formatWindow(window: Limit): string {
  if ('limitReached' in window) return `${window.group} exhausted`;
  const group = window.group === undefined ? '' : `${window.group}: `;
  const reset =
    window.resetAt === undefined
      ? 'reset time unknown'
      : `resets ${new Date(window.resetAt).toLocaleString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
          timeZoneName: 'short',
        })}`;
  const percent = percentFormat.format(window.remainingPercent);
  const remaining =
    percent === '0' && window.remainingPercent > 0 ? '<0.01' : percent;
  return `${group}${formatDuration(window.durationSeconds)} — ${formatProgressBar(window.remainingPercent)} ${remaining}% remaining\n  ${reset}`;
}

function errorMessage(error: unknown): string {
  return typeof error !== 'object' || error === null || !('type' in error)
    ? limitErrors.unavailable
    : (errorMessages.get(error.type) ?? limitErrors.unavailable);
}

async function getMessage(context: Plugin.Context): Promise<string> {
  const location = context.location ?? context.data.location.default();
  try {
    const { windows } = await context.client
      .rpc(codexPeek)
      .limits({}, { location, signal: AbortSignal.timeout(RPC_TIMEOUT_MS) });
    return windows.length === 0
      ? 'Codex reported no subscription windows.'
      : windows.map((window) => formatWindow(window)).join('\n');
  } catch (error) {
    return errorMessage(error);
  }
}

export default Plugin.define({
  id: 'codex-peek.tui',
  setup(context): void {
    context.keymap.layer(() => ({
      mode: 'global',
      commands: [
        {
          id: 'codex-peek.limits',
          title: 'Show Codex subscription limits',
          slash: { name: 'codex-peek', aliases: ['peek'] },
          palette: true,
          run: async (): Promise<void> => {
            const message = await getMessage(context);
            await context.ui.dialog.alert({
              title: 'Codex subscription limits',
              message,
            });
          },
        },
      ],
    }));
  },
});
