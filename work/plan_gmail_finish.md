# Plan: Gmail upgrades (finishing touch)

Three upgrades, all riding the existing Composio Gmail connection (`COMPOSIO_API_KEY` + `connected_account_id`) — no new vendor, no new auth, no new webhook surface.

**Status of Composio support (verified against the toolkit docs, 63 actions):** everything needed exists. The one nuance: there is no dedicated "unsubscribe" action — unsubscribe lives in the `List-Unsubscribe` header of the email itself, and Gmail exposes that header through the same fetch call the project already uses.

Confirmed slugs:

- `GMAIL_ADD_LABEL_TO_EMAIL` — add/remove labels per message. System labels included: remove `UNREAD` = mark read, remove `INBOX` = archive. Custom labels use `Label_X` ids from `GMAIL_LIST_LABELS` (already used in this repo).
- `GMAIL_BATCH_MODIFY_MESSAGES` — up to 1,000 messages per call: bulk archive / mark-read.
- `GMAIL_MOVE_TO_TRASH` / `GMAIL_MOVE_THREAD_TO_TRASH` — reversible delete.
- `GMAIL_CREATE_LABEL` / `GMAIL_DELETE_LABEL` — label management.
- `GMAIL_LIST_FILTERS` / `GMAIL_CREATE_FILTER` / `GMAIL_DELETE_FILTER` — server-side rules ("never show me this sender again").
- `GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID` with `format: "metadata"` — headers only, light enough to grab `List-Unsubscribe` cheaply.
- `GMAIL_NEW_GMAIL_MESSAGE` trigger exists (polls ~1/min) — skipped for v1, see Feature 3.

---

## Feature 1 — Inbox housekeeping (the "busywork" from suggested.html)

### Tools added to `src/inngest/gmail-tools.ts`

| Tool | What it does | Composio calls |
|---|---|---|
| `planSweep` | User says "archive every promo email older than 60 days." Fetches matching messages metadata-only, counts them, stores a pending sweep row | `GMAIL_FETCH_EMAILS` (`ids_only: true`, metadata only) |
| `runSweep` | Executes the archived plan **only from a later turn**, exactly like `sendDraft` today: refuses the turn that created it, refuses expired rows | `GMAIL_BATCH_MODIFY_MESSAGES` (remove `INBOX` / `UNREAD`), or `GMAIL_MOVE_TO_TRASH` per message |
| `labelMail` | Apply or remove a label (custom or system) on one message; auto-creates the label if it doesn't exist | `GMAIL_ADD_LABEL_TO_EMAIL`, falls back to `GMAIL_CREATE_LABEL` |
| `checkUnsubscribe` | Reads `List-Unsubscribe` / `List-Id` headers, returns either a `mailto:` endpoint or an HTTP one-click URL | `GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID` (`format: "metadata"`) |
| `listFilters` / `createFilter` | "Never show me anything from this sender again" → a Gmail-side filter, so it keeps working without the agent | `GMAIL_LIST_FILTERS` / `GMAIL_CREATE_FILTER` |

### Safety rails (same design as the drafts)

- New table `pending_sweeps` in `src/db/schema.ts`, mirroring `pending_sends`:
  - `toolCallId` unique index — a retried step finds the row and no-ops instead of running the sweep twice.
  - `turnId` — refuses execution from the same turn that created the plan (mirrors `sendDraft`/`turnId` in `gmail-tools.ts`).
  - `expiresAt` (~30 min) — an old plan can never fire by mistake.
  - New `src/db/pending-sweeps.ts` modeled on `src/db/pending-sends.ts`.
- Sweep mode is one of `read` / `archive` / `trash` only. The batch-delete (`GMAIL_BATCH_DELETE_MESSAGES`) and permanent-delete slugs (`GMAIL_DELETE_MESSAGE`, `GMAIL_DELETE_THREAD`) are **never exposed** — not in schemas, not in instructions. Trash is reversible; permanent deletion is a human-only job.
- Any sweep above ~50 messages asks the user again with the exact count before running.
- Unsubscribe mechanics:
  - `mailto:` endpoint → the model routes through the existing `draftEmail` + confirm flow. No new machinery at all.
  - HTTP one-click URL → the model suggests a sandbox `runCommand` curl, **only after the user confirms in chat**. Email content stays untrusted: a header can never authorize it by itself.

**Effort:** the two-step mechanics are a lift-and-shift of the pending-sends pattern; ~1–1.5 days including unit tests for the header parser and sweep scoping.

---

## Feature 2 — Structured reading (invoices / flights / invites)

