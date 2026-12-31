import type { CallData, CallLog, CallType, Faq, MenuItem, Order, OrderStatus, Restaurant } from "./types.ts";
import { orderTotals } from "./tools.ts";

export const restaurants: Restaurant[] = [
  { id: "demo_restaurant", name: "Demo Restaurant" },
  { id: "pizza_palace", name: "Pizza Palace" },
  { id: "burger_haven", name: "Burger Haven" },
];

type Row = [name: string, category: string, price: number];

const MENUS: Record<string, Row[]> = {
  demo_restaurant: [
    ["Margherita Pizza", "Pizza", 16.99],
    ["Pepperoni Pizza", "Pizza", 18.99],
    ["Veggie Supreme Pizza", "Pizza", 18.49],
    ["Pasta Carbonara", "Pasta", 14.99],
    ["Penne Arrabbiata", "Pasta", 13.49],
    ["Caesar Salad", "Salads", 11.99],
    ["Garlic Bread", "Sides", 5.99],
    ["Tiramisu", "Desserts", 7.99],
    ["Sparkling Water", "Drinks", 2.99],
  ],
  pizza_palace: [
    ["Four Cheese Pizza", "Pizza", 17.99],
    ["Hawaiian Pizza", "Pizza", 17.49],
    ["Mushroom Truffle Pizza", "Pizza", 20.99],
    ["Cheesy Sticks", "Sides", 6.99],
    ["Buffalo Wings", "Sides", 10.99],
    ["Greek Salad", "Salads", 10.49],
    ["Root Beer", "Drinks", 2.79],
  ],
  // The same items as sample_menus/burger_menu.csv.
  burger_haven: [
    ["Classic Cheeseburger", "Burgers", 12.99],
    ["Bacon BBQ Burger", "Burgers", 14.99],
    ["Mushroom Swiss Burger", "Burgers", 13.99],
    ["Veggie Burger", "Burgers", 13.99],
    ["Sweet Potato Fries", "Sides", 5.99],
    ["Onion Rings", "Sides", 6.99],
    ["Chili Cheese Fries", "Sides", 7.99],
    ["Vanilla Milkshake", "Drinks", 5.99],
    ["Chocolate Milkshake", "Drinks", 5.99],
    ["Fountain Soda", "Drinks", 2.99],
  ],
};

const FAQS: [question: string, answer: string][] = [
  ["What are your hours, and when do you close?", "We're open every day from 11 AM to 10 PM."],
  ["Do you deliver?", "Phone orders are for pickup only."],
  ["Do you have vegetarian dishes?", "Yes, we have vegetarian dishes on the menu every day."],
  ["Where are you, and is there parking?", "We're on Main Street, with free parking behind the building."],
];

// Made up. Numbers from 555-0100 to 555-0199 are set aside for fiction.
const PEOPLE: [name: string, phone: string][] = [
  ["Sarah Johnson", "(212) 555-0114"],
  ["Mike Chen", "(212) 555-0127"],
  ["Emily Davis", "(212) 555-0133"],
  ["James Wilson", "(212) 555-0148"],
  ["Anna Martinez", "(212) 555-0152"],
  ["Priya Nair", "(212) 555-0169"],
  ["Tom Becker", "(212) 555-0176"],
  ["Grace Kim", "(212) 555-0181"],
];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export const seedMenu = (restaurantId: string): MenuItem[] =>
  (MENUS[restaurantId] ?? []).map(([name, category, price]) => ({
    item_id: slug(name),
    name,
    category,
    price,
    availability: true,
    modifiers: [],
  }));

export const seedFaqs = (): Faq[] =>
  FAQS.map(([question, answer], index) => ({ id: `faq-${index + 1}`, question, answer }));

