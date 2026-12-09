import { and, eq } from "drizzle-orm";
import { db } from "./index.js";
import {
  calendarConnections,
  channelIdentifiers,
  chatInbox,
  chatLocks,
  chatMessages,
  chatTranscripts,
  chatWorkingMessages,
  gmailConnections,
  pendingCalendarActions,
  pendingSends,
  pendingSweeps,
  reminders,
  userProfiles,
} from "./schema.js";

// Removes everything the assistant knows about a user. The dashboard asks for an explicit
// confirmation before calling this; afterwards the user is unlinked and has to sign in again
export const deleteUserData = async (clerkUserId: string) => {
  await db.delete(reminders).where(eq(reminders.clerkUserId, clerkUserId));
  await db.delete(chatInbox).where(eq(chatInbox.clerkUserId, clerkUserId));
  await db.delete(chatLocks).where(eq(chatLocks.clerkUserId, clerkUserId));
  await db.delete(chatTranscripts).where(eq(chatTranscripts.clerkUserId, clerkUserId));
  await db.delete(chatMessages).where(eq(chatMessages.clerkUserId, clerkUserId));
  // The web chat is the one channel whose chat id is the Clerk user id
  await db
    .delete(chatWorkingMessages)
    .where(
      and(eq(chatWorkingMessages.platform, "web"), eq(chatWorkingMessages.chatId, clerkUserId))
    );
  await db.delete(gmailConnections).where(eq(gmailConnections.clerkUserId, clerkUserId));
  await db.delete(calendarConnections).where(eq(calendarConnections.clerkUserId, clerkUserId));
  await db.delete(pendingSends).where(eq(pendingSends.clerkUserId, clerkUserId));
  await db.delete(pendingSweeps).where(eq(pendingSweeps.clerkUserId, clerkUserId));
  await db.delete(pendingCalendarActions).where(eq(pendingCalendarActions.clerkUserId, clerkUserId));
  await db.delete(channelIdentifiers).where(eq(channelIdentifiers.clerkUserId, clerkUserId));
  await db.delete(userProfiles).where(eq(userProfiles.clerkUserId, clerkUserId));
};
