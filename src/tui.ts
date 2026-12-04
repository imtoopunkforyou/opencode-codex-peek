import { Plugin } from '@opencode/plugin/tui';

import type { Limit } from './limits.js';
import { codexPeek, limitErrors } from './rpc.js';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86400;
const RPC_TIMEOUT_MS = 8000;
const errorMessages = new Map<unknown, string>(Object.entries(limitErrors));
const percentFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

/**
 * Display the actual window duration in the largest exact unit.
 * @param seconds - The quota window length.
 * @returns A short duration label.
 */
function formatDuration(seconds: number): string {
  if (seconds % SECONDS_PER_DAY === 0)
    return `${String(seconds / SECONDS_PER_DAY)}d`;
  if (seconds % SECONDS_PER_HOUR === 0)
    return `${String(seconds / SECONDS_PER_HOUR)}h`;
  if (seconds % SECONDS_PER_MINUTE === 0)
    return `${String(seconds / SECONDS_PER_MINUTE)}m`;
  return `${String(seconds)}s`;
}

/**
 * Format a quota, retaining the group and the local reset time.
 * @param window - The subscription window or exhaustion status to display.
 * @returns A line of dialog text.
 */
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
  return `${group}${formatDuration(window.durationSeconds)} — ${remaining}% remaining · ${reset}`;
}

/**
 * Only display known messages; transport errors can contain arbitrary text.
 * @param error - The RPC or transport error.
 * @returns Safe dialog text.
 */
function errorMessage(error: unknown): string {
  return typeof error !== 'object' || error === null || !('type' in error)
    ? limitErrors.unavailable
    : (errorMessages.get(error.type) ?? limitErrors.unavailable);
}

/**
 * Get limits at the current location without modifying a chat.
 * @param context - The active TUI context.
 * @returns The subscription limit summary or an explanation of the failure.
 */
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
  /**
   * Register the slash command for the lifetime of the plugin.
   * @param context - The TUI plugin context.
   */
  setup(context): void {
    context.keymap.layer(() => ({
      mode: 'global',
      commands: [
        {
          id: 'codex-peek.limits',
          title: 'Show Codex subscription limits',
          slash: { name: 'codex-peek', aliases: ['peek'] },
          palette: true,
          /**
           * Fetch and display the current limits on demand.
           */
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
