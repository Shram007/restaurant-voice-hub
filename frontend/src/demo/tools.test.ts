import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DemoStore } from "./store.ts";
import { DemoTools, type OrderResult, type SearchResult } from "./tools.ts";
import type { Faq, MenuItem, ToolName } from "./types.ts";

type Step = { tool: ToolName; args: Record<string, unknown>; expect?: Record<string, unknown>; error?: string };
const shared = JSON.parse(readFileSync(new URL("../../../shared/tool-cases.json", import.meta.url), "utf8")) as {
  restaurant_id: string;
  menu: MenuItem[];
  faqs: Faq[];
  cases: { name: string; steps: Step[] }[];
};

/** Search results are compared by id. */
function summary(result: unknown): Record<string, unknown> {
  if (!(result as SearchResult).matches) return result as Record<string, unknown>;
  const { matches, faqs } = result as SearchResult;
  return {
    match_ids: matches.map((m) => m.item_id),
    unavailable_ids: matches.filter((m) => !m.availability).map((m) => m.item_id),
    faq_ids: faqs.map((f) => f.id),
  };
}

for (const { name, steps } of shared.cases) {
  test(`shared case: ${name}`, () => {
    const store = new DemoStore();
    store.state.menu[shared.restaurant_id] = structuredClone(shared.menu);
    store.state.faqs[shared.restaurant_id] = structuredClone(shared.faqs);
    const tools = new DemoTools(store);

    let orderId = "";
    for (const step of steps) {
      const args = Object.fromEntries(Object.entries(step.args).map(([k, v]) => [k, v === "$order" ? orderId : v]));
      const call = tools.run(step.tool, args);
      assert.equal(call.error, step.error);
      if (!step.expect) continue;
      orderId = (call.result as OrderResult).order_id ?? orderId;
      const actual = summary(call.result);
      for (const [key, value] of Object.entries(step.expect)) assert.deepEqual(actual[key], value, key);
    }
  });
}
