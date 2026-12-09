import assert from "node:assert/strict";
import test from "node:test";
import {
  addDaysToParts,
  calendarEventView,
  calendarListOf,
  calendarBoundary,
  eventListOf,
  eventSnapshotOf,
  filterSlotsByDuration,
  freeGapsFromBusy,
  freeSlotsOf,
  formatWallTime,
  minutesBetween,
  normalizeCalendarDateTime,
  parseDateOnly,
  parseOffsetDateTime,
  parseWallDateTime,
  singleEventOf,
  snapshotChanged,
} from "./calendar-utils.js";

const PARIS = "Europe/Paris";

test("a date-only start is local midnight and a date-only end is the next local midnight", () => {
  const start = calendarBoundary("2026-11-13", PARIS);
  const end = calendarBoundary("2026-11-13", PARIS, true);
  assert.equal(start?.toISOString(), "2026-11-12T23:00:00.000Z");
  assert.equal(end?.toISOString(), "2026-11-13T23:00:00.000Z");
});

test("a date-only range crosses a DST change at local midnight", () => {
  // Paris switches to summer time at 02:00 on 29 March 2026
  const start = calendarBoundary("2026-03-29", PARIS);
  const end = calendarBoundary("2026-03-29", PARIS, true);
  assert.equal(start?.toISOString(), "2026-03-28T23:00:00.000Z");
  assert.equal(end?.toISOString(), "2026-03-29T22:00:00.000Z");
});

test("an offset date-time keeps its instant instead of becoming an end-of-day bound", () => {
  const end = calendarBoundary("2026-11-13T15:00:00+01:00", PARIS, true);
  assert.equal(end?.toISOString(), "2026-11-13T14:00:00.000Z");
});

test("impossible dates and malformed values are rejected", () => {
  assert.equal(parseDateOnly("2026-02-31"), null);
  assert.equal(parseDateOnly("2026-13-01"), null);
  assert.equal(parseDateOnly("13/11/2026"), null);
  assert.equal(parseWallDateTime("2026-02-31T10:00"), null);
  assert.equal(parseWallDateTime("2026-11-13"), null);
  assert.equal(parseWallDateTime("2026-11-13T24:00"), null);
  assert.equal(calendarBoundary("soon", PARIS), null);
});

test("wall times and offset times normalize into the requested zone", () => {
  const wall = normalizeCalendarDateTime("2026-11-13T15:00", PARIS);
  assert.equal(wall?.date.toISOString(), "2026-11-13T14:00:00.000Z");
  assert.equal(wall ? formatWallTime(wall.wall) : null, "2026-11-13T15:00");

  const offset = normalizeCalendarDateTime("2026-11-13T15:00:00+01:00", PARIS);
  assert.equal(offset ? formatWallTime(offset.wall) : null, "2026-11-13T15:00");
  assert.equal(offset?.date.toISOString(), "2026-11-13T14:00:00.000Z");

  const utc = parseOffsetDateTime("2026-11-13T14:00:00Z");
  assert.equal(utc?.toISOString(), "2026-11-13T14:00:00.000Z");
  assert.equal(parseOffsetDateTime("2026-11-13T15:00"), null);
});

test("adding days keeps the local wall time across month and year boundaries", () => {
  const parts = { year: 2026, month: 12, day: 31, hour: 9, minute: 30, second: 0 };
  assert.deepEqual(addDaysToParts(parts, 1), {
    year: 2027,
    month: 1,
    day: 1,
    hour: 9,
    minute: 30,
    second: 0,
  });
});

test("durations are measured in whole minutes", () => {
  const start = new Date("2026-11-13T09:00:00Z");
  const end = new Date("2026-11-13T10:30:00Z");
  assert.equal(minutesBetween(start, end), 90);
});

test("event lists unwrap the response_data and event_data wrappers", () => {
  const event = { id: "evt_1", summary: "Standup", start: { dateTime: "2026-11-13T09:00:00Z" } };
  assert.equal(eventListOf({ response_data: { items: [event] } }).length, 1);
  assert.equal(eventListOf({ event_data: [event] }).length, 1);
  assert.equal(eventListOf({ response_data: { event_data: [event] } }).length, 1);
  assert.equal(eventListOf({ items: [] }).length, 0);
  assert.equal(eventListOf(null).length, 0);
});

test("a single event is found under the usual single-event wrappers", () => {
  const event = { id: "evt_1", summary: "Dentist", start: { dateTime: "2026-11-13T09:00:00Z" } };
  assert.equal(singleEventOf({ response_data: event })?.id, "evt_1");
  assert.equal(singleEventOf({ response_data: { event_data: [event] } })?.id, "evt_1");
  assert.equal(singleEventOf({ event })?.["id"], "evt_1");
  assert.equal(singleEventOf({ nope: true }), null);
});

test("timed events are shown in the user's timezone", () => {
  const event = {
    id: "evt_1",
    summary: "Standup",
    start: { dateTime: "2026-11-13T14:00:00Z", timeZone: "UTC" },
    end: { dateTime: "2026-11-13T14:30:00Z", timeZone: "UTC" },
    location: "Room 2",
    attendees: [{ email: "a@example.com", displayName: "Ada" }, "not-an-email"],
  };
  const view = calendarEventView(event, PARIS, "primary");
  assert.equal(view.start, "2026-11-13T15:00");
  assert.equal(view.end, "2026-11-13T15:30");
  assert.equal(view.allDay, false);
  assert.equal(view.timezone, PARIS);
  assert.deepEqual(view.attendees, [{ email: "a@example.com", name: "Ada" }]);
  assert.equal(view.calendarId, "primary");
});

