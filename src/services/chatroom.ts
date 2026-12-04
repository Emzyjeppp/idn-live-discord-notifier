import type { TrackerStorage } from "./storage.js";

const CHAT_WS_URL = "wss://chat.idn.app";
const CHAT_WS_ORIGIN = "https://www.idn.app";
const MAX_RECONNECT_MS = 30_000;
const BASE_RECONNECT_MS = 3_000;
const MAX_SEEN_CHAT_IDS = 2_000;

export interface ParsedIrcLine {
  prefixName: string;
  command: string;
  target: string;
  text: string;
}

export type ParsedIdnChatEvent =
  | {
      kind: "comment";
      chatId?: string;
    }
  | {
      kind: "gift";
      giftName: string;
      gold: number;
      senderKey: string;
      senderName: string;
    };

export function parseIrcLine(rawLine: string): ParsedIrcLine | null {
  let line = rawLine.trim();
  if (!line) return null;

  if (line.startsWith("@")) {
    const spaceIdx = line.indexOf(" ");
    if (spaceIdx === -1) return null;
    line = line.slice(spaceIdx + 1).trimStart();
  }

  let prefixName = "";
  if (line.startsWith(":")) {
    const spaceIdx = line.indexOf(" ");
    if (spaceIdx === -1) return null;
    const prefix = line.slice(1, spaceIdx);
    const bangIdx = prefix.indexOf("!");
    prefixName = bangIdx !== -1 ? prefix.slice(0, bangIdx) : prefix;
    line = line.slice(spaceIdx + 1).trimStart();
  }

  const trailingIdx = line.indexOf(" :");
  const head = trailingIdx !== -1 ? line.slice(0, trailingIdx) : line;
  const text = trailingIdx !== -1 ? line.slice(trailingIdx + 2) : "";
  const parts = head.trim().split(/\s+/);
  const command = (parts[0] || "").toUpperCase();
  const target = parts[1] || "";

  if (!command) return null;
  return { prefixName, command, target, text };
}

interface RawIdnPayload {
  room_id?: unknown;
  user?: {
    uuid?: unknown;
    username?: unknown;
    name?: unknown;
  };
  chat?: {
    id?: unknown;
    pinned?: unknown;
  };
  gift?: {
    name?: unknown;
    gold?: unknown;
  };
}

export function parseIdnChatEvent(
  rawLine: string,
  expectedSessionSlug: string,
  expectedChannel: string
): ParsedIdnChatEvent | null {
  const irc = parseIrcLine(rawLine);
  if (!irc || irc.command !== "PRIVMSG" || !irc.text) {
    return null;
  }

  let payload: RawIdnPayload;
  try {
    payload = JSON.parse(irc.text) as RawIdnPayload;
  } catch {
    return null;
  }

  if (!payload || typeof payload !== "object" || !payload.user) {
    return null;
  }

  if (typeof payload.room_id === "string" && payload.room_id !== expectedSessionSlug) {
    return null;
  }

  const isChannelMsg = irc.target === expectedChannel || irc.target.startsWith("#arn:aws:ivschat");
  const isTrustedSender =
    irc.prefixName === "IDNOdin" || irc.prefixName === "IDNLoki" || irc.prefixName === "";

  if (payload.gift && typeof payload.gift === "object") {
    const isGiftSender = irc.prefixName === "IDNOdin" || irc.prefixName === "";
    if (!isGiftSender) {
      return null;
    }
    const giftName = typeof payload.gift.name === "string" ? payload.gift.name.trim() : "";
    if (!giftName) {
      return null;
    }
    const gold = Math.max(0, Math.round(Number(payload.gift.gold) || 0));
    const user = payload.user;
    const rawName = typeof user.name === "string" ? user.name.trim() : "";
    const rawUsername = typeof user.username === "string" ? user.username.trim() : "";
    const rawUuid = typeof user.uuid === "string" ? user.uuid.trim() : "";
    const senderName = rawName || rawUsername || "Anonim";
    const senderKey = (rawUuid || rawUsername || senderName).toLowerCase();

    return {
      kind: "gift",
      giftName,
      gold,
      senderKey,
      senderName
    };
  }

  if (payload.chat && typeof payload.chat === "object" && isChannelMsg && isTrustedSender) {
    if (payload.chat.pinned === true) {
      return null;
    }
    const chatId =
      typeof payload.chat.id === "string" || typeof payload.chat.id === "number"
        ? String(payload.chat.id)
        : undefined;
    return { kind: "comment", chatId };
  }

  return null;
}