/** A made-up month of business. The same moment always gives the same history. */
export function seedHistory(restaurantId: string, now: Date): { orders: Order[]; calls: CallLog[] } {
  const menu = seedMenu(restaurantId);
  const orders: Order[] = [];
  const calls: CallLog[] = [];
  const shift = restaurants.findIndex((r) => r.id === restaurantId);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const addCall = (type: CallType, at: Date, seconds: number, data: Partial<CallData>) => {
    const callId = `call-${1000 + calls.length}`;
    calls.push({
      id: callId,
      restaurant_id: restaurantId,
      type,
      created_at: at.toISOString(),
      data: { call_id: callId, outcome: type, duration: clock(seconds), ...data },
    });
    return callId;
  };

  const addOrder = (at: Date, n: number, status: OrderStatus) => {
    const [name, phone] = PEOPLE[(n + shift * 3) % PEOPLE.length];
    const first = menu[(n * 2 + shift) % menu.length];
    const second = menu[(n * 2 + shift + 3) % menu.length];
    const items = [
      { item_id: first.item_id, name: first.name, price: first.price, quantity: 1 + (n % 2) },
      { item_id: second.item_id, name: second.name, price: second.price, quantity: 1 },
    ];
    const orderId = `ORD-${2000 + orders.length}`;
    const callId = addCall("order", at, 95 + ((n * 37) % 90), {
      phone,
      order_id: orderId,
      tools: ["menu_search", "order_create_or_update", "get_eta", "order_confirm"],
      transcript: [
        { role: "agent", text: `Thanks for calling ${restaurants[shift].name}. What can I get you?` },
        { role: "caller", text: `Can I get ${items.map((i) => `${i.quantity} ${i.name}`).join(" and ")}?` },
        { role: "agent", text: "Got it. What name is the order under, and what's a good number?" },
        { role: "caller", text: `${name}, ${phone}` },
        { role: "agent", text: "Your order is placed. See you soon." },
      ],
    });
    orders.push({
      order_id: orderId,
      restaurant_id: restaurantId,
      call_id: callId,
      status,
      fulfillment: "pickup",
      customer_name: name,
      phone,
      items,
      notes: null,
      ...orderTotals(items),
      created_at: at.toISOString(),
    });
  };

  // Earlier days: one to three orders each, for the week, month and year filters.
  for (let day = 28; day >= 1; day--) {
    for (let k = 0; k <= (day + shift) % 3; k++) {
      addOrder(new Date(midnight - day * 86_400_000 + (18 + k) * 3_600_000), day + k, "ready");
    }
  }

  // Today is spread between midnight and now, so it's never empty, even early in the day.
  const today = (fraction: number) => new Date(midnight + (now.getTime() - midnight) * fraction);
  addOrder(today(0.45), 1, "ready");
  addCall("question", today(0.55), 41, {
    phone: "(212) 555-0190",
    tools: ["menu_search"],
    transcript: [
      { role: "agent", text: `Thanks for calling ${restaurants[shift].name}. What can I get you?` },
      { role: "caller", text: "Just checking, how late are you open?" },
      { role: "agent", text: "We're open every day from 11 AM to 10 PM. Anything else?" },
      { role: "caller", text: "No, thanks." },
    ],
  });
  addOrder(today(0.65), 2, "ready");
  addOrder(today(0.75), 3, "in_progress");
  addCall("handoff", today(0.85), 68, {
    phone: "(212) 555-0195",
    reason: "Question about allergies or ingredients",
    tools: ["handoff_to_human"],
    transcript: [
      { role: "agent", text: `Thanks for calling ${restaurants[shift].name}. What can I get you?` },
      { role: "caller", text: "My son has a nut allergy. Is the kitchen nut free?" },
      { role: "agent", text: "I can't check ingredients, so I'd rather a person answered that. Should I leave them a note?" },
      { role: "caller", text: "Yes please." },
      { role: "agent", text: "I've left a note for the staff. Please call the restaurant directly if it's urgent." },
    ],
  });
  addOrder(today(0.95), 5, "in_progress");

  return { orders, calls };
}

export const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
