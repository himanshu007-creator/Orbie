const nums = (s: string) => s.match(/\d+(?::\d+)?/g) ?? [];
const CLAIM = /you (asked|told|said)/i;

/** The product's promise in code: a reply may not contain a number, time or "you asked" that the facts do not. */
export const guard = (text: string, facts: string) =>
  nums(text).every((n) => facts.includes(n)) && (!CLAIM.test(text) || CLAIM.test(facts));
