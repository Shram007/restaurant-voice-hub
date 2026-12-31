import { expect, type Page, test } from "@playwright/test";

const isPhone = (page: Page) => page.viewportSize()!.width < 768;

/** On a phone, the pages and the restaurant picker are in a drawer. */
async function openDrawer(page: Page) {
  if (!isPhone(page)) return;
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Open menu" }).click();
}

async function go(page: Page, name: string) {
  await openDrawer(page);
  await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

async function chooseRestaurant(page: Page, name: string) {
  await openDrawer(page);
  await page.getByRole("combobox", { name: "Restaurant" }).click();
  await page.getByRole("option", { name }).click();
  if (isPhone(page)) await page.getByRole("button", { name: "Close" }).click();
}

const say = async (page: Page, text: string) => {
  await page.getByLabel("What you say to the agent").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
};

const figure = (page: Page, title: string) => page.getByText(title, { exact: true }).locator("xpath=following-sibling::p[1]");

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  // Everything must work with no server at all.
  await page.route(/^(?!http:\/\/localhost:4173)/, (route) => route.abort());
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
});

test.afterEach(() => {
  expect(problems, "errors on the page").toEqual([]);
});

test("the sample call plays through and its order reaches every page", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/");
  await expect(page.getByText("Sample data.")).toBeVisible();
  await expect(figure(page, "Calls today")).toHaveText("6");
  await page.getByRole("button", { name: "Play a sample call" }).click();
  await expect(page.getByText(/You're speaking with an automated assistant/)).toBeVisible();
  await expect(page.getByText("Call ended.")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByLabel("Tools the agent used")).toContainText("order_confirm");
  await expect(figure(page, "Calls today")).toHaveText("7");

  await go(page, "Orders");
  await expect(page.getByText("Sam Rivera").filter({ visible: true })).toBeVisible();
  await go(page, "Call Logs");
  await page.getByRole("button", { name: /212 555 0142/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Your order is placed");
});

test("a visitor can place an order by typing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Be the caller" }).click();
  await say(page, "What pizzas do you have?");
  await expect(page.getByText(/Margherita Pizza for \$16\.99/)).toBeVisible();
  await say(page, "Two margherita pizzas and a caesar salad");
  await expect(page.getByText(/two Margherita Pizzas and one Caesar Salad/)).toBeVisible();
  await say(page, "That's all. My name is Dana and my number is 555-0142");
  await expect(page.getByText(/under Dana.*Should I place it\?/)).toBeVisible();
  await say(page, "yes");
  await expect(page.getByText("Call ended.")).toBeVisible();
});

test("the agent sells from a new menu, and stops selling what's sold out", async ({ page }) => {
  await page.goto("/menu");
  await page.getByRole("button", { name: "Use the sample burger menu" }).click();
  await expect(page.getByText("Uploaded 10 items", { exact: true })).toBeVisible();
  await page.getByRole("switch", { name: "Onion Rings is available" }).click();
  await expect(page.getByText("Sold out")).toBeVisible();

  await go(page, "Overview");
  await page.getByRole("button", { name: "Be the caller" }).click();
  await say(page, "a bacon burger and onion rings");
  await expect(page.getByText(/out of Onion Rings right now.*one Bacon BBQ Burger/)).toBeVisible();
});

test("a bad CSV says what's wrong and changes nothing", async ({ page }) => {
  await page.goto("/menu");
  await page.getByLabel("Menu CSV file").setInputFiles({
    name: "menu.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name,price\nSoup,4\nStew,free\n"),
  });
  await expect(page.getByRole("alert")).toHaveText("Nothing was changed: row 3 (Stew) has no valid price.");
  await expect(page.getByText("Margherita Pizza")).toBeVisible();
});

test("menu items and FAQs can be added, edited and removed", async ({ page }) => {
  await page.goto("/menu");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Name").fill("Tomato Soup");
  await page.getByLabel("Category").fill("Starters");
  await page.getByLabel("Price, in dollars").fill("6.5");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("$6.50")).toBeVisible();

  await page.getByRole("button", { name: "Edit Tomato Soup" }).click();
  await page.getByLabel("Price, in dollars").fill("7");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("$7.00")).toBeVisible();

  await page.getByRole("button", { name: "Delete Tomato Soup" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Tomato Soup")).toHaveCount(0);

  await page.getByRole("tab", { name: "FAQs" }).click();
  await page.getByRole("button", { name: "Add FAQ" }).click();
  await page.getByLabel("Question 5", { exact: true }).fill("Do you take cards?");
  await page.getByLabel("Answer 5", { exact: true }).fill("Yes, all major cards.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("FAQs saved", { exact: true })).toBeVisible();

  await go(page, "Overview");
  await page.getByRole("button", { name: "Be the caller" }).click();
  await say(page, "do you take cards?");
  await expect(page.getByText(/Yes, all major cards\. What can I get you/)).toBeVisible();
});

test("each restaurant keeps its own menu and orders, and changes survive a reload until they're reset", async ({ page }) => {
  await page.goto("/");
  await chooseRestaurant(page, "Burger Haven");
  await go(page, "Menu & FAQs");
  await expect(page.getByText("Veggie Burger")).toBeVisible();
  await page.getByRole("switch", { name: "Veggie Burger is available" }).click();
  await page.reload();
  await expect(page.getByText("Sold out")).toBeVisible();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("Sold out")).toHaveCount(0);
});

test("a dead server is an error with a way back, not an empty restaurant", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("radio", { name: /Live server/ }).click();
  await expect(page.getByText("Showing the live server.")).toBeVisible();
  await go(page, "Overview");
  await expect(page.getByRole("alert")).toContainText("The server isn't answering.");
  await expect(page.getByText("Offline")).toBeVisible();
  await page.getByRole("button", { name: "Use sample data" }).click();
  await expect(page.getByRole("button", { name: "Play a sample call" })).toBeVisible();
});

test("every page opens directly and fits the screen", async ({ page }) => {
  for (const path of ["/", "/orders", "/calls", "/menu", "/setup", "/settings"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
  }
  await page.goto("/nope");
  await expect(page.getByRole("heading", { name: "There's no page here" })).toBeVisible();
});

test("order filters and search work", async ({ page }) => {
  await page.goto("/orders");
  await expect(figure(page, "Orders placed")).toHaveText("4");
  await page.getByRole("button", { name: "This month" }).click();
  await expect(figure(page, "Orders placed")).not.toHaveText("4");
  await page.getByLabel("Search orders").fill("nobody at all");
  await expect(page.getByText("No orders match.")).toBeVisible();
});
