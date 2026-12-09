import { and, desc, eq, gt, lt } from "drizzle-orm";
import { db } from "./index.js";
import {
  pendingSweeps,
  type PendingSweep,
  type Platform,
  type SweepMode,
} from "./schema.js";

// A sweep is a snapshot of message ids. Mailbox state moves on, so an unconfirmed plan is only good
// for a short while: after this the user has to plan it again
export const PENDING_SWEEP_TTL_MS = 30 * 60 * 1000;

// A sweep above this many messages gets a second, explicit confirmation with the exact count
export const LARGE_SWEEP_THRESHOLD = 50;

// The most a single plan may include. Kept well under Composio's 1,000-message batch limit so a
// typo in the query can't turn into an enormous, hard-to-review change
export const MAX_SWEEP_MESSAGES = 100;

export type PendingSweepInput = {
  clerkUserId: string;
  platform: Platform;
  chatId: string;
  toolCallId: string;
  turnId: string;
  query: string;
  mode: SweepMode;
  messageIds: string[];
};

const chatScope = (input: Pick<PendingSweepInput, "clerkUserId" | "platform" | "chatId">) => [
  eq(pendingSweeps.clerkUserId, input.clerkUserId),
  eq(pendingSweeps.platform, input.platform),
  eq(pendingSweeps.chatId, input.chatId),
];

/**
 * Stores the plan waiting for confirmation and returns the rows it replaced. Only the newest plan
 * per chat can be run by a bare "do it", so revising a plan doesn't leave an older one runnable
 */
export const savePendingSweep = async (
  input: PendingSweepInput
): Promise<{ sweep: PendingSweep; superseded: PendingSweep[] }> => {
  const now = new Date();
  const superseded = await db.delete(pendingSweeps).where(and(...chatScope(input))).returning();
  const [sweep] = await db
    .insert(pendingSweeps)
    .values({
      ...input,
      createdAt: now,
      expiresAt: new Date(now.getTime() + PENDING_SWEEP_TTL_MS),
    })
    .returning();
  return { sweep: sweep!, superseded };
};

/** The plan a tool call already stored, so a replayed tool step reuses it instead of planning again */
export const loadPendingSweepByToolCallId = async (
  toolCallId: string
): Promise<PendingSweep | null> => {
  const rows = await db
    .select()
    .from(pendingSweeps)
    .where(eq(pendingSweeps.toolCallId, toolCallId))
    .limit(1);
  return rows[0] ?? null;
};

export const findPendingSweep = async (input: {
  clerkUserId: string;
  platform: Platform;
  chatId: string;
  sweepId?: string;
  // Reporting an expired plan still needs the row so the user is told it lapsed
  includeExpired?: boolean;
}): Promise<PendingSweep | null> => {
  const where = [
    ...chatScope(input),
    ...(input.includeExpired ? [] : [gt(pendingSweeps.expiresAt, new Date())]),
    ...(input.sweepId ? [eq(pendingSweeps.id, input.sweepId)] : []),
  ];
  const rows = await db
    .select()
    .from(pendingSweeps)
    .where(and(...where))
    .orderBy(desc(pendingSweeps.createdAt))
    .limit(1);
  return rows[0] ?? null;
};

export const deletePendingSweep = async (id: string): Promise<void> => {
  await db.delete(pendingSweeps).where(eq(pendingSweeps.id, id));
};

export const pruneExpiredPendingSweeps = async (): Promise<void> => {
  await db.delete(pendingSweeps).where(lt(pendingSweeps.expiresAt, new Date()));
};
