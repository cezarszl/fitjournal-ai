/** Normalize only spelling/format variants that preserve the whole food name. */
export function normalizeFoodName(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase("en")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/[‐‑‒–—-]+/g, " ")
    .replace(/[.,;:()[\]{}]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const commonNameGroups = [
  ["banana", "bananas", "banan", "banany"],
  ["rice", "ryz", "ryzu"],
  ["chicken", "kurczak", "kurczaka"],
  ["egg", "eggs", "jajko", "jajka"],
] as const;

function commonNameKey(normalized: string): string | null {
  const group = commonNameGroups.find((names) => names.some((name) => name === normalized));
  return group?.[0] ?? null;
}

export function foodNamesMatch(left: string, right: string): boolean {
  const a = normalizeFoodName(left);
  const b = normalizeFoodName(right);
  return a === b || (commonNameKey(a) !== null && commonNameKey(a) === commonNameKey(b));
}
