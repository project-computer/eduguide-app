/** Small display helpers for the exam screens (Thai-first). */

/** Mirrors the web `answer-text.ts`: show the choice number when it matches a choice. */
export function answerText(answer: string, choices: readonly string[]): string {
  const index = choices.findIndex((c) => c.trim() === answer.trim());
  return index >= 0 ? String(index + 1) : answer;
}

/**
 * Label of a bottom-sheet answer button. Short choices (true/false, ก/ข/ค/ง)
 * are shown with their text; long choices and plain numbers fall back to the
 * web's number-only buttons. `placeholder` is the index-1 label used for
 * padded placeholder choices such as "ตัวเลือกที่ 1".
 */
export function choiceButtonLabel(
  choice: string,
  index: number,
  choices: readonly string[],
): string {
  const trimmed = choice.trim();
  const allShort =
    choices.length > 0 &&
    choices.every((c) => {
      const t = c.trim();
      return t.length > 0 && t.length <= 8;
    });
  const plainNumber = /^\d+$/.test(trimmed);
  const placeholder = /^ตัวเลือกที่\s*\d+$/.test(trimmed);
  if (allShort && !plainNumber && !placeholder) return `${index + 1}) ${trimmed}`;
  return String(index + 1);
}

export interface DurationParts {
  hours: number;
  minutes: number;
  seconds: number;
}

export function splitDuration(totalSeconds: number): DurationParts {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  return {
    hours: Math.floor(safe / 3600),
    minutes: Math.floor((safe % 3600) / 60),
    seconds: safe % 60,
  };
}

/** "28 ธ.ค. 2569" (or with time) using the Thai locale; falls back to ISO on failure. */
export function formatThaiDate(
  iso: string | null | undefined,
  options: { withTime?: boolean } = {},
): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  try {
    return new Intl.DateTimeFormat(
      'th-TH',
      options.withTime
        ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { day: 'numeric', month: 'short', year: 'numeric' },
    ).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

/** Short day+month for attempt rows ("28 ธ.ค."). */
export function formatThaiDayMonth(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  try {
    return new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short' }).format(date);
  } catch {
    return date.toISOString().slice(5, 10);
  }
}

/** Unlimited-minute display: `90` -> "1 ชม. 30 นาที" style pieces without units. */
export function minutesParts(minutes: number): DurationParts {
  return splitDuration(Math.max(0, Math.round(minutes * 60)));
}
