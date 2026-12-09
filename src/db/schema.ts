import type { ModelMessage } from "ai";
import { sql } from "drizzle-orm";
import {
  bigserial,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Every chat platform the assistant is reachable on. `linq` is iMessage through Linq, `web` is
// the dashboard's own chat
export const PLATFORMS = ["telegram", "linq", "web"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const REMINDER_STATUSES = ["pending", "paused", "sent", "canceled", "failed"] as const;
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];

// Links a user's identity on a chat platform to their Clerk user, so inbound messages
// can be scoped to (and rejected for anyone but) a linked account
export const channelIdentifiers = pgTable(
  "channel_identifiers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    // The platform's own user id: Telegram's `from.id`, or the iMessage sender handle (an E.164
    // phone number or an Apple ID email) for Linq
    externalUserId: text("external_user_id").notNull(),
    clerkUserId: text("clerk_user_id").notNull(),
    // Where the assistant can reach this user on the platform, so the dashboard can show reminders
    // to the same conversation. Updated whenever a gated message arrives
    chatId: text("chat_id"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    linkedAt: timestamp("linked_at", { withTimezone: true }).notNull().defaultNow(),
    // When the user was last told to upgrade. Cleared once they are on Pro, which is when the
    // one-time welcome is sent (see channel-gate.ts)
    upgradePromptedAt: timestamp("upgrade_prompted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("channel_identifiers_platform_external_user_id_idx").on(
      table.platform,
      table.externalUserId
    ),
  ]
);

export type ChannelIdentifier = typeof channelIdentifiers.$inferSelect;
export type NewChannelIdentifier = typeof channelIdentifiers.$inferInsert;

// Preferences that follow the user across chat platforms. The timezone is what reminders are
// scheduled in; it is null until the agent asks for it
export const userProfiles = pgTable("user_profiles", {
  clerkUserId: text("clerk_user_id").primaryKey(),
  timezone: text("timezone"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UserProfile = typeof userProfiles.$inferSelect;

// Parts of a user message as the model reads it: text, and files as platform-reserved URLs that
// are resolved to bytes when the model is called (see channel-messages.ts)
export type InboxPart =
  | { type: "text"; text: string }
  | { type: "file"; data: string; mediaType: string; filename?: string };

// Messages the channel gate let through, waiting for the agent. The webhook inserts a row before it
// answers the platform, so a message is never lost between the webhook and the turn that reads it.
// The unique index makes platform redeliveries no-ops
export const chatInbox = pgTable(
  "chat_inbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    externalMessageId: text("external_message_id").notNull(),
    clerkUserId: text("clerk_user_id").notNull(),
    // Where replies go: a Telegram chat id or a Linq chat id, as a string
    chatId: text("chat_id").notNull(),
    parts: jsonb("parts").$type<InboxPart[]>().notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    // The run that is answering this message. A run that fails clears only what it claimed, so
    // messages that arrived meanwhile still get an answer
    claimedBy: text("claimed_by"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("chat_inbox_platform_external_message_id_idx").on(
      table.platform,
      table.externalMessageId
    ),
    index("chat_inbox_pending_idx").on(table.platform, table.clerkUserId, table.processedAt),
  ]
);

// The conversation the model remembers, one per user and platform. Images are stripped before it is
// stored, so it stays text and tool results
export const chatTranscripts = pgTable(
  "chat_transcripts",
  {
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    clerkUserId: text("clerk_user_id").notNull(),
    messages: jsonb("messages").$type<ModelMessage[]>().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.platform, table.clerkUserId] })]
);

// One agent turn at a time per user and platform. A lease, so a run that dies can't block the
// conversation for longer than the lease
export const chatLocks = pgTable(
  "chat_locks",
  {
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    clerkUserId: text("clerk_user_id").notNull(),
    holder: text("holder").notNull(),
    leaseUntil: timestamp("lease_until", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.platform, table.clerkUserId] })]
);

