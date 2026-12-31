import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { SampleAgent, sampleLines } from "./agent.ts";
import { DemoApi } from "./api.ts";
import { readMenuCsv } from "./csv.ts";
import { seedHistory, seedMenu } from "./seed.ts";
import { DemoStore } from "./store.ts";
import { DemoTools } from "./tools.ts";

const NOON = new Date(2026, 5, 15, 12, 0);

function start(restaurantId = "burger_haven", change?: (store: DemoStore) => void) {
  const store = new DemoStore(null, () => NOON);
  change?.(store);
  const agent = new SampleAgent(
    new DemoTools(store),
    { id: restaurantId, name: "Burger Haven" },
    store.state.rules,
    "call-1",
  );
  const say = (...lines: string[]) => lines.map((line) => agent.hear(line)).at(-1)!;
  const order = () => store.state.orders.find((o) => o.call_id === "call-1");
  const cart = () => order()?.items.map((i) => `${i.quantity} ${i.name}`);
  return { store, agent, say, order, cart, api: new DemoApi(store) };
}

describe("the sample call", () => {
  for (const id of ["demo_restaurant", "pizza_palace", "burger_haven"]) {
    test(`the scripted caller at ${id} gets an order placed through all the order tools`, () => {
      const { store, agent, order } = start(id);
      const tools: string[] = [];
      let last;
      for (const line of sampleLines(store.state.menu[id])) {
        last = agent.hear(line);
        tools.push(...last.tools.map((t) => t.tool));
      }
      assert.equal(last!.ended, true);
      assert.equal(order()!.status, "confirmed");
      assert.equal(order()!.customer_name, "Sam Rivera");
      assert.equal(order()!.items.length, 3);
      assert.deepEqual(
        [...new Set(tools)],
        ["menu_search", "order_create_or_update", "get_eta", "order_confirm"],
      );
    });
  }

  test("reads several items, quantities and a later change from plain speech", () => {
    const { say, cart, order } = start();
    say("2 cheeseburgers and three sodas");
    assert.deepEqual(cart(), ["2 Classic Cheeseburger", "3 Fountain Soda"]);
    say("make it five", "add some onion rings", "remove the sodas");
    assert.deepEqual(cart(), ["2 Classic Cheeseburger", "1 Onion Rings"]);
    assert.match(say("That's all. My name is Priya and my number is 555-0199.").say, /under Priya.*Should I place it/);
    assert.equal(say("yes").ended, true);
    assert.equal(order()!.phone, "555-0199");
  });

  test("asks which one when several items fit", () => {
    const { say, cart } = start();
    assert.match(say("can I get a burger").say, /Which one.*Veggie Burger/);
    say("veggie");
    assert.deepEqual(cart(), ["1 Veggie Burger"]);
  });

  test("checks before swapping in something the caller didn't quite ask for", () => {
    const { say, cart } = start();
    assert.match(say("a truffle cheeseburger").say, /closest I have is the Classic Cheeseburger/);
    assert.equal(cart(), undefined);
    say("yes");
    assert.deepEqual(cart(), ["1 Classic Cheeseburger"]);
  });

  test("takes 'no onions' as a kitchen note, not as onion rings", () => {
    const { say, cart, order } = start();
    say("a veggie burger with no onions");
    assert.deepEqual(cart(), ["1 Veggie Burger"]);
    assert.equal(order()!.items[0].special_instructions, "no onions");
  });

  test("won't sell an item marked unavailable", () => {
    const { say, cart } = start("burger_haven", (store) => {
      store.state.menu.burger_haven.find((i) => i.name === "Onion Rings")!.availability = false;
    });
    assert.match(say("onion rings and a veggie burger").say, /out of Onion Rings.*one Veggie Burger/);
    assert.deepEqual(cart(), ["1 Veggie Burger"]);
  });

  test("never answers an allergy question, and leaves a note without claiming a transfer", async () => {
    const { say, api } = start();
    assert.match(say("is the veggie burger gluten free?").say, /can't check ingredients/);
    const turn = say("yes");
    assert.match(turn.say, /can't transfer this call/);
    assert.equal(turn.ended, true);
    assert.equal((await api.getCalls("burger_haven", "today"))[0].outcome, "handoff");
  });

  test("follows the call rules", () => {
    const { agent, say } = start("burger_haven", (store) => {
      store.state.rules = { pickupMinutes: 15, disclosure: false, handoff: false };
    });
    assert.doesNotMatch(agent.greet().say, /automated/);
    assert.match(say("how long is the wait?").say, /15 minutes/);
    assert.match(say("let me speak to a manager").say, /can't connect you/);
  });

  test("offers a person's help when it keeps missing", () => {
    const { say } = start();
    say("do you have sushi?", "do you have ramen?");
    assert.match(say("do you have tacos?").say, /leave a note for the staff/i);
  });
});

describe("menu upload", () => {
  test("the agent sells from a new menu on the next question", async () => {
    const { api, say, store } = start("pizza_palace");
    const csv = readFileSync(new URL("../../../sample_menus/burger_menu.csv", import.meta.url), "utf8");
    assert.deepEqual(await api.uploadMenu("pizza_palace", new File([csv], "menu.csv")), { message: "Uploaded 10 items" });
    assert.match(say("what burgers do you have?").say, /Bacon BBQ Burger for \$14\.99/);
    assert.match(say("do you have the hawaiian pizza?").say, /don't see that/);
    assert.equal(store.state.menu.pizza_palace.length, 10);
  });

  test("reads quoted cells, dollar signs and a byte order mark", () => {
    assert.deepEqual(readMenuCsv('\uFEFFName,Price,Category\r\n"Mac, ""the big one""",$9.5,Sides\r\nCola,2,\r\n'), [
      { name: 'Mac, "the big one"', category: "Sides", price: 9.5, availability: true },
      { name: "Cola", category: "General", price: 2, availability: true },
    ]);
  });

  test("a bad file is refused whole", async () => {
    const { api, store } = start();
    const before = structuredClone(store.state.menu.burger_haven);
    await assert.rejects(api.uploadMenu("burger_haven", new File(["name,price\nSoup,4\nStew,free"], "m.csv")), {
      message: "Nothing was changed: row 3 (Stew) has no valid price.",
    });
    assert.throws(() => readMenuCsv("title,cost\nSoup,4"), /needs a name and a price column/);
    assert.throws(() => readMenuCsv("name,price\n"), /no menu items/);
    assert.deepEqual(store.state.menu.burger_haven, before);
  });
});

describe("the dashboard", () => {
  test("shows a finished call in the figures, the orders and the log", async () => {
    const { store, agent, api } = start();
    const before = await api.getStats("burger_haven");
    for (const line of sampleLines(store.state.menu.burger_haven)) agent.hear(line);
    api.finishCall("burger_haven", { callId: "call-1", seconds: 65, transcript: [], tools: [], phone: null });

    const after = await api.getStats("burger_haven");
    assert.equal(after.callsToday, before.callsToday + 1);
    assert.equal(after.ordersToday, before.ordersToday + 1);
    assert.ok(after.revenue > before.revenue);
    const [call] = await api.getCalls("burger_haven", "today");
    assert.equal(call.duration, "1:05");
    assert.equal(call.phone, "212 555 0142");
  });

  test("has made-up history at any hour, all of it from the past", () => {
    for (const now of [new Date(2026, 5, 15, 0, 1), NOON, new Date(2026, 5, 15, 23, 59)]) {
      const { orders, calls } = seedHistory("demo_restaurant", now);
      const midnight = new Date(2026, 5, 15).getTime();
      assert.equal(orders.filter((o) => Date.parse(o.created_at) >= midnight).length, 4);
      assert.ok([...orders, ...calls].every((row) => Date.parse(row.created_at) <= now.getTime()));
    }
  });

  test("keeps a visitor's changes in the tab, survives bad storage, and resets", () => {
    const saved = new Map<string, string>();
    const storage = {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
      removeItem: (k: string) => void saved.delete(k),
    };
    const store = new DemoStore(storage, () => NOON);
    store.state.menu.burger_haven = [];
    store.save();
    assert.equal(new DemoStore(storage, () => NOON).state.menu.burger_haven.length, 0);
    store.reset();
    assert.equal(store.state.menu.burger_haven.length, seedMenu("burger_haven").length);
    saved.set("voiceorder_demo", "{broken");
    assert.ok(new DemoStore(storage, () => NOON).state.orders.length > 0);
  });
});
