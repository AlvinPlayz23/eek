import type { SweepMode } from "../db/schema.js";

export type HeaderBag = Record<string, string[]>;

const addHeader = (bag: HeaderBag, name: unknown, value: unknown) => {
  if (typeof name !== "string" || typeof value !== "string") return;
  const key = name.trim().toLowerCase();
  const text = value.trim();
  if (!key || !text) return;
  (bag[key] ??= []).push(text);
};

const MAX_HEADER_DEPTH = 6;
const MAX_HEADER_NODES = 500;

/**
 * Gmail metadata responses have surfaced headers under `payload.headers`, under `headers`, and
 * flattened into the message depending on the action. Walk the response once and collect every
 * header-shaped value, so the caller doesn't depend on one particular Composio shape
 */
export const headerBagOf = (data: unknown): HeaderBag => {
  const bag: HeaderBag = {};
  const seen = new Set<object>();
  let nodes = 0;

  const visit = (node: unknown, depth: number) => {
    if (!node || typeof node !== "object" || depth > MAX_HEADER_DEPTH || nodes > MAX_HEADER_NODES) {
      return;
    }
    if (seen.has(node)) return;
    seen.add(node);
    nodes += 1;

    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }

    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      if (lower === "headers" || lower === "header") {
        if (Array.isArray(value)) {
          for (const item of value) {
            if (item && typeof item === "object") {
              const header = item as Record<string, unknown>;
              addHeader(
                bag,
                header.name ?? header.key ?? header.header,
                header.value ?? header.content
              );
            }
          }
        } else if (value && typeof value === "object") {
          for (const [name, raw] of Object.entries(value as Record<string, unknown>)) {
            if (Array.isArray(raw)) for (const item of raw) addHeader(bag, name, item);
            else addHeader(bag, name, raw);
          }
        }
        continue;
      }
      if (lower === "list-unsubscribe" || lower === "list-unsubscribe-post" || lower === "list-id") {
        if (Array.isArray(value)) for (const item of value) addHeader(bag, lower, item);
        else addHeader(bag, lower, value);
        continue;
      }
      visit(value, depth + 1);
    }
  };

  visit(data, 0);
  return bag;
};

const unique = (values: string[]) => [...new Set(values)];

/**
 * Parses a List-Unsubscribe value into its mailto and http endpoints. Both forms normally arrive
 * wrapped in angle brackets, but bare values show up in the wild too
 */
export const parseUnsubscribeHeader = (raw: string | null | undefined) => {
  const mailto: string[] = [];
  const http: string[] = [];
  if (!raw) return { mailto, http };

  const bracketed = [...raw.matchAll(/<([^<>]+)>/g)]
    .map((match) => match[1]?.trim())
    .filter((value): value is string => Boolean(value));
  const candidates =
    bracketed.length > 0
      ? bracketed
      : raw
          .split(/[,\s]+/)
          .map((value) => value.trim())
          .filter(Boolean);

  for (const value of candidates) {
    if (/^mailto:/i.test(value)) mailto.push(value);
    else if (/^https?:\/\//i.test(value)) http.push(value);
  }
  return { mailto: unique(mailto), http: unique(http) };
};

/** Message ids from a GMAIL_FETCH_EMAILS response, whether rows are objects or bare strings */
export const messageIdsOf = (data: unknown): string[] => {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const outer = data as Record<string, unknown>;
  const inner =
    outer.response_data && typeof outer.response_data === "object"
      ? (outer.response_data as Record<string, unknown>)
      : outer;
  const messages = inner.messages ?? inner.messageIds ?? inner.message_ids ?? inner.ids;
  if (!Array.isArray(messages)) return [];

  const ids = messages
    .map((message) => {
      if (typeof message === "string") return message;
      if (!message || typeof message !== "object") return null;
      const row = message as Record<string, unknown>;
      const id = row.messageId ?? row.id ?? row.message_id;
      return typeof id === "string" && id.length > 0 ? id : null;
    })
    .filter((id): id is string => Boolean(id));
  return unique(ids);
};

const FORBIDDEN_SWEEP_QUERY =
  /\b(?:is:(?:starred|important|spam|trash)|in:(?:spam|trash)|label:(?:starred|important|spam|trash))\b/i;

/** Why a query can't be swept, or null when it is allowed */
export const sweepQueryProblem = (query: string): string | null => {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return "A Gmail search query is required, for example 'category:promotions older_than:60d'.";
  }
  if (FORBIDDEN_SWEEP_QUERY.test(trimmed)) {
    return "Sweeps can't target starred, important, spam, or trashed mail. Narrow the query to normal messages.";
  }
  return null;
};

/** The label changes for a sweep mode. Trash is reversible; nothing here permanently deletes */
export const sweepModifiers = (
  mode: SweepMode
): { addLabelIds: string[]; removeLabelIds: string[] } => {
  switch (mode) {
    case "read":
      return { addLabelIds: [], removeLabelIds: ["UNREAD"] };
    case "archive":
      return { addLabelIds: [], removeLabelIds: ["INBOX"] };
    case "trash":
      return { addLabelIds: ["TRASH"], removeLabelIds: ["INBOX"] };
  }
  throw new Error(`Unknown sweep mode: ${String(mode)}`);
};

const SYSTEM_LABEL_IDS = new Set([
  "INBOX",
  "UNREAD",
  "STARRED",
  "IMPORTANT",
  "SENT",
  "DRAFT",
  "SPAM",
  "TRASH",
  "CATEGORY_PERSONAL",
  "CATEGORY_SOCIAL",
  "CATEGORY_PROMOTIONS",
  "CATEGORY_UPDATES",
  "CATEGORY_FORUMS",
]);

/** The id of an English system label name ("inbox" → "INBOX"), or null for a custom label */
export const systemLabelId = (name: string): string | null => {
  const upper = name.trim().toUpperCase();
  return SYSTEM_LABEL_IDS.has(upper) ? upper : null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** The filters in a GMAIL_LIST_FILTERS / GMAIL_CREATE_FILTER response, whatever shape it wraps */
export const filterListOf = (data: unknown): Array<Record<string, unknown>> => {
  const outer = isRecord(data) ? data : null;
  const inner = outer && isRecord(outer.response_data) ? outer.response_data : outer;
  const candidates = [inner, inner && isRecord(inner.data) ? inner.data : null, outer];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate.filter(isRecord);
    if (!candidate) continue;
    for (const key of ["filters", "filter", "items", "list"]) {
      const value = candidate[key];
      if (Array.isArray(value)) return value.filter(isRecord);
    }
    if ("criteria" in candidate || "action" in candidate) return [candidate];
  }
  return [];
};
