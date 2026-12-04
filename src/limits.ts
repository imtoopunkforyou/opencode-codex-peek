export interface LimitWindow {
  durationSeconds: number;
  remainingPercent: number;
  resetAt?: number;
  group?: string;
}

type ParsedWindows = LimitWindow[] | undefined;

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
 * @returns The valid windows, or undefined if the group is unrecognized.
 */
function parseGroup(input: unknown, group?: string): ParsedWindows {
  if (input === null) return [];
  if (!isObject(input)) return;
  const primary = input['primary_window'];
  const secondary = input['secondary_window'];
  const windows = [
    ...parseWindow(primary, group),
    ...parseWindow(secondary, group),
  ];
  if (windows.length > 0) return windows;
  return isEmptyGroup(input) ? windows : undefined;
}

/**
 * Recognize a limit group whose windows are absent or explicitly null.
 * @param input - The group to check.
 * @returns Whether the group explicitly describes no windows.
 */
function isEmptyGroup(input: Record<string, unknown>): boolean {
  const hasLimitFields =
    Object.hasOwn(input, 'primary_window') ||
    Object.hasOwn(input, 'secondary_window') ||
    (typeof input['allowed'] === 'boolean' &&
      typeof input['limit_reached'] === 'boolean');
  return (
    hasLimitFields &&
    [input['primary_window'], input['secondary_window']].every(
      (window) => window === null || window === undefined,
    )
  );
}

/**
 * Use the backend's additional limit name, or its metered feature identifier.
 * @param input - An additional rate limit.
 * @returns The valid windows, or undefined if the group is unrecognized.
 */
function parseAdditional(input: unknown): ParsedWindows {
  if (!isObject(input)) return;
  const name = input['limit_name'];
  const feature = input['metered_feature'];
  if (typeof name === 'string' && name.trim() !== '')
    return parseGroup(input['rate_limit'], name);
  if (typeof feature === 'string' && feature.trim() !== '')
    return parseGroup(input['rate_limit'], feature);
  return parseGroup(input['rate_limit']);
}

/**
 * Preserve valid windows even if other groups fail to parse.
 * @param groups - The parsed groups present in the response.
 * @returns The valid windows, or undefined for absent or malformed data.
 */
function combineGroups(groups: ParsedWindows[]): ParsedWindows {
  const windows = groups.flatMap((group) => group ?? []);
  return windows.length > 0 ||
    (groups.length > 0 && groups.every((group) => group !== undefined))
    ? windows
    : undefined;
}

/**
 * Parse the optional list of additional limits.
 * @param input - The upstream list or null.
 * @returns The valid windows, or undefined if the list is unrecognized.
 */
function parseAdditionalGroups(input: unknown): ParsedWindows {
  if (input === null) return [];
  if (!Array.isArray(input)) return;
  return input.length === 0
    ? []
    : combineGroups(input.map((group) => parseAdditional(group)));
}

/**
 * Extract subscription windows from the Codex usage response.
 * @param input - The decoded response body.
 * @returns The valid windows, or undefined if no quota data can be recognized.
 */
export function parseLimits(input: unknown): ParsedWindows {
  if (!isObject(input)) return;
  const groups: ParsedWindows[] = [];
  if (Object.hasOwn(input, 'rate_limit'))
    groups.push(parseGroup(input['rate_limit']));
  if (Object.hasOwn(input, 'code_review_rate_limit')) {
    groups.push(parseGroup(input['code_review_rate_limit'], 'Code review'));
  }
  if (Object.hasOwn(input, 'additional_rate_limits')) {
    groups.push(parseAdditionalGroups(input['additional_rate_limits']));
  }
  if (typeof input['plan_type'] === 'string') groups.push([]);
  return combineGroups(groups);
}
