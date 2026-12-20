import type { AssistantScope } from "./types";

export function chatStorageKey(userId: string, scope: AssistantScope) {
  return `butler-chat:${userId}:${scope}`;
}

export function readChatHistory(userId: string, scope: AssistantScope): string[] {
  try {
    const stored = window.localStorage.getItem(chatStorageKey(userId, scope))
      ?? (scope === "personal" ? window.localStorage.getItem(`butler-chat:${userId}`) : null);
    const saved: unknown = JSON.parse(stored ?? "[]");
    return Array.isArray(saved) && saved.every((entry) => typeof entry === "string") ? saved : [];
  } catch {
    return [];
  }
}

export function hiddenStorageKey(userId: string) {
  return `hidden-group-events:${userId}`;
}

export function readHiddenIds(userId: string): string[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(hiddenStorageKey(userId)) ?? "[]");
    return Array.isArray(saved) ? saved.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

export function lockedStorageKey(userId: string) {
  return `locked-study-events:${userId}`;
}

export function fixedStorageKey(userId: string) {
  return `fixed-events:${userId}`;
}

export function readFixedIds(userId: string): string[] {
  if (!userId) return [];
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(fixedStorageKey(userId)) ?? "[]");
    return Array.isArray(saved) ? saved.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

export function readLockedIds(userId: string): string[] {
  if (!userId) return [];
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(lockedStorageKey(userId)) ?? "[]");
    return Array.isArray(saved) ? saved.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}
