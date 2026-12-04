interface LimitWindow {
  durationSeconds: number;
  remainingPercent: number;
  resetAt?: number;
  group?: string;
}

export type Limit = LimitWindow | { limitReached: true; group: string };

type ParsedWindows = Limit[] | undefined;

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
 * @returns The valid windows, known exhaustion, or undefined for an unrecognized group.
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
  return windows.length > 0
    ? windows
    : parseGroupWithoutWindows(input, group ?? 'Main quota');
}

/**
 * Retain an explicit exhaustion status even when no windows can be displayed.
 * @param input - The group to check.
 * @param group - The name to display for the group.
 * @returns The exhaustion status, an empty group, or undefined for malformed data.
 */
function parseGroupWithoutWindows(
  input: Record<string, unknown>,
  group: string,
): ParsedWindows {
  if (input['limit_reached'] === true) return [{ limitReached: true, group }];
  const hasWindowFields =
    Object.hasOwn(input, 'primary_window') ||
    Object.hasOwn(input, 'secondary_window');
  const hasStatus = [input['allowed'], input['limit_reached']].every(
    (flag) => typeof flag === 'boolean',
  );
  const hasNoWindows = [
    input['primary_window'],
    input['secondary_window'],
  ].every((window) => window === null || window === undefined);
  return hasNoWindows && (hasWindowFields || hasStatus) ? [] : undefined;
}

/**
 * Use the backend's additional limit name, or its metered feature identifier.
 * @param input - An additional rate limit.
 * @returns The valid windows, or undefined if the group is unrecognized.
 */
function parseAdditional(input: unknown): ParsedWindows {
  if (!isObject(input)) return;
  const rateLimit = input['rate_limit'];
  for (const label of [input['limit_name'], input['metered_feature']]) {
    if (typeof label === 'string' && label.trim() !== '') {
      return rateLimit === undefined ? [] : parseGroup(rateLimit, label);
    }
  }
  return parseGroup(rateLimit, 'Additional quota');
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
