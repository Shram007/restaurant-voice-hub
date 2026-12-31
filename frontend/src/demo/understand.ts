// Turns what a caller says into something the sample agent can act on. Plain rules, no AI model.
import type { MenuItem } from "./types.ts";
import { STOPWORDS, keyWords, singular, wordMatches, words } from "./text-match.ts";

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

// Words that sit around an item without changing what it is.
const FILLER = new Set(
  (
    "actually add again all also another away back be but cancel change couple drop each extra fine good gonna got great " +
    "help here him her his if instead just know lets like looking love make many maybe me more much my need no not now off ok " +
    "okay one only onto other our out over please plus put really remove said she so still sure take than thank thanks " +
    "them then these they this those too try um uh us was well were yeah yep yes wanted wanna rather pickup " +
    "today tonight quick call calling hoping hear ready side bit number place placing"
  ).split(" "),
);

const isFiller = (word: string) =>
  [word, singular(word)].some((w) => STOPWORDS.has(w) || FILLER.has(w) || w in NUMBERS) || /^\d+$/.test(word);

export type FoundItem = { item: MenuItem; quantity: number; exact: boolean };
export type Reading = {
  /** Items the caller clearly named. */
  items: FoundItem[];
  /** An item that's close, but the caller said something more, like "vegan cheeseburger". */
  close: FoundItem | null;
  /** Several items fit, like "a burger". */
  choices: MenuItem[];
  /** Food words that match nothing on the menu. */
  unknown: string;
  /** A kitchen note, like "no onions". */
  note: string | null;
};

export const isYes = (text: string) =>
  /^(yes|yeah|yep|yup|sure|ok|okay|correct|right|please do|go ahead|sounds good|that s right|perfect|do it|absolutely|definitely)\b/.test(
    words(text).join(" "),
  );

export const isNo = (text: string) => /^(no|nope|nah|not yet|don t|wait|hold on)\b/.test(words(text).join(" "));

export const isDone = (text: string) =>
  /\b(that s all|thats all|that s it|thats it|that will be all|that ll be all|nothing else|all set|i m done|i m good|that s everything|no thanks|no thank you)\b/.test(
    words(text).join(" "),
  ) || /^(no|nope|done|nah)$/.test(words(text).join(" "));

export const wantsPerson = (text: string) =>
  /\b(human|real person|manager|representative|(speak|talk) (to|with) (a|an|the|some)?\s?(person|one|someone|staff|owner|employee|somebody))\b/.test(
    words(text).join(" "),
  ) || /\b(speak|talk) (to|with) (someone|somebody|staff)\b/.test(words(text).join(" "));

export const asksAboutIngredients = (text: string) =>
  /\b(allerg\w*|gluten|celiac|nut free|dairy free|lactose|vegan|halal|kosher|ingredients?)\b/.test(words(text).join(" "));

export const asksHowLong = (text: string) =>
  /\b(how long|how soon|when (will|can|would|is|should)|eta|ready (by|in|at))\b/.test(words(text).join(" "));

export const isRemoval = (text: string) =>
  /\b(remove|take (off|out)|drop|cancel the|delete|without the|get rid of|no more|scratch)\b/.test(words(text).join(" "));

export const cancelsAll = (text: string) =>
  /\b(never mind|nevermind|cancel (my|the|this|that)? ?(whole )?(order|everything|it)|forget it)\b/.test(words(text).join(" "));

const ORDERS =
  /\b((can|could|may) (i|we|you) (get|have|order|add|do)|i ?ll (take|have|get|do)|(i|we) (want|need|would like|d like)|let me (get|have)|give me|get me|add)\b/;

export const isQuestion = (text: string) => {
  const plain = words(text).join(" ");
  if (ORDERS.test(plain)) return false;
  return (
    text.includes("?") ||
    /\b(what|which|do you|are you|is there|are there|how much|have you got|where|tell me about|got any)\b/.test(plain)
  );
};

/** A new quantity for something already on the order, like "make that three". */
export function newQuantity(text: string): number | null {
  const match = words(text)
    .join(" ")
    .match(/\b(?:make (?:that|it)|change (?:that|it) to|instead of \w+) (\w+)\b/);
  if (!match) return null;
  const quantity = NUMBERS[match[1]] ?? Number(match[1]);
  return Number.isInteger(quantity) && quantity > 0 && quantity < 100 ? quantity : null;
}

export function findPhone(text: string): string | null {
  const match = text.match(/\+?\d[\d\s().-]{5,}\d/);
  const digits = match?.[0].replace(/\D/g, "") ?? "";
  return digits.length >= 7 && digits.length <= 15 ? match![0].trim() : null;
}

