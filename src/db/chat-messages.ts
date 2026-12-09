import { and, asc, desc, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "./index.js";
import {
  chatMessages,
  type ChatMessage,
  type ChatMessageRole,
  type Platform,
} from "./schema.js";

type Conversation = { platform: Platform; clerkUserId: string };

// Appends one side of the visible conversation. Returns null when the message is a retry: the
// client's id already exists, and the original row stands
export const appendChatMessage = async (row: {
  platform: Platform;
  clerkUserId: string;
  chatId: string;
  role: ChatMessageRole;
  text: string;
  externalMessageId?: string;
}): Promise<ChatMessage | null> => {
  const rows = await db.insert(chatMessages).values(row).onConflictDoNothing().returning();
  return rows[0] ?? null;
};

// The row a retried client message already produced
export const findChatMessage = (platform: Platform, externalMessageId: string) =>
  db.query.chatMessages.findFirst({
    where: and(
      eq(chatMessages.platform, platform),
      eq(chatMessages.externalMessageId, externalMessageId)
    ),
  });

// Oldest-first page for polling: everything after the client's cursor
export const messagesAfter = async (conversation: Conversation, afterSeq: number, limit = 100) =>  db
    .select()
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.platform, conversation.platform),
        eq(chatMessages.clerkUserId, conversation.clerkUserId),
        gt(chatMessages.seq, afterSeq)
      )
    )
    .orderBy(asc(chatMessages.seq))
    .limit(limit);

// Newest-first page for scrolling back, returned oldest-first so it can be prepended as-is
export const messagesBefore = async (
  conversation: Conversation,
  beforeSeq?: number,
  limit = 50
) => {
  const rows = await db
    .select()
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.platform, conversation.platform),
        eq(chatMessages.clerkUserId, conversation.clerkUserId),
        beforeSeq === undefined ? undefined : lt(chatMessages.seq, beforeSeq)
      )
    )
    .orderBy(desc(chatMessages.seq))
    .limit(limit);
  return rows.reverse();
};

// A light guard against a runaway client: more than a handful of messages a minute is refused
export const countRecentUserMessages = async (conversation: Conversation, seconds: number) => {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.platform, conversation.platform),
        eq(chatMessages.clerkUserId, conversation.clerkUserId),
        eq(chatMessages.role, "user"),
        gt(chatMessages.createdAt, sql`now() - ${seconds} * interval '1 second'`)
      )
    );
  return rows[0]?.count ?? 0;
};
