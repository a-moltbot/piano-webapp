const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function formatKeyName(semitonesFromC: number) {
  const i = ((semitonesFromC % 12) + 12) % 12;
  return NOTE_NAMES[i];
}

export function transposeNoteName(note: string, semitones: number) {
  // Note is like "C4" or "F#3".
  const m = /^([A-G])(#?)(-?\d+)$/.exec(note);
  if (!m) return note;

  const [, letter, sharp, octStr] = m;
  const octave = Number(octStr);
  const name = `${letter}${sharp}`;
  const baseIndex = NOTE_NAMES.indexOf(name as (typeof NOTE_NAMES)[number]);
  if (baseIndex < 0) return note;

  const abs = baseIndex + octave * 12 + semitones;
  const newIndex = ((abs % 12) + 12) % 12;
  const newOct = Math.floor(abs / 12);
  return `${NOTE_NAMES[newIndex]}${newOct}`;
}

export const SOLFEGE: Array<{ solfege: string; note: string }> = [
  { solfege: "Do", note: "C" },
  { solfege: "Re", note: "D" },
  { solfege: "Mi", note: "E" },
  { solfege: "Fa", note: "F" },
  { solfege: "Sol", note: "G" },
  { solfege: "La", note: "A" },
  { solfege: "Ti", note: "B" },
];

export const KEY_LAYOUT = {
  // 7 notes (Do..Ti)
  high: ["q", "w", "e", "u", "i", "o", "p"],
  mid: ["a", "s", "d", "j", "k", "l", ";"],
  low: ["z", "x", "c", "m", ",", ".", "/"],
} as const;