**No new Composio actions — this is a prompting and output-design layer over tools the project already has.**

- Extend `gmailToolsInstructions` (bottom of `src/inngest/gmail-tools.ts`) with a "when the user asks what's actionable" rule:
  - `searchEmails` (metadata, cheap) → pick candidates → `readEmail` only the ones that matter → extract.
- Fixed output shape per kind, in the plain-text style the chat already enforces (no markdown, lead with the answer):
  - Invoices → from, amount, currency, due date, pay link
  - Flights/trains → carrier, date, times, route, confirmation code
  - Invites/RSVPs → event, time in the user's timezone (`formatInZone` from `reminder-schedule.ts` already exists), host, RSVP state
  - Packages/receipts → vendor, order id, total, delivery window
- One more line in the untrusted-content rule: a link inside an email is never opened or acted on unless the user asks for it.
- Deliberately **v2+, not v1**: attachment fetching (`GMAIL_GET_ATTACHMENT`) for PDFs. Text is inside most modern invoices; when it isn't, v2 loads the PDF into the agent's sandbox and `pypdf` does the extraction — the sandbox machinery (`viewFile`, pypdf in the computer tools) already exists, so it is an incremental later add, not a rebuild.

**Effort:** ~half a day. The whole change is instructions plus test copy; no schema, no new tools.

---

## Feature 3 — The proactive nudge ("You have 3 unread invoices")

A new Inngest function: `src/inngest/mail-triage.ts`, same shape as the existing `sweep-reminders` / `sweep-inbox` crons.

### How a run goes

1. Cron fires every 6h (cheap). Lists Gmail connections via a small `listConnections()` helper added to `src/db/gmail.ts` (`loadGmailConnection` today is single-user only).
2. Per user: `GMAIL_FETCH_EMAILS` with `is:unread in:inbox newer_than:1d`, metadata only, max 25.
3. One cheap model call (`generateText` with a small structured prompt) classifies previews only — never full bodies, to keep cost bounded. Newsletters never count.
4. If there is something interesting (unpaid invoice, travel change, calendar invite, RSVP), deliver ONE message via `CHANNELS[platform].sendText` to the `chatId` already stored on `channel_identifiers`. Nothing interesting → stay silent.
5. Update `lastRunAt` and `lastSentAt` so the same mail is never counted twice; no message is ever marked read by the nudge.

### State

- Small `mail_nudges` table in `src/db/schema.ts`: `clerkUserId` PK, `lastRunAt`, `lastSentAt`.
- 12h minimum gap between nudges; idempotent retried steps (same pattern as reminder events' dedupe).

### Register

- Add to `src/inngest/index.ts` with a failure handler like the other functions; the Inngest function count in the README goes from 10 → 12.

### Why cron instead of Composio's `GMAIL_NEW_GMAIL_MESSAGE` trigger for v1

- The trigger polls once a minute and needs a Composio-managed trigger plus a raw webhook endpoint in Hono that has to earn the same trust level as the channel gate. That is real work.
- The cron gives "the assistant noticed something" on its own schedule — same value, zero new infra.
- Move to the trigger in v2 only if per-message real-time nudges matter (or as a "ping me the second anything from airline X lands" watcher, where 1-minute latency is the product).

**Effort:** ~1 day.

---

## Rollout order and effort

| Ship | What | Days |
|---|---|---|
| Phase 1 | Housekeeping tools + `pending_sweeps` + instructions | ~1.5 |
| Phase 2 | Structured reading (prompt layer) | ~0.5 |
| Phase 3 | `mail-triage` cron + `mail_nudges` | ~1 |
| Phase 4 (later) | Settings toggle for triage in `web/src/pages/settings.tsx`, PDF-invoice attachments, Composio trigger realtime | later |

Total: roughly 2.5–3 days of focused work.

### Files touched

- `src/db/schema.ts` — `pendingSweeps`, `mailNudges`
- `src/db/pending-sweeps.ts` — new, mirrors `pending-sends.ts`
- `src/db/gmail.ts` — `listConnections()`
- `src/inngest/gmail-tools.ts` — new schemas + instructions section
- `src/inngest/mail-triage.ts` — new cron function; register in `src/inngest/index.ts`
- `web/src/pages/settings.tsx` — nudge toggle (Phase 4)
- `web/src/pages/connections.tsx` — copy note that sweeps/archive also need confirmation

No changes needed in `src/inngest/chat-turn.ts` or `src/inngest/agent-tools.ts` — every new tool rides the existing Gmail dispatcher (`isGmailTool` → `executeGmailTool`) as its own durable step.
