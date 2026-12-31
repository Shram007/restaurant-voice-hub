import type { MenuItemInput } from "./types.ts";

/** Splits CSV text into rows. Handles quoted cells, doubled quotes and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  const endRow = () => {
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row);
    row = [];
    cell = "";
  };

  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") endRow();
    else if (char !== "\r") cell += char;
  }
  endRow();
  return rows;
}

/** Reads name, category and price, with the same rules as the server: one bad row rejects the file. */
export function readMenuCsv(text: string): MenuItemInput[] {
  const [header = [], ...rows] = parseCsv(text);
  const columns = header.map((name) => name.trim().toLowerCase());
  const missing = ["name", "price"].filter((name) => !columns.includes(name));
  if (missing.length) throw new Error(`The CSV needs a ${missing.join(" and a ")} column.`);

  const cell = (row: string[], name: string) => (row[columns.indexOf(name)] ?? "").trim();
  const items: MenuItemInput[] = [];
  const problems: string[] = [];

  rows.forEach((row, index) => {
    const name = cell(row, "name");
    const priceText = cell(row, "price").replace(/^\$/, "").replace(/,/g, "");
    const price = priceText ? Number(priceText) : NaN;
    if (!name) problems.push(`row ${index + 2} has no name`);
    else if (!Number.isFinite(price) || price < 0) problems.push(`row ${index + 2} (${name}) has no valid price`);
    else {
      items.push({
        name,
        category: cell(row, "category") || "General",
        price: Math.round(price * 100) / 100,
        availability: true,
      });
    }
  });

  if (problems.length) {
    const more = problems.length > 3 ? `, and ${problems.length - 3} more` : "";
    throw new Error(`Nothing was changed: ${problems.slice(0, 3).join(", ")}${more}.`);
  }
  if (!items.length) throw new Error("The CSV has no menu items, so nothing was changed.");
  return items;
}
