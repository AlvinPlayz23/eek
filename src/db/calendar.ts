import { eq } from "drizzle-orm";
import { db } from "./index.js";
import { calendarConnections, type CalendarConnection } from "./schema.js";

export const loadCalendarConnection = async (
  clerkUserId: string
): Promise<CalendarConnection | null> => {
  const rows = await db
    .select()
    .from(calendarConnections)
    .where(eq(calendarConnections.clerkUserId, clerkUserId))
    .limit(1);
  return rows[0] ?? null;
};

export const saveCalendarConnection = async (input: {
  clerkUserId: string;
  composioAccountId: string;
  email?: string | null;
  status?: string | null;
}) => {
  const now = new Date();
  await db
    .insert(calendarConnections)
    .values({
      clerkUserId: input.clerkUserId,
      composioAccountId: input.composioAccountId,
      email: input.email ?? null,
      status: input.status ?? null,
      connectedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: calendarConnections.clerkUserId,
      set: {
        composioAccountId: input.composioAccountId,
        email: input.email ?? null,
        status: input.status ?? null,
        updatedAt: now,
      },
    });
};

export const deleteCalendarConnection = async (clerkUserId: string) => {
  await db.delete(calendarConnections).where(eq(calendarConnections.clerkUserId, clerkUserId));
};
