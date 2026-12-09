import { formatInZone, wallTimeToDate, zonedParts, type ZonedParts } from "./reminder-schedule.js";

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const WALL_DATETIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const OFFSET_DATETIME =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i;

const pad = (value: number, size = 2) => String(value).padStart(size, "0");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isRealDate = (year: number, month: number, day: number) => {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const isValidWall = (parts: ZonedParts) =>
  isRealDate(parts.year, parts.month, parts.day) &&
  parts.hour >= 0 &&
  parts.hour <= 23 &&
  parts.minute >= 0 &&
  parts.minute <= 59 &&
  parts.second >= 0 &&
  parts.second <= 59;

/** `YYYY-MM-DDTHH:mm` (or with seconds) in the user's wall-clock time */
export const formatWallTime = (parts: ZonedParts, withSeconds = false): string => {
  const base = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
  return withSeconds ? `${base}:${pad(parts.second)}` : base;
};

export const parseDateOnly = (raw: string): ZonedParts | null => {
  const match = DATE_ONLY.exec(raw.trim());
  if (!match) return null;
  const parts: ZonedParts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: 0,
    minute: 0,
    second: 0,
  };
  return isValidWall(parts) ? parts : null;
};

/** A naive local date-time: no Z and no offset */
export const parseWallDateTime = (raw: string): ZonedParts | null => {
  const match = WALL_DATETIME.exec(raw.trim());
  if (!match) return null;
  const parts: ZonedParts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] ?? "0"),
  };
  return isValidWall(parts) ? parts : null;
};

/** A date-time that already carries a timezone (Z or an offset) */
export const parseOffsetDateTime = (raw: string): Date | null => {
  const text = raw.trim();
  if (!OFFSET_DATETIME.test(text)) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const addDaysToParts = (parts: ZonedParts, days: number): ZonedParts => {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
};

export const addMinutes = (date: Date, minutes: number): Date =>
  new Date(date.getTime() + minutes * 60 * 1000);

/**
 * Reads a tool date argument. Writes take a wall-clock time such as 2026-11-13T15:00; reads also
 * accept a date-only value, which means local midnight (or the next local midnight for an end bound)
 */
export const normalizeCalendarDateTime = (
  raw: string,
  timeZone: string
): { wall: ZonedParts; date: Date } | null => {
  const text = raw.trim();
  const offset = parseOffsetDateTime(text);
  if (offset) return { wall: zonedParts(offset, timeZone), date: offset };
  const wall = parseWallDateTime(text);
  if (!wall) return null;
  return { wall, date: wallTimeToDate(wall, timeZone) };
};

/** Converts a date or date-time argument to the instant a Google Calendar range bound expects */
export const calendarBoundary = (raw: string, timeZone: string, end = false): Date | null => {
  const text = raw.trim();
  const dateOnly = parseDateOnly(text);
  if (dateOnly) {
    const wall = end ? addDaysToParts(dateOnly, 1) : dateOnly;
    return wallTimeToDate(wall, timeZone);
  }
  return normalizeCalendarDateTime(text, timeZone)?.date ?? null;
};

export const minutesBetween = (start: Date, end: Date): number =>
  Math.round((end.getTime() - start.getTime()) / 60_000);

const stripHtml = (raw: string) =>
  raw
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const limitText = (raw: unknown, limit: number): string | null => {
  if (typeof raw !== "string") return null;
  const text = stripHtml(raw);
  if (!text) return null;
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
};

/** Some action outputs arrive as a JSON string; parse only object/array shaped strings */
const maybeJson = (value: unknown): unknown => {
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (!text.startsWith("{") && !text.startsWith("[")) return value;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return value;
  }
};

/** Unwraps the `response_data` wrapper Composio puts around several action results */
export const unwrapCalendarResponse = (data: unknown): unknown => {
  let current = maybeJson(data);
  for (let depth = 0; depth < 3; depth++) {
    if (!isRecord(current) || current.response_data === undefined) break;
    current = maybeJson(current.response_data);
  }
  return current;
};

