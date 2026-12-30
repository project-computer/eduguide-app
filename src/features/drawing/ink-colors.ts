/**
 * Ink colour palette and the four quick slots shown in the paper toolbar.
 *
 * Ported from the web client's ink-colors.ts. The web uses localStorage
 * synchronously; on device the key-value store is async and loaded lazily so
 * this module stays importable in Node tests. Both functions accept an
 * injectable storage so they can be tested without native code.
 */

export const INK_PALETTE = [
  '#111827',
  '#6B7280',
  '#92400E',
  '#D20000',
  '#F97316',
  '#EAB308',
  '#7EC636',
  '#15803D',
  '#0D9488',
  '#0EA5E9',
  '#0041DE',
  '#7C3AED',
] as const;

export const DEFAULT_SLOTS: readonly string[] = ['#111827', '#D20000', '#0041DE', '#7EC636'];

export const INK_SLOTS_KEY = 'eduguide.drawing.ink-slots.v1';

export interface InkSlotsStorage {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
}

/** Sanitises persisted slot colours, falling back to the defaults per slot. */
export function parseInkSlots(raw: string | null | undefined): string[] {
  try {
    const saved: unknown = JSON.parse(raw ?? 'null');
    if (Array.isArray(saved) && saved.length === DEFAULT_SLOTS.length) {
      return saved.map((colour, index) =>
        (INK_PALETTE as readonly unknown[]).includes(colour)
          ? (colour as string)
          : DEFAULT_SLOTS[index],
      );
    }
  } catch {
    // Unreadable storage: the default colours.
  }
  return [...DEFAULT_SLOTS];
}

function kvSlotsStorage(): InkSlotsStorage {
  return {
    getItem: async (key) => {
      try {
        const store = await import('expo-sqlite/kv-store');
        return (await store.default.getItemAsync(key)) ?? null;
      } catch {
        return null;
      }
    },
    setItem: async (key, value) => {
      try {
        const store = await import('expo-sqlite/kv-store');
        await store.default.setItemAsync(key, value);
      } catch {
        // Storage blocked: the colours last until the page is closed.
      }
    },
  };
}

export async function loadInkSlots(storage?: InkSlotsStorage): Promise<string[]> {
  const store = storage ?? kvSlotsStorage();
  try {
    return parseInkSlots(await store.getItem(INK_SLOTS_KEY));
  } catch {
    return [...DEFAULT_SLOTS];
  }
}

export function saveInkSlots(slots: readonly string[], storage?: InkSlotsStorage): void {
  const store = storage ?? kvSlotsStorage();
  try {
    const result = store.setItem(INK_SLOTS_KEY, JSON.stringify(slots));
    if (result && typeof (result as Promise<void>).catch === 'function') {
      void (result as Promise<void>).catch(() => undefined);
    }
  } catch {
    // Storage blocked: the colours last until the page is closed.
  }
}
