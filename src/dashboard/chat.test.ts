import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, describe, mock, test } from "node:test";
import { and, eq } from "drizzle-orm";

// Real Postgres for the log and the inbox; billing and Inngest are replaced. The session cookie is
// the app's own, so the test signs in the same way the dashboard does
const sent: { name: string; data: Record<string, unknown>; id?: string }[] = [];
let pro = true;
mock.module("../billing.js", {
  namedExports: { hasProPlan: async () => pro, upgradeUrl: () => "https://upgrade.example" },
});
mock.module("../inngest/client.js", {
  namedExports: {
    inngest: {
      send: async (payload: { name: string; data: Record<string, unknown>; id?: string }) => {
        sent.push(payload);
      },
    },
  },
});

const { db } = await import("../db/index.js");
const { channelIdentifiers, chatInbox, chatMessages, chatWorkingMessages } = await import(
  "../db/schema.js"
);
const { chat, sendSchema } = await import("./chat.js");
const { CHANNELS } = await import("../inngest/channels.js");
const { createSessionToken, SESSION_COOKIE } = await import("./session.js");

const clerkUserId = `clerk-chat-${Date.now()}`;
const cookie = `${SESSION_COOKIE}=${createSessionToken(clerkUserId, "chat@example.com")}`;

const request = (path: string, init: RequestInit = {}, withSession = true) =>
  chat.request(path, {
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(withSession ? { cookie } : {}),
      ...init.headers,
    },
  });

const send = (body: unknown, withSession = true) =>
  request("/messages", { method: "POST", body: JSON.stringify(body) }, withSession);

const cleanup = async () => {
  await db.delete(chatMessages).where(eq(chatMessages.clerkUserId, clerkUserId));
  await db.delete(chatInbox).where(eq(chatInbox.clerkUserId, clerkUserId));
  await db.delete(channelIdentifiers).where(eq(channelIdentifiers.clerkUserId, clerkUserId));
  await db
    .delete(chatWorkingMessages)
    .where(
      and(eq(chatWorkingMessages.platform, "web"), eq(chatWorkingMessages.chatId, clerkUserId))
    );
};

test("the send body is a trimmed, bounded message and a uuid", () => {
  assert.equal(sendSchema.safeParse({ text: "  hi  ", clientId: randomUUID() }).success, true);
  assert.equal(sendSchema.safeParse({ text: "   ", clientId: randomUUID() }).success, false);
  assert.equal(sendSchema.safeParse({ text: "hi", clientId: "nope" }).success, false);
  assert.equal(
    sendSchema.safeParse({ text: "x".repeat(4001), clientId: randomUUID() }).success,
    false
  );
});

describe("web chat api", { skip: !process.env.DATABASE_URL }, () => {
  beforeEach(async () => {
    sent.length = 0;
    pro = true;
    await cleanup();
  });

  after(async () => {
    await cleanup();
    await (db as unknown as { $client: { end: () => Promise<void> } }).$client.end();
  });

  test("a signed-out request is refused", async () => {
    const res = await send({ text: "Hello", clientId: randomUUID() }, false);
    assert.equal(res.status, 401);
  });

  test("bootstrap links the web channel without a sign-in code", async () => {
    const res = await request("/bootstrap");
    assert.equal(res.status, 200);
    const body = (await res.json()) as { pro: boolean };
    assert.equal(body.pro, true);

    const links = await db
      .select()
      .from(channelIdentifiers)
      .where(eq(channelIdentifiers.clerkUserId, clerkUserId));
    assert.equal(links.length, 1);
    assert.equal(links[0]!.platform, "web");
    assert.equal(links[0]!.chatId, clerkUserId);
  });

  test("a message is stored, queued and announced once", async () => {
    const clientId = randomUUID();
    const res = await send({ text: "  Hello there  ", clientId });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { message: { text: string; role: string; clientId: string } };
    assert.equal(body.message.text, "Hello there");
    assert.equal(body.message.role, "user");
    assert.equal(body.message.clientId, clientId);

    const inbox = await db
      .select()
      .from(chatInbox)
      .where(eq(chatInbox.clerkUserId, clerkUserId));
    assert.equal(inbox.length, 1);
    assert.deepEqual(inbox[0]!.parts, [{ type: "text", text: "Hello there" }]);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]!.id, `web-${clientId}`);
    assert.equal((sent[0]!.data as { platform: string }).platform, "web");

    // The thinking indicator is on until the turn delivers the reply
    const sync = await request("/sync?after=0");
    const state = (await sync.json()) as { messages: { seq: number }[]; working: boolean };
    assert.equal(state.messages.length, 1);
    assert.equal(state.working, true);

    // A retried request changes nothing
    const retried = await send({ text: "Hello there", clientId });
    assert.equal(retried.status, 200);
    const rows = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.clerkUserId, clerkUserId));
    assert.equal(rows.length, 1);
    const stillOne = await db
      .select()
      .from(chatInbox)
      .where(eq(chatInbox.clerkUserId, clerkUserId));
    assert.equal(stillOne.length, 1);

    // The cursor only returns what the client hasn't seen
    const latest = state.messages[0]!.seq;
    const empty = (await (await request(`/sync?after=${latest}`)).json()) as {
      messages: unknown[];
    };
    assert.equal(empty.messages.length, 0);
  });

  test("free users are asked to upgrade instead of queued", async () => {
    pro = false;
    const res = await send({ text: "Hello", clientId: randomUUID() });
    assert.equal(res.status, 403);
    const rows = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.clerkUserId, clerkUserId));
    assert.equal(rows.length, 0);
    assert.equal(sent.length, 0);
  });

  test("history pages back from a cursor", async () => {
    for (const text of ["one", "two", "three"]) {
      await send({ text, clientId: randomUUID() });
    }
    const all = (await (await request("/history")).json()) as {
      messages: { text: string; seq: number }[];
    };
    assert.deepEqual(
      all.messages.map((message) => message.text),
      ["one", "two", "three"]
    );
    const older = (await (
      await request(`/history?before=${all.messages[1]!.seq}`)
    ).json()) as { messages: { text: string }[] };
    assert.deepEqual(
      older.messages.map((message) => message.text),
      ["one"]
    );
  });

  test("the web channel writes replies into the log and toggles the indicator", async () => {
    await CHANNELS.web.setWorking(clerkUserId, true);
    let sync = (await (await request("/sync?after=0")).json()) as { working: boolean };
    assert.equal(sync.working, true);

    await CHANNELS.web.sendText(clerkUserId, "Reminder: stretch");
    const rows = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.clerkUserId, clerkUserId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.role, "assistant");
    assert.equal(rows[0]!.text, "Reminder: stretch");

    await CHANNELS.web.setWorking(clerkUserId, false);
    sync = (await (await request("/sync?after=0")).json()) as { working: boolean };
    assert.equal(sync.working, false);
  });
});
