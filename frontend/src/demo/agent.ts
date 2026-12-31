// The sample call's agent. It follows fixed rules and works only through the five tools, like the real one.
import type { DemoTools, ConfirmResult, EtaResult, OrderResult, SearchResult } from "./tools.ts";
import type { CallRules, MenuItem, ToolCall, ToolName } from "./types.ts";
import * as hear from "./understand.ts";
import { keyWords } from "./text-match.ts";

export type Turn = { say: string; tools: ToolCall[]; ended: boolean };

type Stage = "ordering" | "name" | "phone" | "confirm" | "offer_note" | "ended";
type CartLine = { item: MenuItem; quantity: number; note?: string };

const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const money = (amount: number) => `$${amount.toFixed(2)}`;

const list = (parts: string[], joiner = "and"): string =>
  parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} ${joiner} ${parts[parts.length - 1]}`;

/** "two Veggie Burgers", or "one order of Onion Rings" for a name that's already plural. */
const amount = (name: string, quantity: number) => {
  const count = NUMBER_WORDS[quantity] ?? String(quantity);
  if (/[^s]s$/i.test(name)) return `${count} order${quantity === 1 ? "" : "s"} of ${name}`;
  return `${count} ${name}${quantity === 1 ? "" : /(ch|sh|x|s)$/i.test(name) ? "es" : "s"}`;
};

const describe = ({ item, quantity, note }: CartLine) => amount(item.name, quantity) + (note ? ` with ${note}` : "");

export class SampleAgent {
  private tools: DemoTools;
  private restaurant: { id: string; name: string };
  private rules: CallRules;
  readonly callId: string;

  private stage: Stage = "ordering";
  private cart: CartLine[] = [];
  private orderId: string | null = null;
  private name: string | null = null;
  private phone: string | null = null;
  private suggested: CartLine | null = null;
  private noteReason = "";
  private misses = 0;
  private calls: ToolCall[] = [];

  constructor(tools: DemoTools, restaurant: { id: string; name: string }, rules: CallRules, callId: string) {
    this.tools = tools;
    this.restaurant = restaurant;
    this.rules = rules;
    this.callId = callId;
  }

  greet(): Turn {
    const disclosure = this.rules.disclosure ? " You're speaking with an automated assistant." : "";
    return this.turn(`Thanks for calling ${this.restaurant.name}.${disclosure} What can I get you?`);
  }

  hear(text: string): Turn {
    this.calls = [];
    if (this.stage === "ended") return this.turn("This call has ended.");
    if (!text.trim()) return this.turn("Sorry, I didn't catch that.");
    return this.turn(this.answer(text));
  }

  private turn(say: string): Turn {
    return { say, tools: this.calls, ended: this.stage === "ended" };
  }

  private use<T>(tool: ToolName, args: Record<string, unknown>): { result?: T; error?: string } {
    const call = this.tools.run(tool, { restaurant_id: this.restaurant.id, ...args });
    this.calls.push(call);
    return call as { result?: T; error?: string };
  }

  private answer(text: string): string {
    const phone = hear.findPhone(text);
    if (phone) this.phone = phone;

    if (this.stage === "offer_note") {
      if (hear.isYes(text)) return this.leaveNote(this.noteReason);
      this.stage = "ordering";
      if (hear.isNo(text)) return `No problem. ${this.next()}`;
    }

    if (hear.wantsPerson(text)) return this.leaveNote("The caller asked for a person");
    if (hear.asksAboutIngredients(text)) {
      return this.offerNote("Question about allergies or ingredients", "I can't check ingredients or allergens.");
    }
    if (hear.cancelsAll(text)) {
      this.stage = "ended";
      return "No problem, I haven't placed anything. Thanks for calling.";
    }

    if (this.suggested) {
      const suggestion = this.suggested;
      this.suggested = null;
      if (hear.isYes(text)) return this.add([suggestion]);
      if (hear.isNo(text) && keyWords(text).filter((w) => w !== "no").length === 0) {
        return "Okay, I'll leave that out. What else can I get you?";
      }
    }

    if (this.stage === "confirm") {
      if (hear.isYes(text)) return this.place();
      if (hear.isNo(text) && !hear.isRemoval(text) && !this.read(text).items.length) {
        this.stage = "ordering";
        return "Okay, what should I change?";
      }
    }

    if (hear.asksHowLong(text)) {
      const { result, error } = this.use<EtaResult>("get_eta", { order_id: this.orderId ?? "none" });
      if (!result) return this.trouble(error);
      return `Right now it's about ${result.eta_minutes} minutes. ${this.next()}`;
    }

    const answeringName = this.stage === "name";
    const name = hear.findName(text, answeringName && !hear.isQuestion(text));
    const reading = this.read(name ? text.replace(new RegExp(escape(name), "i"), " ") : text);
    if (name && !(answeringName && reading.items.length)) this.name = name;

    if (hear.isRemoval(text)) {
      const gone = [...reading.items, ...(reading.close ? [reading.close] : [])].map((f) => f.item.item_id);
      const named = gone.length ? gone : this.cart.filter((l) => reading.choices.includes(l.item)).map((l) => l.item.item_id);
      const removed = this.cart.filter((line) => named.includes(line.item.item_id));
      if (!removed.length) return "I don't see that on your order. What should I take off?";
      this.cart = this.cart.filter((line) => !removed.includes(line));
      const took = `I took off the ${list(removed.map((l) => l.item.name))}.`;
      if (this.stage === "confirm" && this.cart.length) return `${took} ${this.wrapUp()}`;
      return this.save() ?? `${took} ${this.next()}`;
    }

    const quantity = hear.newQuantity(text);
    if (quantity && this.cart.length && !reading.items.length) {
      this.cart[this.cart.length - 1].quantity = quantity;
      return this.save() ?? `Okay, ${describe(this.cart[this.cart.length - 1])}. ${this.next()}`;
    }

    if (hear.isQuestion(text)) return this.lookUp(text);

    if (reading.items.length) {
      const said = this.add(reading.items.map(({ item, quantity }) => ({ item, quantity, note: reading.note ?? undefined })));
      const more = this.leftover(reading);
      return more ? `${said.replace(/ Anything else\?$/, "")} ${more}` : said;
    }
    if (reading.note && this.cart.length) {
      const line = this.cart[this.cart.length - 1];
      line.note = reading.note;
      return this.save() ?? `Okay, ${reading.note} on the ${line.item.name}. ${this.next()}`;
    }
    if (reading.close || reading.choices.length) return this.leftover(reading)!;

    if (hear.isDone(text) || (this.stage === "ordering" && this.cart.length && hear.isNo(text))) {
      if (!this.cart.length) {
        this.stage = "ended";
        return "Okay. Thanks for calling, have a good day.";
      }
      return this.wrapUp();
    }

    // The caller just gave the detail the agent asked for.
    if ((name || phone) && this.cart.length) {
      if (this.stage !== "ordering") return this.wrapUp();
      return this.save() ?? `Thanks${this.name ? `, ${this.name.split(" ")[0]}` : ""}. Anything else?`;
    }

    if (this.stage === "name" || this.stage === "phone") {
      return this.stage === "name" ? "Sorry, what name should I put it under?" : "Sorry, what's the phone number?";
    }
    if (reading.unknown && !/^(hi|hello|hey)\b/i.test(text.trim())) return this.lookUp(reading.unknown);
    if (name) return `Hi, ${name.split(" ")[0]}. What can I get you?`;
    if (/^(hi|hello|hey)\b/i.test(text.trim())) return "Hi there. What can I get you?";
    if (hear.isYes(text) || /\b(order|pickup|pick up)\b/i.test(text)) return "Sure. What would you like?";
    return this.lost();
  }

  private menu(): MenuItem[] {
    // Kept out of the tool list on screen: it only helps this rule-based agent spot item names.
    const { result } = this.tools.run("menu_search", { restaurant_id: this.restaurant.id, limit: 1000 });
    return (result as SearchResult).matches;
  }

  private read(text: string) {
    return hear.readItems(text, this.menu());
  }

  private lookUp(text: string): string {
    const { result, error } = this.use<SearchResult>("menu_search", { query: text });
    if (!result) return this.trouble(error);
    const { matches, faqs } = result;
    if (matches.length || faqs.length) this.misses = 0;
    if (result.notes === "Listing full menu") {
      const kinds = [...new Set(matches.map((item) => item.category.toLowerCase()))];
      return `We have ${list(kinds)}. What sounds good?`;
    }
    const available = matches.filter((item) => item.availability);
    if (available.length) {
      const names = available.slice(0, 5).map((item) => `${item.name} for ${money(item.price)}`);
      const more = available.length > 5 ? `, and ${available.length - 5} more` : "";
      return `We have the ${list(names)}${more}. What would you like?`;
    }
    if (matches.length) return `Sorry, we're out of ${list(matches.map((item) => item.name))} right now. Anything else?`;
    if (faqs.length) return `${faqs[0].answer} ${this.next()}`;
    const near = this.read(text);
    const options = near.choices.length ? near.choices : near.close ? [near.close.item] : near.items.map((f) => f.item);
    if (options.length) {
      return `Not exactly, but we have the ${list(options.slice(0, 4).map((i) => i.name))}. Would one of those work?`;
    }
    this.misses += 1;
    if (this.misses >= 3) return this.lost();
    return `Sorry, I don't see that on our menu. ${this.next()}`;
  }

  /** What to say about the parts of a sentence that didn't name an item clearly. */
  private leftover({ close, choices, unknown }: ReturnType<typeof hear.readItems>): string | null {
    if (close) {
      this.suggested = { item: close.item, quantity: close.quantity };
      return `The closest I have is the ${close.item.name}, for ${money(close.item.price)}. Would you like that?`;
    }
    if (choices.length) return `Which one would you like: ${list(choices.slice(0, 5).map((item) => item.name), "or")}?`;
    return unknown ? `I don't see "${unknown}" on our menu, though. Anything else?` : null;
  }

  private add(found: CartLine[]): string {
    const before = this.cart.map((line) => ({ ...line }));
    for (const { item, quantity, note } of found) {
      const line = this.cart.find((l) => l.item.item_id === item.item_id);
      if (line) line.quantity = Math.min(line.quantity + quantity, 99);
      else this.cart.push({ item, quantity, note });
    }
    if (this.stage === "confirm") this.stage = "ordering";
    this.misses = 0;

    const { result, error } = this.sendOrder();
    if (!result) {
      this.cart = before;
      return this.trouble(error);
    }
    const soldOut = this.cart.filter((l) => result.validation_errors.includes(`${l.item.name} is unavailable`));
    this.cart = this.cart.filter((line) => !soldOut.includes(line));
    const added = found.filter((line) => !soldOut.some((s) => s.item.item_id === line.item.item_id));

    const sorry = soldOut.length ? `Sorry, we're out of ${list(soldOut.map((l) => l.item.name))} right now. ` : "";
    if (!added.length) return `${sorry}Would you like something else?`;
    return `${sorry}Got it, ${list(added.map(describe))}. That's ${money(result.total)} with tax. ${this.next()}`;
  }

  private sendOrder() {
    const sent = this.use<OrderResult>("order_create_or_update", {
      call_id: this.callId,
      ...(this.orderId && { order_id: this.orderId }),
      items: this.cart.map(({ item, quantity, note }) => ({
        item_id: item.item_id,
        quantity,
        ...(note && { special_instructions: note }),
      })),
      ...(this.name && { customer_name: this.name }),
      ...(this.phone && { phone: this.phone }),
    });
    if (sent.result) this.orderId = sent.result.order_id;
    return sent;
  }

  /** Saves the order. Returns what to say if it didn't work. */
  private save(): string | null {
    const { result, error } = this.sendOrder();
    return result ? null : this.trouble(error);
  }

  private wrapUp(): string {
    if (!this.cart.length) {
      this.stage = "ordering";
      return "What would you like?";
    }
    if (!this.name) {
      this.stage = "name";
      return "What name should I put it under?";
    }
    if (!this.phone) {
      this.stage = "phone";
      return `Thanks, ${this.name.split(" ")[0]}. What's a good phone number?`;
    }
    const { result, error } = this.sendOrder();
    if (!result) return this.trouble(error);
    this.stage = "confirm";
    return `That's ${list(this.cart.map(describe))}, for pickup, under ${this.name}. The total is ${money(result.total)} with tax. Should I place it?`;
  }

  private place(): string {
    const { result, error } = this.use<ConfirmResult>("order_confirm", { order_id: this.orderId });
    if (!result) return this.trouble(error);
    this.stage = "ended";
    return `Your order is placed. It'll be ready in about ${result.pickup_eta_minutes} minutes, and you can pay when you pick it up. Thanks for calling.`;
  }

  /** What to ask after answering something else. */
  private next(): string {
    if (this.stage === "name") return "What name should I put the order under?";
    if (this.stage === "phone") return "What's a good phone number?";
    if (this.stage === "confirm") return "Should I place the order?";
    return this.cart.length ? "Anything else?" : "What can I get you?";
  }

  private offerNote(reason: string, because: string): string {
    if (!this.rules.handoff) {
      return `${because} Please call the restaurant directly about that. ${this.next()}`;
    }
    this.stage = "offer_note";
    this.noteReason = reason;
    return `${because} Should I leave a note for the staff?`;
  }

  private leaveNote(reason: string): string {
    if (!this.rules.handoff) return `I can't connect you to a person from here. ${this.next()}`;
    const { result, error } = this.use("handoff_to_human", {
      call_id: this.callId,
      reason,
      ...(this.orderId && { order_id: this.orderId }),
      summary_for_human: this.cart.length ? `Unfinished order: ${list(this.cart.map(describe))}` : "No order started",
    });
    if (!result) return this.trouble(error);
    this.stage = "ended";
    return "I've left a note for the staff. I can't transfer this call, so please call the restaurant directly if it's urgent.";
  }

  private lost(): string {
    this.misses += 1;
    if (this.misses < 2) return `Sorry, I didn't get that. You can ask about the menu or tell me what you'd like.`;
    this.misses = 0;
    return this.offerNote("The assistant couldn't follow the caller", "I'm still not following, sorry.");
  }

  private trouble(error?: string): string {
    return `Sorry, something went wrong on my side${error ? ` (${error})` : ""}. ${this.next()}`;
  }
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Lines for "Play a sample call", built from whatever is on the menu now. */
export function sampleLines(menu: MenuItem[]): string[] {
  const available = menu.filter((item) => item.availability);
  if (!available.length) return ["Hi, what do you have today?", "Okay, thanks anyway. That's all."];
  const kinds = [...new Set(available.map((item) => item.category))];
  const main = available.find((item) => item.category === kinds[0])!;
  const side = available.find((item) => item.category !== kinds[0]);
  const last = [...available].reverse().find((item) => item !== main && item !== side);
  return [
    `Hi, what ${kinds[0].toLowerCase()} do you have?`,
    `I'll take ${amount(main.name, 2)}${side ? ` and ${amount(side.name, 1)}` : ""}.`,
    ...(last ? [`Actually, can you add ${amount(last.name, 1)}?`] : []),
    "How long will it take?",
    "That's all, thanks.",
    "Sam Rivera",
    "It's 212 555 0142.",
    "Yes, please.",
  ];
}
