import { useEffect, useState } from "react";
import { Pencil, Plus, Save, Trash2 } from "lucide-react";
import { Page } from "@/components/layout/DashboardLayout";
import { Empty, LoadState } from "@/components/LoadState";
import { MenuItemDialog } from "@/components/MenuItemDialog";
import { MenuUpload } from "@/components/MenuUpload";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useData } from "@/data-context";
import type { Faq, MenuItem } from "@/demo/types";
import { useRestaurantData } from "@/hooks/use-restaurant-data";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { useRestaurant } from "@/restaurant-context";

const tab = "rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-soft";

const Menu = () => (
  <Page title="Menu & FAQs" subtitle="What the agent can sell, and the questions it can answer.">
    <Tabs defaultValue="menu" className="space-y-6">
      <TabsList className="rounded-xl bg-muted p-1">
        <TabsTrigger value="menu" className={tab}>
          Menu items
        </TabsTrigger>
        <TabsTrigger value="faqs" className={tab}>
          FAQs
        </TabsTrigger>
      </TabsList>
      <TabsContent value="menu">
        <Items />
      </TabsContent>
      <TabsContent value="faqs">
        <Faqs />
      </TabsContent>
    </Tabs>
  </Page>
);

function Items() {
  const { api, refresh } = useData();
  const { selectedRestaurantId } = useRestaurant();
  const { toast } = useToast();
  const menu = useRestaurantData("menu", (a, id) => a.getMenu(id));
  const [editing, setEditing] = useState<MenuItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<MenuItem | null>(null);
  const [busyId, setBusyId] = useState("");

  const items = menu.data ?? [];
  const categories = [...new Set(items.map((item) => item.category))];

  const save = async (item: MenuItem, change: () => Promise<unknown>) => {
    setBusyId(item.item_id);
    try {
      await change();
      refresh();
    } catch (error) {
      toast({
        title: "That wasn't saved",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="space-y-6">
      <MenuUpload />
      <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
        <div className="flex items-center justify-between border-b p-4 sm:px-5">
          <h2 className="font-semibold">Menu items{items.length > 0 && ` (${items.length})`}</h2>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus />
            Add item
          </Button>
        </div>
        <LoadState query={menu}>
          {!items.length ? (
            <Empty>No menu items yet. Add one, or upload a CSV.</Empty>
          ) : (
            categories.map((category) => (
              <div key={category}>
                <h3 className="border-b bg-muted/50 px-4 py-2 text-xs font-semibold text-muted-foreground sm:px-5">{category}</h3>
                <ul className="divide-y border-b last:border-b-0">
                  {items
                    .filter((item) => item.category === category)
                    .map((item) => (
                      <li key={item.item_id} className="flex items-center gap-2 px-4 py-2.5 sm:gap-4 sm:px-5">
                        <span className={cn("min-w-0 flex-1 font-medium", !item.availability && "text-muted-foreground")}>
                          {item.name}
                          {!item.availability && <span className="block text-xs font-normal">Sold out</span>}
                        </span>
                        <span className="font-semibold tabular-nums">{money(item.price)}</span>
                        <Switch
                          aria-label={`${item.name} is available`}
                          checked={item.availability}
                          disabled={busyId === item.item_id}
                          onCheckedChange={(availability) => {
                            const { name, price } = item;
                            void save(item, () =>
                              api.updateItem(selectedRestaurantId, item.item_id, { name, category, price, availability }),
                            );
                          }}
                        />
                        <div className="flex">
                          <Button variant="ghost" size="icon" aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)}>
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${item.name}`}
                            className="text-destructive hover:text-destructive"
                            onClick={() => setDeleting(item)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </li>
                    ))}
                </ul>
              </div>
            ))
          )}
        </LoadState>
      </section>

      {editing && (
        <MenuItemDialog
          item={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === "new") await api.addItem(selectedRestaurantId, input);
            else await api.updateItem(selectedRestaurantId, editing.item_id, input);
            refresh();
          }}
        />
      )}

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The agent stops selling it. If it's only sold out, switch it off instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const item = deleting!;
                void save(item, () => api.deleteItem(selectedRestaurantId, item.item_id));
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Faqs() {
  const { api, refresh } = useData();
  const { selectedRestaurantId } = useRestaurant();
  const { toast } = useToast();
  const saved = useRestaurantData("faqs", (a, id) => a.getFaqs(id));
  const [draft, setDraft] = useState<Faq[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (saved.data) setDraft(saved.data);
  }, [saved.data]);

  const changed = JSON.stringify(draft) !== JSON.stringify(saved.data ?? []);
  const incomplete = draft.some((faq) => !faq.question.trim() || !faq.answer.trim());

  const edit = (id: string, change: Partial<Faq>) =>
    setDraft((faqs) => faqs.map((faq) => (faq.id === id ? { ...faq, ...change } : faq)));

  const save = async () => {
    setBusy(true);
    try {
      await api.saveFaqs(selectedRestaurantId, draft);
      toast({ title: "FAQs saved", description: "The agent uses them from its next answer." });
      refresh();
    } catch (error) {
      toast({
        title: "The FAQs weren't saved",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
      <div className="flex items-center justify-between border-b p-4 sm:px-5">
        <h2 className="font-semibold">Questions the agent can answer</h2>
        <Button
          size="sm"
          variant="outline"
          disabled={!saved.data}
          onClick={() => setDraft([...draft, { id: `new-${Date.now()}`, question: "", answer: "" }])}
        >
          <Plus />
          Add FAQ
        </Button>
      </div>
      <LoadState query={saved}>
        {!draft.length && <Empty>No questions yet.</Empty>}
        <ul className="divide-y">
          {draft.map((faq, index) => (
            <li key={faq.id} className="flex items-start gap-2 p-4 sm:gap-4 sm:px-5">
              <div className="flex-1 space-y-2">
                <Input
                  aria-label={`Question ${index + 1}`}
                  placeholder="Question"
                  className="font-medium"
                  value={faq.question}
                  onChange={(event) => edit(faq.id, { question: event.target.value })}
                />
                <Textarea
                  aria-label={`Answer ${index + 1}`}
                  placeholder="Answer"
                  rows={2}
                  className="min-h-0"
                  value={faq.answer}
                  onChange={(event) => edit(faq.id, { answer: event.target.value })}
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove question ${index + 1}`}
                className="text-destructive hover:text-destructive"
                onClick={() => setDraft(draft.filter((f) => f.id !== faq.id))}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-end gap-3 border-t p-4 sm:px-5">
          {changed && (
            <p className="text-sm text-muted-foreground">
              {incomplete ? "Each question needs an answer." : "You have changes that aren't saved."}
            </p>
          )}
          <Button onClick={save} disabled={busy || !changed || incomplete}>
            <Save />
            {busy ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </LoadState>
    </section>
  );
}

export default Menu;
