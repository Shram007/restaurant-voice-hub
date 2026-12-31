import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MenuItem, MenuItemInput } from "@/demo/types";

/** Adds a menu item, or edits the one given. */
export function MenuItemDialog({
  item,
  categories,
  onSave,
  onClose,
}: {
  item: MenuItem | null;
  categories: string[];
  onSave: (item: MenuItemInput) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState(item?.category ?? "");
  const [price, setPrice] = useState(item ? item.price.toFixed(2) : "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await onSave({
        name: name.trim(),
        category: category.trim() || "General",
        price: Math.round(Number(price) * 100) / 100,
        availability: item?.availability ?? true,
      });
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "That couldn't be saved.");
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{item ? "Edit item" : "Add an item"}</DialogTitle>
            <DialogDescription>The agent sees the change on its next answer.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="item-name">Name</Label>
            <Input id="item-name" required pattern=".*\S.*" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="item-category">Category</Label>
              <Input
                id="item-category"
                list="menu-categories"
                maxLength={60}
                placeholder="General"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              <datalist id="menu-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="space-y-2">
              <Label htmlFor="item-price">Price, in dollars</Label>
              <Input
                id="item-price"
                type="number"
                inputMode="decimal"
                required
                min="0"
                max="10000"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
          </div>
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
