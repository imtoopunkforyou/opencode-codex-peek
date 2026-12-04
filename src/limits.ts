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

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resetMilliseconds(seconds: unknown): number | undefined {
  if (typeof seconds !== 'number' || seconds <= 0) return undefined;
  const milliseconds = seconds * MILLISECONDS_PER_SECOND;
  return milliseconds <= MAX_DATE_MILLISECONDS ? milliseconds : undefined;
}

function isDuration(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isPercentage(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= FULL_PERCENT;
}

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

function parseGroup(input: unknown, group?: string): ParsedWindows {
  if (input === null) return [];
  if (!isObject(input)) return;
  const primary = input['primary_window'];
  const secondary = input['secondary_window'];
  const windows = [
    ...parseWindow(primary, group),
    ...parseWindow(secondary, group),
  ];
  if (input['limit_reached'] === true) {
    return [{ limitReached: true, group: group ?? 'Main quota' }, ...windows];
  }
  return windows.length > 0 ? windows : parseGroupWithoutWindows(input);
}

function parseGroupWithoutWindows(
  input: Record<string, unknown>,
): ParsedWindows {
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

function combineGroups(groups: ParsedWindows[]): ParsedWindows {
  const windows = groups.flatMap((group) => group ?? []);
  return windows.length > 0 ||
    (groups.length > 0 && groups.every((group) => group !== undefined))
    ? windows
    : undefined;
}

function parseAdditionalGroups(input: unknown): ParsedWindows {
  if (input === null) return [];
  if (!Array.isArray(input)) return;
  return input.length === 0
    ? []
    : combineGroups(input.map((group) => parseAdditional(group)));
}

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
