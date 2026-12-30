import type { Stroke } from './format';

export type { Stroke };

export interface PaperQuestion {
  id: string;
  content: string;
  imageUrl?: string | null;
  choices: string[];
}

export interface PaperHandle {
  fitWidth: () => void;
}

export type PaperTool = 'pen' | 'eraser';

let counter = 0;

/** Local unique id, ported from the web client (no crypto.randomUUID dependency). */
export function newStrokeId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
