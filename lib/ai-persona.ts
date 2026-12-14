export type PersonaTone = "warm" | "energetic" | "professional" | "strict";

export type AiPersona = {
  name: string;
  tone: PersonaTone;
  catchphrase: string;
  strictness: 1 | 2 | 3 | 4 | 5;
  description?: string;
};

export type SavedAiPersona = AiPersona & {
  id: string;
  isDefault?: boolean;
};

export type PersonaStore = {
  activeId: string;
  personas: SavedAiPersona[];
};

export const TONE_LABELS: Record<PersonaTone, string> = {
  warm: "溫柔親切",
  energetic: "元氣滿滿",
  professional: "沉穩專業",
  strict: "嚴格督促",
};

export const DEFAULT_AI_PERSONA: AiPersona = {
  name: "管家",
  tone: "warm",
  catchphrase: "每天進步一點點！",
  strictness: 3,
};

export const DEFAULT_SAVED_PERSONA: SavedAiPersona = {
  ...DEFAULT_AI_PERSONA,
  id: "default-riri",
  isDefault: true,
};

export function personaStorageKey(userId: string) {
  return `butler-persona:${userId}`;
}

export function personaStoreStorageKey(userId: string) {
  return `butler-personas:${userId}`;
}

export function normalizePersona(raw: Partial<AiPersona> | null | undefined): AiPersona {
  const name = raw?.name?.trim() || DEFAULT_AI_PERSONA.name;
  const tone: PersonaTone = raw?.tone && raw.tone in TONE_LABELS ? raw.tone : DEFAULT_AI_PERSONA.tone;
  const catchphrase = typeof raw?.catchphrase === "string"
    ? raw.catchphrase.trim()
    : DEFAULT_AI_PERSONA.catchphrase;
  const rawStrict = Number(raw?.strictness ?? DEFAULT_AI_PERSONA.strictness);
  const strictness = Math.min(5, Math.max(1, Math.round(Number.isFinite(rawStrict) ? rawStrict : 3))) as 1 | 2 | 3 | 4 | 5;
  const description = typeof raw?.description === "string" ? raw.description.trim() : "";
  return { name, tone, catchphrase, strictness, ...(description ? { description } : {}) };
}

export function createDefaultPersonaStore(): PersonaStore {
  return {
    activeId: DEFAULT_SAVED_PERSONA.id,
    personas: [DEFAULT_SAVED_PERSONA],
  };
}

export function normalizePersonaStore(raw: Partial<PersonaStore> | null | undefined): PersonaStore {
  const rawList = Array.isArray(raw?.personas) ? raw.personas : [];
  const seen = new Set<string>();
  const personas: SavedAiPersona[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    personas.push({
      ...normalizePersona(item),
      id,
      isDefault: id === DEFAULT_SAVED_PERSONA.id || Boolean(item.isDefault),
    });
  }

  if (!seen.has(DEFAULT_SAVED_PERSONA.id)) {
    personas.unshift(DEFAULT_SAVED_PERSONA);
  }

  const activeId = typeof raw?.activeId === "string" && personas.some((p) => p.id === raw.activeId)
    ? raw.activeId
    : personas[0].id;

  return { activeId, personas };
}

export function loadPersonaStore(userId: string): PersonaStore {
  const fallback = createDefaultPersonaStore();
  if (!userId || typeof window === "undefined") return fallback;

  try {
    const rawStore = window.localStorage.getItem(personaStoreStorageKey(userId));
    if (rawStore) {
      return normalizePersonaStore(JSON.parse(rawStore) as Partial<PersonaStore>);
    }

    // 相容舊版單一人設儲存格式
    const legacyRaw = window.localStorage.getItem(personaStorageKey(userId));
    if (legacyRaw) {
      const legacy = normalizePersona(JSON.parse(legacyRaw) as Partial<AiPersona>);
      if (
        legacy.name !== DEFAULT_AI_PERSONA.name
        || legacy.tone !== DEFAULT_AI_PERSONA.tone
        || legacy.catchphrase !== DEFAULT_AI_PERSONA.catchphrase
        || legacy.strictness !== DEFAULT_AI_PERSONA.strictness
      ) {
        const custom: SavedAiPersona = { ...legacy, id: "custom-migrated" };
        return { activeId: custom.id, personas: [DEFAULT_SAVED_PERSONA, custom] };
      }
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function savePersonaStore(userId: string, store: PersonaStore): PersonaStore {
  const normalized = normalizePersonaStore(store);
  if (userId && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(personaStoreStorageKey(userId), JSON.stringify(normalized));
    } catch {
      // 忽略無法寫入瀏覽器儲存空間的情況
    }
  }
  return normalized;
}

export function upsertSavedPersona(
  store: PersonaStore,
  draft: AiPersona,
  editingId?: string | null,
): { store: PersonaStore; saved: SavedAiPersona } {
  const clean = normalizePersona(draft);
  if (editingId && store.personas.some((p) => p.id === editingId)) {
    let updated!: SavedAiPersona;
    const personas = store.personas.map((p) => {
      if (p.id !== editingId) return p;
      updated = { ...clean, id: p.id, isDefault: p.isDefault };
      return updated;
    });
    return {
      store: { activeId: updated.id, personas },
      saved: updated,
    };
  }

  const newPersona: SavedAiPersona = {
    ...clean,
    id: `persona-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  };
  return {
    store: {
      activeId: newPersona.id,
      personas: [...store.personas, newPersona],
    },
    saved: newPersona,
  };
}

export function deleteSavedPersona(store: PersonaStore, personaId: string): PersonaStore {
  const target = store.personas.find((p) => p.id === personaId);
  if (!target || target.isDefault) return store;
  const remaining = store.personas.filter((p) => p.id !== personaId);
  const nextActiveId = store.activeId === personaId ? remaining[0].id : store.activeId;
  return normalizePersonaStore({ activeId: nextActiveId, personas: remaining });
}

export function loadAiPersona(userId: string): AiPersona {
  const store = loadPersonaStore(userId);
  return store.personas.find((p) => p.id === store.activeId) ?? DEFAULT_SAVED_PERSONA;
}

export function saveAiPersona(userId: string, persona: AiPersona): AiPersona {
  const current = loadPersonaStore(userId);
  const { store, saved } = upsertSavedPersona(current, persona, current.activeId);
  savePersonaStore(userId, store);
  return saved;
}

export function formatReplyWithPersona(
  baseReply: string,
  persona: AiPersona,
  options?: { isError?: boolean; includeCatchphrase?: boolean },
): string {
  const clean = baseReply.trim();
  if (!clean) return clean;

  const prefixByTone: Record<PersonaTone, string> = {
    warm: "",
    energetic: "收到！",
    professional: `[${persona.name}] `,
    strict: options?.isError ? `[${persona.name} 提醒] ` : `[${persona.name} 督導] `,
  };

  let strictSuffix = "";
  if (persona.strictness >= 4 && !options?.isError) {
    strictSuffix = persona.strictness === 5
      ? " 請務必按時完成，不要拖延。"
      : " 記得照著進度執行喔。";
  } else if (persona.strictness <= 2 && options?.isError) {
    strictSuffix = " 沒關係，我們再調整看看！";
  }

  const catchphrase = options?.includeCatchphrase !== false && persona.catchphrase
    ? ` ${persona.catchphrase}`
    : "";

  return `${prefixByTone[persona.tone]}${clean}${strictSuffix}${catchphrase}`.trim();
}
