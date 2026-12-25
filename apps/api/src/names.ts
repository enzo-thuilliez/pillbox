import type { Employee } from "@pillbox/schema";
import { closestNames } from "./spelling";

/** What the LLM reads instead of a name that does not point to exactly one employee. */
const SOMEONE = "quelqu'un";

/** Words of a name that are also everyday French words. */
const PARTICLES = new Set(["les", "des", "del", "van", "von", "der"]);

/** Lowercase, without accents, and with the same length so that positions still match. */
const fold = (text: string) =>
  text.replace(/\p{L}/gu, (letter) => {
    const base = letter.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    return base.length === letter.length ? base : letter;
  });

const wordsOf = (text: string) => fold(text.normalize("NFC")).match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Replaces every name in the text with the employee's ID, before the text leaves the API
 * (ADR-011). Full names, first names and last names are recognized, whatever their case and
 * accents, and with a typo or two when they are long enough.
 */
export function maskNames(
  text: string,
  employees: Pick<Employee, "id" | "name" | "active">[],
): { text: string; ids: Set<string>; ambiguous: boolean } {
  const owners = new Map<string, Set<string>>();
  const nameWords = new Set<string>();
  for (const { id, name, active } of employees) {
    const words = wordsOf(name);
    const parts = words.filter((word) => word.length > 2 && !PARTICLES.has(word));
    for (const part of parts) nameWords.add(part);
    for (const alias of new Set([words.join(" "), ...parts])) {
      if (!alias) continue;
      const ids = owners.get(alias) ?? new Set();
      // Someone who left is still masked, but is not a candidate.
      if (active) ids.add(id);
      owners.set(alias, ids);
    }
  }

  const ids = new Set<string>();
  let ambiguous = false;
  if (owners.size === 0) return { text: text.normalize("NFC"), ids, ambiguous };

  const original = text.normalize("NFC").replace(/\p{L}+/gu, (word) => {
    const folded = fold(word);
    if (nameWords.has(folded)) return word;
    const [name, other] = closestNames(folded, nameWords);
    if (!name) return word;
    if (!other) return name;
    ambiguous = true;
    return SOMEONE;
  });

  // Longest first, so that a full name wins over its first word.
  const aliases = [...owners.keys()].sort((a, b) => b.length - a.length);
  const pattern = aliases.map((alias) => alias.replaceAll(" ", "[^\\p{L}\\p{N}]+")).join("|");
  const names = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "gu");

  let masked = "";
  let position = 0;
  for (const match of fold(original).matchAll(names)) {
    const candidates = [...(owners.get(wordsOf(match[0]).join(" ")) ?? [])];
    const [id] = candidates;
    if (id && candidates.length === 1) ids.add(id);
    else ambiguous = true;
    masked += original.slice(position, match.index);
    masked += id && candidates.length === 1 ? id : SOMEONE;
    position = match.index + match[0].length;
  }
  return { text: masked + original.slice(position), ids, ambiguous };
}
