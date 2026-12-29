import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db, handleFirestoreError, OperationType } from "./firebase";

export type PersonaId = "pro" | "chaos" | "serious";

export interface ChatSession {
  sessionId: string;
  visitorId: string;
  ownerUid: string;
  accountEmail: string;
  accountName: string;
  accountPhoto: string;
  isGoogleAccount: boolean;
  title: string;
  persona: PersonaId;
  messageCount: number;
  lastMessagePreview: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatMessage {
  messageId: string;
  sessionId: string;
  visitorId: string;
  role: "user" | "assistant";
  content: string;
  minionMood: string;
  createdAtMs: number;
}

export interface ParticipantProfile {
  participantId: string;
  displayName: string;
  accountPhoto: string;
  isGoogleAccount: boolean;
  ownerUid: string;
  joinedAtMs: number;
  lastActiveAtMs: number;
}


const VISITOR_KEY = "minion_gpt_visitor_id";
const GUEST_SESSIONS_KEY = "minion_gpt_guest_sessions";
const GUEST_NAME_KEY = "minion_gpt_guest_name";
const SESSIONS_CACHE_KEY = "minion_gpt_sessions_cache";

export function getCachedSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const byId = new Map<string, ChatSession>();
    for (const item of parsed) {
      if (item && typeof item.sessionId === "string" && item.sessionId) {
        byId.set(item.sessionId, item as ChatSession);
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch {
    return [];
  }
}

export function setCachedSessions(list: ChatSession[]): void {
  try {
    localStorage.setItem(SESSIONS_CACHE_KEY, JSON.stringify(list.slice(0, 25)));
  } catch {
    // ignore quota errors
  }
}

function randomToken(prefix: string): string {
  const raw =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${raw.slice(0, 22)}`;
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,128}$/.test(existing)) {
      return existing;
    }
    const created = randomToken("vis");
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return randomToken("vis");
  }
}

export function getStoredGuestName(): string {
  try {
    return localStorage.getItem(GUEST_NAME_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredGuestName(name: string) {
  try {
    localStorage.setItem(GUEST_NAME_KEY, name.slice(0, 80));
  } catch {
    // ignore storage errors
  }
}

export function getGuestSessionIds(): string[] {
  try {
    const raw = localStorage.getItem(GUEST_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (id): id is string => typeof id === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(id)
    );
    return Array.from(new Set(valid)).slice(0, 40);
  } catch {
    return [];
  }
}

export function rememberGuestSessionId(sessionId: string) {
  try {
    const current = getGuestSessionIds().filter((id) => id !== sessionId);
    const next = [sessionId, ...current].slice(0, 40);
    localStorage.setItem(GUEST_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function forgetGuestSessionId(sessionId: string) {
  try {
    const next = getGuestSessionIds().filter((id) => id !== sessionId);
    localStorage.setItem(GUEST_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function toMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof ts === "object" && "toMillis" in ts) {
    return Number((ts as { toMillis: () => number }).toMillis());
  }
  return Date.now();
}

function mapSessionDoc(data: Record<string, unknown>): ChatSession {
  return {
    sessionId: String(data.sessionId || ""),
    visitorId: String(data.visitorId || ""),
    ownerUid: String(data.ownerUid || ""),
    accountEmail: String(data.accountEmail || ""),
    accountName: String(data.accountName || "Khách One GPT"),
    accountPhoto: String(data.accountPhoto || ""),
    isGoogleAccount: Boolean(data.isGoogleAccount),
    title: String(data.title || "Cuộc trò chuyện mới"),
    persona:
      data.persona === "chaos" || data.persona === "serious"
        ? data.persona
        : "pro",
    messageCount: Number(data.messageCount || 0),
    lastMessagePreview: String(data.lastMessagePreview || ""),
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

export async function createChatSession(params: {
  user: User | null;
  visitorId: string;
  guestName?: string;
  title: string;
  persona: PersonaId;
}): Promise<ChatSession> {
  const sessionId = randomToken("sess");
  const { user, visitorId, guestName, title, persona } = params;
  const accountName = (
    user?.displayName ||
    guestName?.trim() ||
    `Khách #${visitorId.slice(-4).toUpperCase()}`
  ).slice(0, 80);

  const payload = {
    sessionId,
    visitorId,
    ownerUid: user ? user.uid : "",
    accountEmail: user?.email ? user.email.slice(0, 160) : "",
    accountName,
    accountPhoto: user?.photoURL ? user.photoURL.slice(0, 512) : "",
    isGoogleAccount: Boolean(user),
    title: (title.trim() || "Cuộc trò chuyện mới").slice(0, 160),
    persona,
    messageCount: 0,
    lastMessagePreview: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `sessions/${sessionId}`;
  try {
    await setDoc(doc(db, "sessions", sessionId), payload);
    if (!user) {
      rememberGuestSessionId(sessionId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
  return {
    ...payload,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function addChatMessage(params: {
  sessionId: string;
  visitorId: string;
  role: "user" | "assistant";
  content: string;
  minionMood?: string;
}): Promise<ChatMessage> {
  const messageId = randomToken("msg");
  const { sessionId, visitorId, role, content, minionMood = "happy" } = params;
  const cleanContent = content.trim().slice(0, 32000) || "...";

  const payload = {
    messageId,
    sessionId,
    visitorId,
    role,
    content: cleanContent,
    minionMood: minionMood.slice(0, 40),
    createdAt: serverTimestamp(),
  };

  const path = `sessions/${sessionId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, "sessions", sessionId, "messages", messageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...payload,
    createdAtMs: Date.now(),
  };
}

export async function updateChatSessionMeta(params: {
  sessionId: string;
  title?: string;
  persona: PersonaId;
  messageCount: number;
  lastMessagePreview: string;
  accountName?: string;
}) {
  const { sessionId, title, persona, messageCount, lastMessagePreview, accountName } = params;
  const path = `sessions/${sessionId}`;
  const updates: Record<string, unknown> = {
    persona,
    messageCount: Math.min(5000, Math.max(0, Math.floor(messageCount))),
    lastMessagePreview: lastMessagePreview.replace(/\s+/g, " ").trim().slice(0, 240),
    updatedAt: serverTimestamp(),
  };
  if (title !== undefined) {
    updates.title = (title.trim() || "Cuộc trò chuyện mới").slice(0, 160);
  }
  if (accountName !== undefined && accountName.trim()) {
    updates.accountName = accountName.trim().slice(0, 80);
  }

  try {
    await updateDoc(doc(db, "sessions", sessionId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimGuestSessionsForUser(user: User): Promise<void> {
  const guestIds = getGuestSessionIds().slice(0, 15);
  if (guestIds.length === 0) return;

  await Promise.all(
    guestIds.map(async (sessionId) => {
      try {
        const snap = await getDoc(doc(db, "sessions", sessionId));
        if (!snap.exists()) return;
        const data = snap.data();
        if (data.isGoogleAccount === false && data.ownerUid === "") {
          await updateDoc(doc(db, "sessions", sessionId), {
            ownerUid: user.uid,
            accountEmail: (user.email || "").slice(0, 160),
            accountName: (
              user.displayName ||
              user.email ||
              "Google User"
            ).slice(0, 80),
            accountPhoto: (user.photoURL || "").slice(0, 512),
            isGoogleAccount: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore transient offline, already-claimed, or missing guest sessions
      }
    })
  );
}

export async function loadMySessions(user: User | null): Promise<ChatSession[]> {
  if (user) {
    const path = "sessions";
    try {
      const q = query(
        collection(db, "sessions"),
        where("ownerUid", "==", user.uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const byId = new Map<string, ChatSession>();
      for (const d of snap.docs) {
        const mapped = mapSessionDoc({ sessionId: d.id, ...d.data() } as Record<string, unknown>);
        if (mapped.sessionId && !byId.has(mapped.sessionId)) {
          byId.set(mapped.sessionId, mapped);
        }
      }
      return Array.from(byId.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  const guestIds = getGuestSessionIds().slice(0, 20);
  if (guestIds.length === 0) return [];

  const results = await Promise.all(
    guestIds.map(async (sid) => {
      try {
        const snap = await getDoc(doc(db, "sessions", sid));
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          if (data.isGoogleAccount === false) {
            return mapSessionDoc({ sessionId: snap.id, ...data });
          }
        }
      } catch {
        // ignore stale or offline local IDs
      }
      return null;
    })
  );

  const byId = new Map<string, ChatSession>();
  for (const item of results) {
    if (item && item.sessionId && !byId.has(item.sessionId)) {
      byId.set(item.sessionId, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export function subscribeSessionMessages(
  sessionId: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `sessions/${sessionId}/messages`;
  const q = query(
    collection(db, "sessions", sessionId, "messages"),
    orderBy("createdAt", "asc"),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatMessage[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          messageId: String(data.messageId || d.id),
          sessionId: String(data.sessionId || sessionId),
          visitorId: String(data.visitorId || ""),
          role: data.role === "assistant" ? "assistant" : "user",
          content: String(data.content || ""),
          minionMood: String(data.minionMood || "happy"),
          createdAtMs: toMs(data.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function deleteChatSession(sessionId: string): Promise<void> {
  const path = `sessions/${sessionId}`;
  const ref = doc(db, "sessions", sessionId);
  try {
    await deleteDoc(ref);
    forgetGuestSessionId(sessionId);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "not-found") {
      forgetGuestSessionId(sessionId);
      return;
    }
    if (code === "permission-denied") {
      // Check if doc is already missing on server (stale persistentLocalCache / localStorage entry)
      try {
        const serverSnap = await getDocFromServer(ref);
        if (!serverSnap.exists()) {
          forgetGuestSessionId(sessionId);
          return;
        }
      } catch {
        // Stale unowned local guest ID — forget locally so it doesn't stay stuck
        forgetGuestSessionId(sessionId);
        return;
      }
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const lastParticipantSyncByKey = new Map<
  string,
  { displayName: string; accountPhoto: string; syncedAt: number }
>();

export function getParticipantId(user: User | null, visitorId: string): string {
  if (user && user.uid) {
    return `g_${user.uid}`.slice(0, 128);
  }
  return visitorId;
}

export async function upsertMyParticipant(params: {
  user: User | null;
  visitorId: string;
  guestName?: string;
  force?: boolean;
}): Promise<ParticipantProfile> {
  const { user, visitorId, guestName, force = false } = params;
  const participantId = getParticipantId(user, visitorId);
  const displayName = (
    user?.displayName ||
    guestName?.trim() ||
    `Khách #${visitorId.slice(-4).toUpperCase()}`
  ).slice(0, 80);
  const accountPhoto = user?.photoURL ? user.photoURL.slice(0, 512) : "";
  const isGoogleAccount = Boolean(user);
  const ownerUid = user ? user.uid : "";

  const prev = lastParticipantSyncByKey.get(participantId);
  const now = Date.now();
  if (
    !force &&
    prev &&
    prev.displayName === displayName &&
    prev.accountPhoto === accountPhoto &&
    now - prev.syncedAt < 5 * 60 * 1000
  ) {
    return {
      participantId,
      displayName,
      accountPhoto,
      isGoogleAccount,
      ownerUid,
      joinedAtMs: prev.syncedAt,
      lastActiveAtMs: prev.syncedAt,
    };
  }

  const path = `participants/${participantId}`;
  const ref = doc(db, "participants", participantId);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(ref, {
        participantId,
        displayName,
        accountPhoto,
        isGoogleAccount,
        ownerUid,
        joinedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    lastParticipantSyncByKey.set(participantId, {
      displayName,
      accountPhoto,
      syncedAt: now,
    });
    return {
      participantId,
      displayName,
      accountPhoto,
      isGoogleAccount,
      ownerUid,
      joinedAtMs: now,
      lastActiveAtMs: now,
    };
  }

  const existingData = existingSnap.data() as Record<string, unknown>;
  try {
    if (isGoogleAccount) {
      await updateDoc(ref, {
        displayName,
        accountPhoto,
        lastActiveAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  lastParticipantSyncByKey.set(participantId, {
    displayName,
    accountPhoto,
    syncedAt: now,
  });

  return {
    participantId,
    displayName,
    accountPhoto,
    isGoogleAccount,
    ownerUid,
    joinedAtMs: toMs(existingData.joinedAt),
    lastActiveAtMs: now,
  };
}

export async function loadJoinedParticipants(
  maxCount = 80
): Promise<ParticipantProfile[]> {
  const path = "participants";
  try {
    const safeLimit = Math.min(100, Math.max(1, Math.floor(maxCount)));
    const q = query(
      collection(db, "participants"),
      orderBy("lastActiveAt", "desc"),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        participantId: String(data.participantId || d.id),
        displayName: String(data.displayName || "Khách One GPT"),
        accountPhoto: String(data.accountPhoto || ""),
        isGoogleAccount: Boolean(data.isGoogleAccount),
        ownerUid: String(data.ownerUid || ""),
        joinedAtMs: toMs(data.joinedAt),
        lastActiveAtMs: toMs(data.lastActiveAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

