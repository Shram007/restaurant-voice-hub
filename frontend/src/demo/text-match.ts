// Word matching for menu and FAQ searches. backend/services/text_match.py is the original.

export const STOPWORDS = new Set(
  (
    "a about an and any anything are at can could d did do does for from get give got have hello hey hi how i in is " +
    "it kind kinds ll let list m many me menu much of on or order please re s some something sort t tell that the " +
    "there thing things to today type types ve want we what whats which will with would you your yours"
  ).split(" "),
);

export function singular(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

export function words(text: string): string[] {
  const plain = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['\u2019]/g, " ");
  return plain.match(/[a-z0-9]+/g) ?? [];
}

/** The words worth searching for, in the singular. */
export const keyWords = (text: string): string[] =>
  words(text)
    .filter((word) => !STOPWORDS.has(word))
    .map(singular);

/** The start of a word is enough, and so is a longer form of it: "marg" and "margherita", "delivery" and "deliver". */
export function wordMatches(queryWord: string, word: string): boolean {
  if (queryWord === word) return true;
  if (Math.min(queryWord.length, word.length) < 4) return false;
  return word.startsWith(queryWord) || (queryWord.startsWith(word) && queryWord.length - word.length <= 3);
}
