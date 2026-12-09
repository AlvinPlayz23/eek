import { and, desc, eq, gt, lt } from "drizzle-orm";
import { db } from "./index.js";
import {
  pendingCalendarActions,
  type CalendarAction,
  type CalendarChangePayload,
  type CalendarEventSnapshot,
  type PendingCalendarAction,
  type Platform,
} from "./schema.js";

// A planned booking is only good for a short while. After this the user has to plan it again, so a
// forgotten "yes" from earlier can't put something on the calendar
export const PENDING_CALENDAR_ACTION_TTL_MS = 30 * 60 * 1000;

export type PendingCalendarActionInput = {
  clerkUserId: string;
  platform: Platform;
  chatId: string;
  toolCallId: string;
  turnId: string;
  action: CalendarAction;
  calendarId: string;
  eventId: string | null;
  payload: CalendarChangePayload;
  snapshot: CalendarEventSnapshot | null;
};

const chatScope = (
  input: Pick<PendingCalendarActionInput, "clerkUserId" | "platform" | "chatId">
) => [
  eq(pendingCalendarActions.clerkUserId, input.clerkUserId),
  eq(pendingCalendarActions.platform, input.platform),
  eq(pendingCalendarActions.chatId, input.chatId),
];

/**
 * Stores the change waiting for confirmation and returns the rows it replaced. Only the newest plan
 * per chat can be confirmed by a bare "do it", so revising a plan doesn't leave an older one runnable
 */
export const savePendingCalendarAction = async (
  input: PendingCalendarActionInput
): Promise<{ pending: PendingCalendarAction; superseded: PendingCalendarAction[] }> => {
  const now = new Date();
  const superseded = await db
    .delete(pendingCalendarActions)
    .where(and(...chatScope(input)))
    .returning();
  const [pending] = await db
    .insert(pendingCalendarActions)
    .values({
      ...input,
      createdAt: now,
      expiresAt: new Date(now.getTime() + PENDING_CALENDAR_ACTION_TTL_MS),
    })
    .returning();
  return { pending: pending!, superseded };
};

/** The plan a tool call already stored, so a replayed step reuses it instead of planning again */
export const loadPendingCalendarActionByToolCallId = async (
  toolCallId: string
): Promise<PendingCalendarAction | null> => {
  const rows = await db
    .select()
    .from(pendingCalendarActions)
    .where(eq(pendingCalendarActions.toolCallId, toolCallId))
    .limit(1);
  return rows[0] ?? null;
};

export const findPendingCalendarAction = async (input: {
  clerkUserId: string;
  platform: Platform;
  chatId: string;
  pendingId?: string;
  // Reporting an expired plan still needs the row so the user is told it lapsed
  includeExpired?: boolean;
}): Promise<PendingCalendarAction | null> => {
  const where = [
    ...chatScope(input),
    ...(input.includeExpired ? [] : [gt(pendingCalendarActions.expiresAt, new Date())]),
    ...(input.pendingId ? [eq(pendingCalendarActions.id, input.pendingId)] : []),
  ];
  const rows = await db
    .select()
    .from(pendingCalendarActions)
    .where(and(...where))
    .orderBy(desc(pendingCalendarActions.createdAt))
    .limit(1);
  return rows[0] ?? null;
};

export const deletePendingCalendarAction = async (id: string): Promise<void> => {
  await db.delete(pendingCalendarActions).where(eq(pendingCalendarActions.id, id));
};

/** Set immediately before the remote write, so a retried confirm can see an attempt was made */
export const markPendingCalendarActionAttempted = async (id: string): Promise<void> => {
  await db
    .update(pendingCalendarActions)
    .set({ attemptedAt: new Date() })
    .where(eq(pendingCalendarActions.id, id));
};

export const pruneExpiredPendingCalendarActions = async (): Promise<void> => {
  await db.delete(pendingCalendarActions).where(lt(pendingCalendarActions.expiresAt, new Date()));
};