interface RoomConnectionState {
  sessionSlug: string;
  chatRoomId: string;
  channel: string;
  ws: WebSocket | null;
  stopped: boolean;
  attempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  seenChatIds: Set<string>;
}

export class ChatroomTracker {
  private storage: TrackerStorage;
  private rooms = new Map<string, RoomConnectionState>();

  constructor(storage: TrackerStorage) {
    this.storage = storage;
  }

  public isTracking(sessionSlug: string): boolean {
    return this.rooms.has(sessionSlug);
  }

  public startTracking(sessionSlug: string, chatRoomId: string): void {
    const cleanRoomId = chatRoomId.trim();
    if (!cleanRoomId || this.rooms.has(sessionSlug)) {
      return;
    }

    this.storage.markChatTracked(sessionSlug);

    const state: RoomConnectionState = {
      sessionSlug,
      chatRoomId: cleanRoomId,
      channel: cleanRoomId.startsWith("#") ? cleanRoomId : `#${cleanRoomId}`,
      ws: null,
      stopped: false,
      attempts: 0,
      reconnectTimer: null,
      seenChatIds: new Set()
    };

    this.rooms.set(sessionSlug, state);
    this.connectRoom(state);
  }

  private connectRoom(state: RoomConnectionState): void {
    if (state.stopped) {
      return;
    }

    const nick = `idn-${Math.floor(10_000_000 + Math.random() * 89_999_999)}-web`;
    let joined = false;

    const ws = new WebSocket(CHAT_WS_URL, {
      headers: { Origin: CHAT_WS_ORIGIN }
    });
    state.ws = ws;

    ws.addEventListener("open", () => {
      if (state.stopped) {
        ws.close();
        return;
      }
      state.attempts = 0;
      // Server IRC IDN memproses satu perintah per frame WebSocket
      ws.send(`NICK ${nick}`);
      ws.send(`USER ${nick} 0 * :${nick}`);
    });

    ws.addEventListener("message", (event) => {
      if (state.stopped) return;
      const text = typeof event.data === "string" ? event.data : new TextDecoder().decode(event.data as ArrayBuffer);

      for (const rawLine of text.split(/\r?\n/)) {
        if (!rawLine) continue;

        if (rawLine.startsWith("PING ")) {
          ws.send(`PONG ${rawLine.slice(5)}`);
          continue;
        }

        if (!joined && (rawLine.includes(" 001 ") || rawLine.includes(" 376 ") || rawLine.includes(" 422 "))) {
          joined = true;
          ws.send(`JOIN ${state.channel}`);
          console.log(`[Chatroom] Terhubung ke chatroom ${state.sessionSlug}`);
          continue;
        }

        const parsed = parseIdnChatEvent(rawLine, state.sessionSlug, state.channel);
        if (!parsed) continue;

        if (parsed.kind === "comment") {
          if (parsed.chatId) {
            if (state.seenChatIds.has(parsed.chatId)) continue;
            if (state.seenChatIds.size >= MAX_SEEN_CHAT_IDS) {
              state.seenChatIds.clear();
            }
            state.seenChatIds.add(parsed.chatId);
          }
          this.storage.recordChatComment(state.sessionSlug);
        } else if (parsed.kind === "gift") {
          this.storage.recordChatGift(
            state.sessionSlug,
            parsed.giftName,
            parsed.gold,
            parsed.senderKey,
            parsed.senderName
          );
        }
      }
    });

    ws.addEventListener("error", () => {
      // Penutupan koneksi akan ditangani oleh listener close
    });

    ws.addEventListener("close", () => {
      if (state.ws === ws) {
        state.ws = null;
      }
      if (state.stopped) {
        return;
      }

      state.attempts += 1;
      const delayMs = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * 2 ** Math.min(state.attempts - 1, 3));
      state.reconnectTimer = setTimeout(() => {
        state.reconnectTimer = null;
        this.connectRoom(state);
      }, delayMs);
    });
  }

  public stopTracking(sessionSlug: string): void {
    const state = this.rooms.get(sessionSlug);
    if (!state) return;

    state.stopped = true;
    if (state.reconnectTimer) {
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
    if (state.ws) {
      try {
        state.ws.close();
      } catch {
        // Abaikan error saat menutup socket yang belum terbuka penuh
      }
      state.ws = null;
    }
    this.rooms.delete(sessionSlug);
  }

  public closeAll(): void {
    for (const slug of Array.from(this.rooms.keys())) {
      this.stopTracking(slug);
    }
  }
}