/** Finds a name. `answering` is true when the agent has just asked for one, so a bare "Sam Rivera" counts. */
export function findName(text: string, answering: boolean): string | null {
  const spoken = text.match(
    /\b(?:my name is|my name's|name is|it's for|it is for|this is|under|name's|for a|i am|i'm)\s+([\p{L}][\p{L}'-]*(?:\s+[\p{L}][\p{L}'-]*)?)/iu,
  );
  // Without the agent's question, "this is" or "I'm" could start anything, so only a clear phrase counts.
  const clear = /\b(my name is|my name's|name is|name's)\b|^((hi|hello|hey)[,!. ]+)?this is\b/i.test(text.trim());
  let name = spoken && (answering || clear) ? spoken[1] : null;

  if (!name && answering) {
    const bare = text.replace(/\+?\d[\d\s().-]{5,}\d/g, " ").replace(/\b(it's|it is|sure|yes|yeah|okay|ok|um|uh)\b/gi, " ");
    const parts = bare.replace(/[^\p{L}\s'-]/gu, " ").trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 1 && parts.length <= 3) name = parts.join(" ");
  }
  if (!name) return null;
  const cleaned = name.replace(/\s+(and|my|number|phone|the|at)$/i, "");
  return cleaned.replace(/(^|[\s'-])\p{L}/gu, (letter) => letter.toUpperCase());
}

/** Reads the menu items out of a sentence. */
export function readItems(text: string, menu: MenuItem[]): Reading {
  const reading: Reading = { items: [], close: null, choices: [], unknown: "", note: null };

  // Whole names first, longest first, so "Mac and Cheese" survives the split on "and" below.
  const raw = words(text);
  const spoken = raw.map(singular);
  const taken = new Array<boolean>(spoken.length).fill(false);
  const byLength = [...menu].sort((a, b) => words(b.name).length - words(a.name).length);
  const found: { at: number; entry: FoundItem }[] = [];
  for (const item of byLength) {
    const name = words(item.name).map(singular);
    for (let i = 0; i + name.length <= spoken.length; i++) {
      if (!name.every((word, k) => spoken[i + k] === word && !taken[i + k])) continue;
      const extra = lookBack(raw, taken, i);
      taken.fill(true, i - extra.used, i + name.length);
      const entry = { item, quantity: extra.quantity, exact: !extra.describes };
      if (entry.exact) found.push({ at: i, entry });
      else reading.close ??= entry;
    }
  }

  // Then what's left, piece by piece.
  let start = 0;
  for (let i = 0; i <= spoken.length; i++) {
    const isBreak = i === spoken.length || taken[i] || ["and", "plus", "with"].includes(spoken[i]);
    if (!isBreak) continue;
    const piece = raw.slice(start, i);
    const at = start;
    start = i + 1;
    const quantity = quantityIn(piece);
    const wanted = piece.filter((word) => !isFiller(word)).map(singular);
    if (!wanted.length) continue;
    if (["no", "without", "extra", "light", "easy"].includes(piece[0]) && !/\bno\s*,/i.test(text)) {
      reading.note ??= piece.filter((word) => word !== "please").join(" ");
      continue;
    }

    const scored = menu
      .map((item) => {
        const have = keyWords(item.name);
        const kind = keyWords(item.category);
        const hits = wanted.filter((w) => have.some((h) => wordMatches(w, h)));
        const known = wanted.filter((w) => [...have, ...kind].some((h) => wordMatches(w, h)));
        return { item, hits: hits.length, known: known.length };
      })
      .filter((s) => s.known > 0);
    const best = Math.max(0, ...scored.map((s) => s.known));
    const top = scored.filter((s) => s.known === best);
    if (!top.length) reading.unknown ||= wanted.join(" ");
    else if (top.length > 1) reading.choices = reading.choices.length ? reading.choices : top.map((s) => s.item);
    else if (best < wanted.length || top[0].hits === 0) reading.close ??= { item: top[0].item, quantity, exact: false };
    else found.push({ at, entry: { item: top[0].item, quantity, exact: true } });
  }

  reading.items = found.sort((a, b) => a.at - b.at).map((f) => f.entry);
  return reading;
}

function quantityIn(piece: string[]): number {
  for (const word of piece) {
    if (/^\d{1,2}$/.test(word) && Number(word) > 0) return Number(word);
    if (word in NUMBERS && word !== "a" && word !== "an") return NUMBERS[word];
  }
  return 1;
}

/** Looks back from an item's name for its quantity, and for a describing word that isn't part of the name. */
function lookBack(raw: string[], taken: boolean[], nameAt: number) {
  let quantity = 1;
  let used = 0;
  let describes = false;
  for (let i = nameAt - 1; i >= 0 && !taken[i]; i--) {
    const word = raw[i];
    if (/^\d{1,2}$/.test(word) || word in NUMBERS) {
      quantity = NUMBERS[word] ?? (Number(word) || 1);
      used = nameAt - i;
      break;
    }
    if (["and", "plus", "with"].includes(word)) break;
    if (isFiller(word)) continue;
    describes = true;
    used = nameAt - i;
  }
  return { quantity, used, describes };
}