const findEvent = (node: unknown, depth: number): Record<string, unknown> | null => {
  if (depth > 5 || !node) return null;
  if (typeof node === "string") {
    const parsed = maybeJson(node);
    return parsed === node ? null : findEvent(parsed, depth + 1);
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findEvent(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isRecord(node)) return null;
  if (
    (typeof node.id === "string" || typeof node.eventId === "string") &&
    (isRecord(node.start) || typeof node.start === "string" || typeof node.summary === "string")
  ) {
    return node;
  }
  for (const key of ["event", "event_data", "eventData", "items", "events", "response_data", "data"]) {
    const found = findEvent(node[key], depth + 1);
    if (found) return found;
  }
  return null;
};

/** One event from EVENTS_GET / CREATE_EVENT / PATCH_EVENT, tolerating the wrapper variations */
export const singleEventOf = (data: unknown): Record<string, unknown> | null =>
  findEvent(unwrapCalendarResponse(data), 0);

const arrayAt = (node: unknown, depth = 0): Array<Record<string, unknown>> => {
  if (depth > 4 || !node) return [];
  const parsed = maybeJson(node);
  if (parsed !== node) return arrayAt(parsed, depth + 1);
  if (Array.isArray(node)) return node.filter(isRecord);
  if (!isRecord(node)) return [];
  for (const key of ["items", "events", "event_data", "eventData", "data", "response_data"]) {
    const value = node[key];
    if (Array.isArray(value)) return value.filter(isRecord);
    const nested = arrayAt(value, depth + 1);
    if (nested.length > 0) return nested;
  }
  return [];
};

/** Events from EVENTS_LIST / FIND_EVENT, across the shapes Composio has returned */
export const eventListOf = (data: unknown): Array<Record<string, unknown>> => {
  const root = unwrapCalendarResponse(data);
  const direct = arrayAt(root);
  if (direct.length > 0) return direct;
  // A single event response still becomes a one-item list for callers
  const single = singleEventOf(root);
  return single ? [single] : [];
};

export type CalendarEventView = {
  id: string | null;
  title: string;
  start: string | null;
  end: string | null;
  allDay: boolean;
  timezone: string | null;
  location: string | null;
  description: string | null;
  attendees: Array<{ email: string; name?: string; status?: string }>;
  calendarId: string | null;
  htmlLink: string | null;
  recurring: boolean;
};

const rawStart = (event: Record<string, unknown>) => {
  const start = event.start;
  if (isRecord(start)) {
    if (typeof start.dateTime === "string") return { value: start.dateTime, allDay: false };
    if (typeof start.date === "string") return { value: start.date, allDay: true };
  }
  if (typeof event.start === "string") return { value: event.start, allDay: false };
  return null;
};

const endOf = (event: Record<string, unknown>) => {
  const end = event.end;
  if (isRecord(end)) {
    if (typeof end.dateTime === "string") return end.dateTime;
    if (typeof end.date === "string") return end.date;
  }
  return typeof event.end === "string" ? event.end : null;
};

const dateTimeInZone = (raw: string, timeZone: string): string | null => {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return formatWallTime(zonedParts(date, timeZone));
};

const attendeesOf = (event: Record<string, unknown>, limit = 10) => {
  const list = Array.isArray(event.attendees) ? event.attendees : [];
  const result: CalendarEventView["attendees"] = [];
  for (const item of list) {
    if (typeof item === "string" && item.includes("@")) {
      result.push({ email: item });
    } else if (isRecord(item) && typeof item.email === "string") {
      result.push({
        email: item.email,
        ...(typeof item.displayName === "string" ? { name: item.displayName } : {}),
        ...(typeof item.responseStatus === "string" ? { status: item.responseStatus } : {}),
      });
    }
    if (result.length >= limit) break;
  }
  return result;
};

/** Compact event shape for the model: no etags, conference data, or giant descriptions */
export const calendarEventView = (
  event: Record<string, unknown>,
  timeZone: string,
  calendarId: string | null = null
): CalendarEventView => {
  const start = rawStart(event);
  const end = endOf(event);
  const allDay = start?.allDay ?? false;
  const startValue = start
    ? allDay
      ? start.value
      : dateTimeInZone(start.value, timeZone) ?? start.value
    : null;
  const endValue = end ? (allDay ? end : dateTimeInZone(end, timeZone) ?? end) : null;
  return {
    id: typeof event.id === "string" ? event.id : typeof event.eventId === "string" ? event.eventId : null,
    title: typeof event.summary === "string" && event.summary.trim() ? event.summary : "(no title)",
    start: startValue,
    end: endValue,
    allDay,
    // Start/end above are already formatted in the user's zone; this labels that zone
    timezone: allDay ? null : timeZone,
    location: typeof event.location === "string" && event.location.trim() ? event.location : null,
    description: limitText(event.description, 240),
    attendees: attendeesOf(event),
    calendarId,
    htmlLink: typeof event.htmlLink === "string" ? event.htmlLink : null,
    recurring: Boolean(event.recurringEventId || event.recurrence),
  };
};

export type CalendarEventSnapshot = {
  etag: string | null;
  updated: string | null;
  summary: string | null;
  start: string | null;
  end: string | null;
  timezone: string | null;
  attendees: string[];
};

export const eventSnapshotOf = (
  event: Record<string, unknown>,
  fallbackTimeZone: string
): CalendarEventSnapshot => {
  const start = rawStart(event);
  const startZone = isRecord(event.start) && typeof event.start.timeZone === "string"
    ? event.start.timeZone
    : fallbackTimeZone;
  return {
    etag: typeof event.etag === "string" ? event.etag : null,
    updated: typeof event.updated === "string" ? event.updated : null,
    summary: typeof event.summary === "string" ? event.summary : null,
    start: start?.value ?? null,
    end: endOf(event),
    timezone: startZone,
    attendees: attendeesOf(event, 50).map((attendee) => attendee.email),
  };
};

const sameTime = (before: string | null, after: string | null): boolean => {
  if (before === after) return true;
  if (!before || !after) return false;
  const a = new Date(before).getTime();
  const b = new Date(after).getTime();
  return !Number.isNaN(a) && !Number.isNaN(b) && a === b;
};

/** True when the event moved or changed since the proposal the user approved */
export const snapshotChanged = (
  before: CalendarEventSnapshot,
  after: CalendarEventSnapshot
): boolean => {
  if (before.etag && after.etag) return before.etag !== after.etag;
  if (before.updated && after.updated) return before.updated !== after.updated;
  return (
    before.summary !== after.summary ||
    !sameTime(before.start, after.start) ||
    !sameTime(before.end, after.end)
  );
};

export type CalendarListEntry = {
  id: string | null;
  summary: string | null;
  primary: boolean;
  accessRole: string | null;
  timeZone: string | null;
};

export const calendarListOf = (data: unknown): CalendarListEntry[] => {
  const root = unwrapCalendarResponse(data);
  const arrays: unknown[] = [];
  const collect = (node: unknown, depth: number) => {
    if (depth > 3 || !node) return;
    const parsed = maybeJson(node);
    if (parsed !== node) {
      collect(parsed, depth + 1);
      return;
    }
    if (Array.isArray(node)) {
      arrays.push(node);
      return;
    }
    if (!isRecord(node)) return;
    for (const key of ["calendars", "items", "calendar_list", "calendarList", "data", "response_data"]) {
      collect(node[key], depth + 1);
    }
  };
  collect(root, 0);
  const list = arrays.find((value) => Array.isArray(value) && value.length > 0) as
    | Array<Record<string, unknown>>
    | undefined;
  return (list ?? []).filter(isRecord).map((item) => ({
    id: typeof item.id === "string" ? item.id : null,
    summary: typeof item.summary === "string" ? item.summary : null,
    primary: item.primary === true,
    accessRole: typeof item.accessRole === "string" ? item.accessRole : null,
    timeZone: typeof item.timeZone === "string" ? item.timeZone : null,
  }));
};

export type CalendarInterval = { start: string; end: string };

const intervalOf = (value: unknown): CalendarInterval | null => {
  if (!isRecord(value)) return null;
  const start = isRecord(value.start)
    ? (value.start.dateTime ?? value.start.date)
    : value.start;
  const end = isRecord(value.end) ? (value.end.dateTime ?? value.end.date) : value.end;
  if (typeof start !== "string" || typeof end !== "string") return null;
  if (Number.isNaN(new Date(start).getTime()) || Number.isNaN(new Date(end).getTime())) return null;
  return { start, end };
};

const collectAnyIntervals = (
  node: unknown,
  out: CalendarInterval[],
  depth: number,
  seen: Set<object>
) => {
  if (!node || depth > 7) return;
  const parsed = maybeJson(node);
  if (parsed !== node) {
    collectAnyIntervals(parsed, out, depth + 1, seen);
    return;
  }
  if (typeof node !== "object") return;
  if (seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const item of node) {
      const interval = intervalOf(item);
      if (interval) out.push(interval);
      else collectAnyIntervals(item, out, depth + 1, seen);
    }
    return;
  }
  for (const value of Object.values(node as Record<string, unknown>)) {
    collectAnyIntervals(value, out, depth + 1, seen);
  }
};

