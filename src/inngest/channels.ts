import {
  findWorkingMessage,
  saveWorkingMessage,
  takeWorkingMessage,
} from "../db/chat.js";
import { appendChatMessage } from "../db/chat-messages.js";
import type { Platform } from "../db/schema.js";
import { log } from "../log.js";
import { splitMessage } from "./channel-messages.js";
import * as linq from "./linq-api.js";
import * as telegram from "./telegram-api.js";

export type OutgoingFile = { data: Uint8Array; filename: string; mediaType: string };

// The message Telegram shows while the agent works. It is deleted before the reply goes out
export const WORKING_TEXT = "💭 Thinking…";

// What the agent needs from a chat platform. Chat ids travel as strings so every platform fits the
// same event and table columns. Adding a platform to PLATFORMS makes CHANNELS fail to compile until
// it has an entry
export type Channel = {
  // How the platform is named to the model, e.g. "Telegram" or "iMessage"
  platformName: string;
  maxSendBytes: number;
  sendText: (chatId: string, text: string) => Promise<void>;
  sendFile: (chatId: string, file: OutgoingFile, caption?: string) => Promise<void>;
  downloadAttachment: (attachmentId: string) => Promise<Uint8Array>;
  // The assistant started or finished working on a turn: read receipt and typing bubble, or a
  // message that is deleted again. Must never throw: it is cosmetic and must not fail a turn
  setWorking: (chatId: string, working: boolean) => Promise<void>;
  // Whether setWorking(true) posts a message the user sees (Telegram) rather than only a native
  // typing bubble (iMessage). The webhook shows it as soon as a message is queued
  workingMessage: boolean;
};

// Telegram rejects messages over 4096 characters
const TELEGRAM_MAX_LENGTH = 4096;
// iMessage has no practical length cap, but a wall of text is hard to read on a phone, so very long
// replies go out as several bubbles
const LINQ_MAX_LENGTH = 4000;

export const CHANNELS: Record<Platform, Channel> = {
  telegram: {
    platformName: "Telegram",
    maxSendBytes: telegram.MAX_UPLOAD_BYTES,
    sendText: async (chatId, text) => {
      for (const chunk of splitMessage(text, TELEGRAM_MAX_LENGTH)) {
        await telegram.sendMessage(Number(chatId), chunk);
      }
    },
    sendFile: async (chatId, file, caption) => {
      await telegram.sendFile(Number(chatId), file, caption);
    },
    downloadAttachment: telegram.downloadFile,
    workingMessage: true,
    setWorking: async (chatId, working) => {
      const id = Number(chatId);
      try {
        if (working) {
          // Already showing: every model call renews the state, but only the first one sends
          if (await findWorkingMessage("telegram", chatId)) return;
          const messageId = await telegram.sendMessage(id, WORKING_TEXT, {
            disableNotification: true,
          });
          try {
            const saved = await saveWorkingMessage({
              platform: "telegram",
              chatId,
              messageId: String(messageId),
            });
            // Another caller recorded one first: the message just sent is a duplicate
            if (!saved) await telegram.deleteMessage(id, messageId);
          } catch (error) {
            // Never leave a message behind that no row can delete
            await telegram.deleteMessage(id, messageId).catch(() => {});
            throw error;
          }
        } else {
          const messageId = await takeWorkingMessage("telegram", chatId);
          if (messageId) await telegram.deleteMessage(id, Number(messageId));
        }
      } catch (error) {
        // Cosmetic: a failed working message must not fail the turn
        log.warn("Working message failed", {
          "channel.platform": "telegram",
          "error.name": error instanceof Error ? error.name : "unknown",
        });
      }
    },
  },
  linq: {
    platformName: "iMessage",
    maxSendBytes: linq.MAX_UPLOAD_BYTES,
    sendText: async (chatId, text) => {
      try {
        for (const chunk of splitMessage(text, LINQ_MAX_LENGTH)) {
          await linq.sendMessage(chatId, chunk);
        }
      } catch (error) {
        // The user texted STOP mid-turn: Linq blocks every send until they write again. Retrying,
        // or sending from another line, would break that, so the reply is dropped
        if (!linq.isOptedOutError(error)) throw error;
        log.warn("Reply dropped: recipient opted out", { "channel.platform": "linq" });
      }
    },
    sendFile: async (chatId, file, caption) => {
      await linq.sendFile(chatId, file, caption);
    },
    downloadAttachment: linq.downloadAttachment,
    // Linq's delete only removes the message from Linq's records, not from the recipient's thread,
    // so iMessage keeps the native typing bubble instead of a message that would have to stay
    workingMessage: false,
    setWorking: async (chatId, working) => {
      try {
        if (working) await Promise.all([linq.markRead(chatId), linq.startTyping(chatId)]);
        else await linq.stopTyping(chatId);
      } catch (error) {
        // Cosmetic: a failed typing bubble must not fail the turn
        log.warn("Typing indicator failed", {
          "channel.platform": "linq",
          "error.name": error instanceof Error ? error.name : "unknown",
        });
      }
    },
  },
  // The dashboard's own chat. Replies are rows the client polls for; the chat id is the Clerk user
  // id, so one conversation follows the user across browsers
  web: {
    platformName: "Web",
    // Text only for now: computer tools that try to share a file are told the chat can't take one
    maxSendBytes: 0,
    sendText: async (chatId, text) => {
      await appendChatMessage({
        platform: "web",
        clerkUserId: chatId,
        chatId,
        role: "assistant",
        text,
      });
    },
    sendFile: async (chatId, file, caption) => {
      // Never called while maxSendBytes is 0, but a note is better than losing the reply
      await appendChatMessage({
        platform: "web",
        clerkUserId: chatId,
        chatId,
        role: "assistant",
        text: [`[Attached file: ${file.filename}]`, caption].filter(Boolean).join("\n"),
      });
    },
    downloadAttachment: async () => {
      throw new Error("The web chat does not support attachments yet");
    },
    // The client polls for the row: present means "thinking", gone means the reply is in
    workingMessage: true,
    setWorking: async (chatId, working) => {
      try {
        if (working) {
          if (await findWorkingMessage("web", chatId)) return;
          await saveWorkingMessage({ platform: "web", chatId, messageId: "working" });
        } else {
          await takeWorkingMessage("web", chatId);
        }
      } catch (error) {
        // Cosmetic: a failed indicator must not fail the turn
        log.warn("Working indicator failed", {
          "channel.platform": "web",
          "error.name": error instanceof Error ? error.name : "unknown",
        });
      }
    },
  },
};

// Plain-text sends for flows outside a turn, such as account linking
export const sendChannelText = (platform: Platform, chatId: string, text: string) =>
  CHANNELS[platform].sendText(chatId, text);
