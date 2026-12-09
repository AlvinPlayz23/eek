import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { hasProPlan, upgradeUrl } from "../billing.js";
import { findChannelLink, touchChannel } from "../db/channel-links.js";
import {
  appendChatMessage,
  countRecentUserMessages,
  findChatMessage,
  messagesAfter,
  messagesBefore,
} from "../db/chat-messages.js";
import { findWorkingMessage, insertInbox } from "../db/chat.js";
import { db } from "../db/index.js";
import { channelIdentifiers, type ChatMessage, type Platform } from "../db/schema.js";
import { log } from "../log.js";
import { CHANNELS } from "../inngest/channels.js";
import { inngest } from "../inngest/client.js";
import { chatMessageReceived } from "../inngest/events.js";
import { readSession, type DashboardSession } from "./session.js";

type Env = { Variables: { session: DashboardSession } };

const chat = new Hono<Env>();

const requireSession: MiddlewareHandler<Env> = async (c, next) => {
  const session = readSession(c);
  if (!session) return c.json({ error: "Sign in to continue." }, 401);
  c.set("session", session);
  await next();
};

chat.use("*", requireSession);

const WEB: Platform = "web";
// At most this many user messages a minute: enough for a busy conversation, not a runaway loop
const MAX_MESSAGES_PER_MINUTE = 20;

// A signed-in user is the channel identity on the web, so there is no code to exchange. The link
// row makes the chat visible as a channel and lets dashboard-created reminders be delivered here
const ensureLink = async (clerkUserId: string) => {
  const link = await findChannelLink(WEB, clerkUserId);
  if (link?.chatId === clerkUserId) return;
  await db
    .insert(channelIdentifiers)
    .values({
      platform: WEB,
      externalUserId: clerkUserId,
      clerkUserId,
      chatId: clerkUserId,
      lastSeenAt: new Date(),
    })
    .onConflictDoNothing();
  await touchChannel(WEB, clerkUserId, clerkUserId);
};

const conversation = (clerkUserId: string) => ({ platform: WEB, clerkUserId });

export const chatMessageJson = (message: ChatMessage) => ({
  id: message.id,
  seq: message.seq,
  role: message.role,
  text: message.text,
  at: message.createdAt.toISOString(),
  clientId: message.externalMessageId,
});

// Exported for the tests: the shape the client sends
export const sendSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Write a message first.")
    .max(4000, "Messages can be at most 4,000 characters."),
  clientId: z.uuid("Invalid message id."),
});

chat.get("/bootstrap", async (c) => {
  const session = c.get("session");
  let pro: boolean | null = null;
  try {
    pro = await hasProPlan(session.sub);
  } catch (error) {
    // The page still loads; sending a message explains the plan check is down
    log.warn("Plan lookup failed", {
      "error.name": error instanceof Error ? error.name : "unknown",
    });
  }
  if (pro) await ensureLink(session.sub);
  return c.json({
    pro,
    portalUrl: upgradeUrl(),
    email: session.email ?? null,
  });
});

// New messages since the client's cursor, plus whether the assistant is still working
chat.get("/sync", async (c) => {
  const session = c.get("session");
  const after = Number(c.req.query("after") ?? "0");
  const cursor = Number.isFinite(after) && after > 0 ? after : 0;
  const [rows, working] = await Promise.all([
    messagesAfter(conversation(session.sub), cursor),
    findWorkingMessage(WEB, session.sub),
  ]);
  return c.json({
    messages: rows.map(chatMessageJson),
    working: Boolean(working),
    latest: rows.at(-1)?.seq ?? cursor,
  });
});

// Older messages for scrolling back
chat.get("/history", async (c) => {
  const session = c.get("session");
  const before = Number(c.req.query("before") ?? "");
  const rows = await messagesBefore(
    conversation(session.sub),
    Number.isFinite(before) && before > 0 ? before : undefined
  );
  return c.json({ messages: rows.map(chatMessageJson) });
});

chat.post("/messages", async (c) => {
  const session = c.get("session");
  const parsed = sendSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid message." }, 400);
  }
  const { text, clientId } = parsed.data;

  let pro: boolean;
  try {
    pro = await hasProPlan(session.sub);
  } catch (error) {
    log.error("Plan lookup failed before sending", {
      "error.name": error instanceof Error ? error.name : "unknown",
    });
    return c.json({ error: "Could not check your plan. Try again." }, 502);
  }
  if (!pro) {
    return c.json({ error: "Chatting with the assistant is part of Pro." }, 403);
  }

  if ((await countRecentUserMessages(conversation(session.sub), 60)) >= MAX_MESSAGES_PER_MINUTE) {
    return c.json({ error: "You are sending messages too quickly. Wait a moment." }, 429);
  }

  await ensureLink(session.sub);

  // The visible log and the agent's queue are separate: the log is permanent, the inbox is claimed
  // and swept. Both are keyed by the client id, so a retried request changes nothing twice
  const appended = await appendChatMessage({
    platform: WEB,
    clerkUserId: session.sub,
    chatId: session.sub,
    role: "user",
    text,
    externalMessageId: clientId,
  });
  const message = appended ?? (await findChatMessage(WEB, clientId));

  const queued = await insertInbox({
    platform: WEB,
    externalMessageId: clientId,
    clerkUserId: session.sub,
    chatId: session.sub,
    parts: [{ type: "text", text }],
  });

  try {
    await inngest.send(
      chatMessageReceived.create(
        { platform: WEB, clerkUserId: session.sub, chatId: session.sub },
        { id: `web-${clientId}` }
      )
    );
  } catch (error) {
    // The message is stored: the sweeper starts a run for stranded conversations
    log.error("Chat message queued but not announced", {
      "error.name": error instanceof Error ? error.name : "unknown",
    });
  }

  // Shows the thinking indicator as soon as the message is queued, not only once the run starts.
  // A retried id is already queued (or answered), so it must not resurrect the indicator
  if (queued) await CHANNELS[WEB].setWorking(session.sub, true).catch(() => {});

  return c.json({ message: message ? chatMessageJson(message) : null }, appended ? 201 : 200);
});

export { chat };