// The "working…" message a platform can show while the agent runs. Telegram deletes it before the
// reply; platforms that can't unsend messages use their own native indicator instead. One per chat
export const chatWorkingMessages = pgTable(
  "chat_working_messages",
  {
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    chatId: text("chat_id").notNull(),
    messageId: text("message_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.platform, table.chatId] })]
);

export const CHAT_MESSAGE_ROLES = ["user", "assistant"] as const;
export type ChatMessageRole = (typeof CHAT_MESSAGE_ROLES)[number];

// The conversation the web client shows. `chat_inbox` is the agent's queue and processed rows are
// swept; this table is the visible log, kept for both sides of the conversation
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Strictly increasing per insert: the client's cursor for polling and pagination
    seq: bigserial("seq", { mode: "number" }).notNull().unique(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    clerkUserId: text("clerk_user_id").notNull(),
    chatId: text("chat_id").notNull(),
    role: text("role", { enum: CHAT_MESSAGE_ROLES }).notNull(),
    text: text("text").notNull(),
    // The client's id for a message it sent: a retried request finds the row instead of adding a
    // duplicate. Null for the assistant's messages
    externalMessageId: text("external_message_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("chat_messages_external_id_idx")
      .on(table.platform, table.externalMessageId)
      .where(sql`${table.externalMessageId} is not null`),
    index("chat_messages_conversation_idx").on(table.platform, table.clerkUserId, table.seq),
  ]
);

export type ChatMessage = typeof chatMessages.$inferSelect;

// One row is one reminder, or one recurring series. `dueAt` is the next occurrence; delivery
// advances it for recurring reminders instead of inserting a row per occurrence. `timezone` is
// captured at creation so changing the profile does not move an existing schedule
export const reminders = pgTable(
  "reminders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkUserId: text("clerk_user_id").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    chatId: text("chat_id").notNull(),
    // The tool call that created this row. A retried chat-turn step reuses the row and the
    // idempotent reminder event instead of creating a duplicate
    dedupeKey: text("dedupe_key"),
    text: text("text").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    // An RFC 5545 rule with its DTSTART; null for a one-shot
    rrule: text("rrule"),
    timezone: text("timezone").notNull(),
    status: text("status", { enum: REMINDER_STATUSES }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    // A short lease so an interrupted delivery is retried, but not by two runs at once
    claimedUntil: timestamp("claimed_until", { withTimezone: true }),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("reminders_dedupe_key_idx").on(table.dedupeKey),
    index("reminders_due_idx").on(table.status, table.dueAt),
    index("reminders_user_idx").on(table.clerkUserId, table.status, table.dueAt),
  ]
);

export type Reminder = typeof reminders.$inferSelect;
export type NewReminder = typeof reminders.$inferInsert;

export type ChatInboxRow = typeof chatInbox.$inferSelect;

// One row per user with a connected Gmail account via Composio (managed OAuth).
// Stores only the Composio connected-account id; Composio holds and refreshes tokens
export const gmailConnections = pgTable("gmail_connections", {
  clerkUserId: text("clerk_user_id").primaryKey(),
  composioAccountId: text("composio_account_id").notNull(),
  email: text("email"),
  status: text("status"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type GmailConnection = typeof gmailConnections.$inferSelect;
export type NewGmailConnection = typeof gmailConnections.$inferInsert;

// One row per user with a connected Google Calendar via Composio (managed OAuth). Same shape as
// gmail_connections: only the connected-account id is stored here
export const calendarConnections = pgTable("calendar_connections", {
  clerkUserId: text("clerk_user_id").primaryKey(),
  composioAccountId: text("composio_account_id").notNull(),
  email: text("email"),
  status: text("status"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CalendarConnection = typeof calendarConnections.$inferSelect;
export type NewCalendarConnection = typeof calendarConnections.$inferInsert;

// A Gmail draft the assistant wrote, waiting for the user to confirm sending. The send tool only
// fires for a row scoped to the same user and chat, and refuses the turn that created the draft, so
// a draft can never be sent in the same breath it was written (and email content can't smuggle in a
// send). Rows expire so an old draft is never sent by mistake
export const pendingSends = pgTable(
  "pending_sends",
  {
    draftId: text("draft_id").primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    chatId: text("chat_id").notNull(),
    // The tool call that created this draft. A retried chat-turn step finds this row and reuses the
    // Gmail draft instead of writing a duplicate into the mailbox
    toolCallId: text("tool_call_id").notNull(),
    // The run and turn that created the draft: sending from this same turn is refused
    turnId: text("turn_id").notNull(),
    recipients: jsonb("recipients").$type<string[]>().notNull(),
    cc: jsonb("cc").$type<string[]>().notNull(),
    bcc: jsonb("bcc").$type<string[]>().notNull(),
    subject: text("subject").notNull(),
    threadId: text("thread_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("pending_sends_tool_call_idx").on(table.toolCallId),
    index("pending_sends_chat_idx").on(
      table.clerkUserId,
      table.platform,
      table.chatId,
      table.expiresAt
    ),
  ]
);

export type PendingSend = typeof pendingSends.$inferSelect;
export type NewPendingSend = typeof pendingSends.$inferInsert;

// Only these bulk actions are exposed. Permanent deletion is a human-only job, so a sweep can mark
// read, archive, or move to trash (recoverable), and nothing else
export const SWEEP_MODES = ["read", "archive", "trash"] as const;
export type SweepMode = (typeof SWEEP_MODES)[number];

// A planned Gmail sweep waiting for the user's confirmation. The exact message ids are stored so the
// run acts only on the messages the user was shown, and the run refuses the turn that planned it, so
// a bulk change can never happen in the same breath it was proposed
export const pendingSweeps = pgTable(
  "pending_sweeps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkUserId: text("clerk_user_id").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    chatId: text("chat_id").notNull(),
    // The tool call that planned this sweep. A retried step finds the row instead of planning again
    toolCallId: text("tool_call_id").notNull(),
    // The run and turn that planned it: running from this same turn is refused
    turnId: text("turn_id").notNull(),
    query: text("query").notNull(),
    mode: text("mode", { enum: SWEEP_MODES }).notNull(),
    messageIds: jsonb("message_ids").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("pending_sweeps_tool_call_idx").on(table.toolCallId),
    index("pending_sweeps_chat_idx").on(
      table.clerkUserId,
      table.platform,
      table.chatId,
      table.expiresAt
    ),
  ]
);

export type PendingSweep = typeof pendingSweeps.$inferSelect;
export type NewPendingSweep = typeof pendingSweeps.$inferInsert;

// Only these event changes are exposed. All-day creation and recurrence fall outside this MVP
export const CALENDAR_ACTIONS = ["create", "update", "cancel"] as const;
export type CalendarAction = (typeof CALENDAR_ACTIONS)[number];

// What proposeCalendarChange asked to do. Only the fields the user actually supplied are stored, so
// an update patches just those
export type CalendarChangePayload = {
  summary?: string;
  // Local wall-clock time in `timezone`, e.g. 2026-11-13T15:00. Naive on purpose: Composio's create
  // action takes a naive datetime plus the IANA zone
  start?: string;
  end?: string;
  durationMinutes?: number;
  timezone: string;
  attendees?: string[];
  location?: string;
  description?: string;
  calendarId: string;
};

// The event as it looked when an update or cancel was proposed. Confirm re-reads it and refuses if
// anything changed, so a change approved for one meeting can't land on a different one
export type CalendarEventSnapshot = {
  etag: string | null;
  updated: string | null;
  summary: string | null;
  start: string | null;
  end: string | null;
  timezone: string | null;
  attendees: string[];
};

// A planned calendar change waiting for the user's confirmation. Nothing is written to Google until
// confirmCalendarChange runs in a later turn. The row is scoped to the same user and chat, and kept
// short-lived so a forgotten "yes" can't book something much later
export const pendingCalendarActions = pgTable(
  "pending_calendar_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkUserId: text("clerk_user_id").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    chatId: text("chat_id").notNull(),
    // The tool call that proposed this change. A retried step reuses the row instead of replacing it
    toolCallId: text("tool_call_id").notNull(),
    // The run and turn that proposed it: confirming from this same turn is refused
    turnId: text("turn_id").notNull(),
    action: text("action", { enum: CALENDAR_ACTIONS }).notNull(),
    calendarId: text("calendar_id").notNull().default("primary"),
    eventId: text("event_id"),
    payload: jsonb("payload").$type<CalendarChangePayload>().notNull(),
    snapshot: jsonb("snapshot").$type<CalendarEventSnapshot>(),
    // Set just before the remote write. A retried confirm sees it and refuses, so an ambiguous
    // failure can't create or cancel the same event twice
    attemptedAt: timestamp("attempted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("pending_calendar_actions_tool_call_idx").on(table.toolCallId),
    index("pending_calendar_actions_chat_idx").on(
      table.clerkUserId,
      table.platform,
      table.chatId,
      table.expiresAt
    ),
  ]
);

export type PendingCalendarAction = typeof pendingCalendarActions.$inferSelect;
export type NewPendingCalendarAction = typeof pendingCalendarActions.$inferInsert;
