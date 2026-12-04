export interface LimitWindow {
  durationSeconds: number;
  remainingPercent: number;
  resetAt?: number;
  group?: string;
}

const FULL_PERCENT = 100;
const MILLISECONDS_PER_SECOND = 1000;
const MAX_DATE_MILLISECONDS = 8.64e15;

/**
 * Narrow an untrusted JSON object before reading its fields.
 * @param value - The value to inspect.
 * @returns Whether the value is a JSON object.
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Convert an absolute Unix timestamp, if present and representable.
 * @param seconds - The upstream reset value.
 * @returns Unix milliseconds, if known.
 */
function resetMilliseconds(seconds: unknown): number | undefined {
  if (typeof seconds !== 'number' || seconds <= 0) return undefined;
  const milliseconds = seconds * MILLISECONDS_PER_SECOND;
  return milliseconds <= MAX_DATE_MILLISECONDS ? milliseconds : undefined;
}

/**
 * Check that the duration is a positive integer in seconds.
 * @param value - The upstream window length.
 * @returns Whether the length is valid.
 */
function isDuration(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/**
 * Check that the used percentage is in the inclusive range 0–100.
 * @param value - The upstream used percentage.
 * @returns Whether the percentage is valid.
 */
function isPercentage(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= FULL_PERCENT;
}

/**
 * Keep a window with a known duration and valid used percentage.
 * @param input - An upstream quota window.
 * @param group - The name of an additional quota group, if present.
 * @returns Zero or one normalized windows.
 */
function parseWindow(input: unknown, group?: string): LimitWindow[] {
  if (!isObject(input)) return [];
  const { limit_window_seconds: duration, used_percent: used } = input;
  if (!isDuration(duration) || !isPercentage(used)) return [];
  const resetAt = resetMilliseconds(input['reset_at']);
  return [
    {
      durationSeconds: duration,
      remainingPercent: FULL_PERCENT - used,
      ...(resetAt !== undefined && { resetAt }),
      ...(group !== undefined && { group }),
    },
  ];
}

/**
 * Read primary and secondary windows without assuming their durations.
 * @param input - The group containing the windows.
 * @param group - The name of an additional quota group, if present.
 * @returns The valid windows from this group.
 */
function parseGroup(input: unknown, group?: string): LimitWindow[] {
  if (!isObject(input)) return [];
  return [
    ...parseWindow(input['primary_window'], group),
    ...parseWindow(input['secondary_window'], group),
  ];
}

/**
 * Use the backend's additional limit name, or its metered feature identifier.
 * @param input - An additional rate limit.
 * @returns The valid windows from this group.
 */
function parseAdditional(input: unknown): LimitWindow[] {
  if (!isObject(input)) return [];
  const name = input['limit_name'];
  const feature = input['metered_feature'];
  if (typeof name === 'string' && name.trim() !== '')
    return parseGroup(input['rate_limit'], name);
  if (typeof feature === 'string' && feature.trim() !== '')
    return parseGroup(input['rate_limit'], feature);
  return parseGroup(input['rate_limit']);
}

/**
 * Extract subscription windows from the Codex usage response.
 * @param input - The decoded response body.
 * @returns The valid windows; unrelated fields are discarded.
 */
export function parseLimits(input: unknown): LimitWindow[] {
  if (!isObject(input)) return [];
  const additional: unknown = input['additional_rate_limits'];
  return [
    ...parseGroup(input['rate_limit']),
    ...(Array.isArray(additional)
      ? additional.flatMap((group) => parseAdditional(group))
      : []),
  ];
}
