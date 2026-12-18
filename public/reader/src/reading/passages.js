// Bundled passages. IDs are fixed here, the texts live in passages/<id>.json.
import { hashSeed, shuffled } from "../calibrate.js";

export const PASSAGE_IDS = ["alice-1", "alice-2", "looking-glass-1", "looking-glass-2"];
export const WORDS_MIN = 28;
export const WORDS_MAX = 40;

// A word is a whitespace-separated token, punctuation included.
export const splitWords = (text) => text.split(/\s+/).filter(Boolean);

// Two different passages, random per session, no repeat. Seeded by the session id.
export function pickPassages(sessionId, ids = PASSAGE_IDS, n = 2) {
  return shuffled(ids, hashSeed(`${sessionId}:passages`)).slice(0, n);
}

// Returns a list of problems, empty when the passage is valid.
export function checkPassage(p, expectedId) {
  const bad = [];
  if (p.id !== expectedId) bad.push("id");
  if (!p.title) bad.push("title");
  if (!p.source?.work || !p.source?.gutenberg_ebook || !p.source?.chapter || !p.source?.note) bad.push("source");
  if (!Array.isArray(p.pages) || !p.pages.length) bad.push("pages");
  else {
    p.pages.forEach((t, i) => {
      const n = splitWords(t).length;
      if (n < WORDS_MIN || n > WORDS_MAX) bad.push(`page ${i} has ${n} words`);
      if (t !== t.trim() || /\s{2}|[\n\t]/.test(t)) bad.push(`page ${i} whitespace`);
    });
  }
  return bad;
}
