import assert from "node:assert/strict";
import test from "node:test";
import {
  filterListOf,
  headerBagOf,
  messageIdsOf,
  parseUnsubscribeHeader,
  sweepModifiers,
  sweepQueryProblem,
  systemLabelId,
} from "./gmail-utils.js";

test("unsubscribe headers split into mailto and http endpoints", () => {
  const parsed = parseUnsubscribeHeader(
    "<mailto:list@example.com?subject=unsubscribe>, <https://example.com/unsubscribe?id=42>",
  );
  assert.deepEqual(parsed.mailto, ["mailto:list@example.com?subject=unsubscribe"]);
  assert.deepEqual(parsed.http, ["https://example.com/unsubscribe?id=42"]);
});

test("unsubscribe headers also accept bare values", () => {
  const parsed = parseUnsubscribeHeader("mailto:list@example.com, https://example.com/u");
  assert.deepEqual(parsed.mailto, ["mailto:list@example.com"]);
  assert.deepEqual(parsed.http, ["https://example.com/u"]);
});

test("a missing unsubscribe header yields no endpoints", () => {
  assert.deepEqual(parseUnsubscribeHeader(null), { mailto: [], http: [] });
  assert.deepEqual(parseUnsubscribeHeader(""), { mailto: [], http: [] });
});

test("headers are found under payload.headers", () => {
  const bag = headerBagOf({
    payload: {
      headers: [
        { name: "List-Unsubscribe", value: "<https://example.com/u>" },
        { name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" },
        { name: "List-Id", value: "<news.example.com>" },
      ],
    },
  });
  assert.deepEqual(bag["list-unsubscribe"], ["<https://example.com/u>"]);
  assert.deepEqual(bag["list-unsubscribe-post"], ["List-Unsubscribe=One-Click"]);
  assert.deepEqual(bag["list-id"], ["<news.example.com>"]);
});

test("headers are found when flattened or given as a record", () => {
  assert.deepEqual(headerBagOf({ "List-Unsubscribe": "mailto:a@example.com" })["list-unsubscribe"], [
    "mailto:a@example.com",
  ]);
  assert.deepEqual(headerBagOf({ headers: { "List-Id": "<list.example.com>" } })["list-id"], [
    "<list.example.com>",
  ]);
});

test("message ids come from objects, strings, and response_data wrappers", () => {
  assert.deepEqual(
    messageIdsOf({
      messages: [{ messageId: "a" }, { id: "b" }, { message_id: "c" }, { messageId: "a" }],
    }),
    ["a", "b", "c"],
  );
  assert.deepEqual(messageIdsOf({ response_data: { messages: ["d", "e"] } }), ["d", "e"]);
  assert.deepEqual(messageIdsOf({ messageIds: ["f", "g"] }), ["f", "g"]);
  assert.deepEqual(messageIdsOf({}), []);
});

test("sweeps refuse starred, important, spam, and trashed mail", () => {
  for (const query of ["is:starred", "is:important", "in:spam", "is:trash", "label:trash"]) {
    assert.notEqual(sweepQueryProblem(query), null, query);
  }
  assert.equal(sweepQueryProblem("category:promotions older_than:60d"), null);
  assert.equal(sweepQueryProblem("from:news@example.com"), null);
  assert.notEqual(sweepQueryProblem(" "), null);
});

test("sweep modes map to reversible label changes only", () => {
  assert.deepEqual(sweepModifiers("read"), { addLabelIds: [], removeLabelIds: ["UNREAD"] });
  assert.deepEqual(sweepModifiers("archive"), { addLabelIds: [], removeLabelIds: ["INBOX"] });
  assert.deepEqual(sweepModifiers("trash"), { addLabelIds: ["TRASH"], removeLabelIds: ["INBOX"] });
});

test("system label names resolve to their ids", () => {
  assert.equal(systemLabelId("inbox"), "INBOX");
  assert.equal(systemLabelId("Category_Promotions"), "CATEGORY_PROMOTIONS");
  assert.equal(systemLabelId("Receipts"), null);
});

test("filter responses are unwrapped for listing", () => {
  const filters = filterListOf({
    response_data: {
      filters: [
        { id: "1", criteria: { from: "deals@example.com" }, action: { addLabelIds: ["Label_1"] } },
      ],
    },
  });
  assert.equal(filters.length, 1);
  assert.equal(filters[0]?.id, "1");
  assert.deepEqual(filterListOf({ data: null }), []);
});