test("all-day events read as dates and are flagged", () => {
  const event = {
    id: "evt_2",
    summary: "Holiday",
    start: { date: "2026-11-13" },
    end: { date: "2026-11-14" },
  };
  const view = calendarEventView(event, PARIS, "primary");
  assert.equal(view.allDay, true);
  assert.equal(view.start, "2026-11-13");
  assert.equal(view.end, "2026-11-14");
  assert.equal(view.timezone, null);
});

test("snapshots keep raw times, the event timezone and attendee emails", () => {
  const event = {
    id: "evt_1",
    etag: '"abc"',
    updated: "2026-11-12T10:00:00Z",
    summary: "Standup",
    start: { dateTime: "2026-11-13T09:00:00+01:00", timeZone: PARIS },
    end: { dateTime: "2026-11-13T09:30:00+01:00", timeZone: PARIS },
    attendees: [{ email: "a@example.com" }, { email: "b@example.com" }],
  };
  const snapshot = eventSnapshotOf(event, PARIS);
  assert.equal(snapshot.etag, '"abc"');
  assert.equal(snapshot.start, "2026-11-13T09:00:00+01:00");
  assert.equal(snapshot.timezone, PARIS);
  assert.deepEqual(snapshot.attendees, ["a@example.com", "b@example.com"]);
});

test("snapshot comparison notices etag, updated and time changes", () => {
  const base = {
    etag: '"one"',
    updated: "2026-11-12T10:00:00Z",
    summary: "Standup",
    start: "2026-11-13T09:00:00+01:00",
    end: "2026-11-13T09:30:00+01:00",
    timezone: PARIS,
    attendees: [],
  };
  assert.equal(snapshotChanged(base, { ...base }), false);
  assert.equal(snapshotChanged(base, { ...base, etag: '"two"' }), true);
  assert.equal(
    snapshotChanged({ ...base, etag: null }, { ...base, etag: null, updated: "2026-11-12T11:00:00Z" }),
    true,
  );
  assert.equal(
    snapshotChanged(
      { ...base, etag: null, updated: null },
      { ...base, etag: null, updated: null, start: "2026-11-13T10:00:00+01:00" },
    ),
    true,
  );
});

test("calendar lists unwrap ids, names, roles and timezones", () => {
  const calendars = calendarListOf({
    calendars: [
      { id: "primary", summary: "Me", primary: true, accessRole: "owner", timeZone: PARIS },
      { id: "work", summary: "Work" },
    ],
  });
  assert.equal(calendars.length, 2);
  assert.deepEqual(calendars[0], {
    id: "primary",
    summary: "Me",
    primary: true,
    accessRole: "owner",
    timeZone: PARIS,
  });
  assert.equal(calendars[1]?.primary, false);
});

test("free slots are collected from the free keys and busy is kept too", () => {
  const { free, busy } = freeSlotsOf({
    response_data: {
      calendars: {
        primary: {
          free: [{ start: "2026-11-13T09:00:00Z", end: "2026-11-13T10:00:00Z" }],
          busy: [{ start: "2026-11-13T10:00:00Z", end: "2026-11-13T11:00:00Z" }],
        },
      },
    },
  });
  assert.deepEqual(free, [
    { start: "2026-11-13T09:00:00Z", end: "2026-11-13T10:00:00Z" },
  ]);
  assert.deepEqual(busy, [
    { start: "2026-11-13T10:00:00Z", end: "2026-11-13T11:00:00Z" },
  ]);
});

test("a bare array of free slots is understood", () => {
  const { free } = freeSlotsOf([
    { start: "2026-11-13T09:00:00Z", end: "2026-11-13T10:00:00Z" },
  ]);
  assert.equal(free.length, 1);
});

test("busy blocks are turned into gaps inside the requested range", () => {
  const gaps = freeGapsFromBusy(
    [
      { start: "2026-11-13T09:30:00Z", end: "2026-11-13T10:00:00Z" },
      { start: "2026-11-13T11:00:00Z", end: "2026-11-13T11:30:00Z" },
    ],
    new Date("2026-11-13T09:00:00Z"),
    new Date("2026-11-13T12:00:00Z"),
  );
  assert.deepEqual(
    gaps.map((gap) => `${gap.start}/${gap.end}`),
    [
      "2026-11-13T09:00:00.000Z/2026-11-13T09:30:00.000Z",
      "2026-11-13T10:00:00.000Z/2026-11-13T11:00:00.000Z",
      "2026-11-13T11:30:00.000Z/2026-11-13T12:00:00.000Z",
    ],
  );
});

test("overlapping busy blocks are merged before gaps are computed", () => {
  const gaps = freeGapsFromBusy(
    [
      { start: "2026-11-13T09:30:00Z", end: "2026-11-13T10:30:00Z" },
      { start: "2026-11-13T10:00:00Z", end: "2026-11-13T11:00:00Z" },
    ],
    new Date("2026-11-13T09:00:00Z"),
    new Date("2026-11-13T12:00:00Z"),
  );
  assert.deepEqual(
    gaps.map((gap) => `${gap.start}/${gap.end}`),
    [
      "2026-11-13T09:00:00.000Z/2026-11-13T09:30:00.000Z",
      "2026-11-13T11:00:00.000Z/2026-11-13T12:00:00.000Z",
    ],
  );
});

test("free slots shorter than the requested meeting are filtered out", () => {
  const slots = filterSlotsByDuration(
    [
      { start: "2026-11-13T09:00:00Z", end: "2026-11-13T09:15:00Z" },
      { start: "2026-11-13T10:00:00Z", end: "2026-11-13T10:30:00Z" },
    ],
    30,
  );
  assert.equal(slots.length, 1);
  assert.equal(slots[0]?.start, "2026-11-13T10:00:00Z");
});