const collectIntervals = (
  node: unknown,
  matcher: RegExp,
  out: CalendarInterval[],
  depth: number,
  seen: Set<object>
) => {
  if (!node || depth > 7) return;
  const parsed = maybeJson(node);
  if (parsed !== node) {
    collectIntervals(parsed, matcher, out, depth + 1, seen);
    return;
  }
  if (typeof node !== "object") return;
  if (seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const item of node) collectIntervals(item, matcher, out, depth + 1, seen);
    return;
  }
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (matcher.test(key)) {
      if (Array.isArray(value)) {
        const before = out.length;
        for (const item of value) {
          const interval = intervalOf(item);
          if (interval) out.push(interval);
        }
        // The free key sometimes wraps a per-calendar object rather than a plain array
        if (out.length === before) collectAnyIntervals(value, out, depth + 1, seen);
      } else if (isRecord(value) && !intervalOf(value)) {
        collectAnyIntervals(value, out, depth + 1, seen);
      } else {
        const interval = intervalOf(value);
        if (interval) out.push(interval);
      }
    }
    collectIntervals(value, matcher, out, depth + 1, seen);
  }
};

const dedupeIntervals = (intervals: CalendarInterval[]) => {
  const seen = new Set<string>();
  return intervals.filter((interval) => {
    const key = `${interval.start}|${interval.end}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/**
 * Free slots from FIND_FREE_SLOTS. The action returns computed free gaps, but Composio has changed
 * the wrapper before, so look for the usual keys; fall back to busy intervals when needed
 */
export const freeSlotsOf = (
  data: unknown
): { free: CalendarInterval[]; busy: CalendarInterval[] } => {
  const root = unwrapCalendarResponse(data);
  const free: CalendarInterval[] = [];
  const busy: CalendarInterval[] = [];
  const freeMatcher =
    /^(free|free_?slots?|free_?time|available|available_?slots?|availability|open_?slots?|gaps?|slots?)$/i;
  const busyMatcher = /^(busy|busy_?(slots?|intervals?|periods?))$/i;
  collectIntervals(root, freeMatcher, free, 0, new Set());
  collectIntervals(root, busyMatcher, busy, 0, new Set());
  if (free.length === 0 && Array.isArray(root)) {
    for (const item of root) {
      const interval = intervalOf(item);
      if (interval) free.push(interval);
    }
  }
  return { free: dedupeIntervals(free), busy: dedupeIntervals(busy) };
};

/** Turns busy blocks into gaps inside the requested range, so a different response shape still works */
export const freeGapsFromBusy = (
  busy: CalendarInterval[],
  rangeStart: Date,
  rangeEnd: Date
): CalendarInterval[] => {
  const blocks = busy
    .map((interval) => ({
      start: new Date(interval.start),
      end: new Date(interval.end),
    }))
    .filter(
      (block) =>
        !Number.isNaN(block.start.getTime()) &&
        !Number.isNaN(block.end.getTime()) &&
        block.end.getTime() > rangeStart.getTime() &&
        block.start.getTime() < rangeEnd.getTime()
    )
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const merged: Array<{ start: Date; end: Date }> = [];
  for (const block of blocks) {
    const last = merged.at(-1);
    if (last && block.start.getTime() <= last.end.getTime()) {
      if (block.end.getTime() > last.end.getTime()) last.end = block.end;
    } else {
      merged.push({ start: block.start, end: block.end });
    }
  }

  const gaps: CalendarInterval[] = [];
  let cursor = rangeStart;
  for (const block of merged) {
    if (block.start.getTime() > cursor.getTime()) {
      gaps.push({ start: cursor.toISOString(), end: block.start.toISOString() });
    }
    if (block.end.getTime() > cursor.getTime()) cursor = block.end;
  }
  if (rangeEnd.getTime() > cursor.getTime()) {
    gaps.push({ start: cursor.toISOString(), end: rangeEnd.toISOString() });
  }
  return gaps;
};

export const filterSlotsByDuration = (
  slots: CalendarInterval[],
  minimumMinutes: number
): CalendarInterval[] =>
  slots.filter((slot) => {
    const start = new Date(slot.start);
    const end = new Date(slot.end);
    return (
      !Number.isNaN(start.getTime()) &&
      !Number.isNaN(end.getTime()) &&
      minutesBetween(start, end) >= minimumMinutes
    );
  });

export const formatInterval = (
  interval: CalendarInterval,
  timeZone: string
): { start: string; end: string } => {
  const start = new Date(interval.start);
  const end = new Date(interval.end);
  return {
    start: formatWallTime(zonedParts(start, timeZone)),
    end: formatWallTime(zonedParts(end, timeZone)),
  };
};

/** Readable local range for tool output, e.g. "13 Nov 2026, 00:00–23:59" */
export const formatRange = (start: Date, end: Date, timeZone: string): string =>
  `${formatInZone(start, timeZone, { dateStyle: "medium", timeStyle: "short" })} – ${formatInZone(
    end,
    timeZone,
    { dateStyle: "medium", timeStyle: "short" }
  )}`;
