import { Link, useLocation } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Mic,
  Phone,
  Settings,
  ShoppingBag,
  UtensilsCrossed,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { restaurants } from "@/demo/seed";
import { useRestaurant } from "@/restaurant-context";

const navItems = [
  { title: "Overview", icon: LayoutDashboard, path: "/" },
  { title: "Orders", icon: ShoppingBag, path: "/orders" },
  { title: "Call Logs", icon: Phone, path: "/calls" },
  { title: "Menu & FAQs", icon: UtensilsCrossed, path: "/menu" },
  { title: "Setup", icon: Zap, path: "/setup" },
  { title: "Settings", icon: Settings, path: "/settings" },
];

/** What's inside the sidebar on a laptop and the drawer on a phone. */
export function SidebarBody({ collapsed = false }: { collapsed?: boolean }) {
  const { pathname } = useLocation();
  const { selectedRestaurantId, setSelectedRestaurantId } = useRestaurant();

  return (
    <>
      <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Mic className="h-5 w-5" />
        </div>
        {!collapsed && (
          <div>
            <p className="font-bold text-foreground">VoiceOrder</p>
            <p className="text-xs text-muted-foreground">AI Assistant</p>
          </div>
        )}
      </div>

      {!collapsed && (
        <div className="px-3 pt-3">
          <p id="restaurant-label" className="px-1 pb-2 text-xs text-muted-foreground">
            Restaurant
          </p>
          <Select value={selectedRestaurantId} onValueChange={setSelectedRestaurantId}>
            <SelectTrigger className="h-10" aria-labelledby="restaurant-label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {restaurants.map((restaurant) => (
                <SelectItem key={restaurant.id} value={restaurant.id}>
                  {restaurant.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <nav aria-label="Pages" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map(({ path, title, icon: Icon }) => {
          const isActive = pathname === path;
          return (
            <Link
              key={path}
              to={path}
              aria-current={isActive ? "page" : undefined}
              aria-label={collapsed ? title : undefined}
              title={collapsed ? title : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-200",
                isActive
                  ? "bg-primary text-primary-foreground shadow-card"
                  : "text-sidebar-foreground hover:bg-sidebar-accent",
              )}
            >
              <Icon className={cn("h-5 w-5 shrink-0 transition-transform", !isActive && "group-hover:scale-110")} />
              {!collapsed && <span className="font-medium">{title}</span>}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export function AppSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-300 md:flex",
        collapsed ? "w-[72px]" : "w-64",
      )}
    >
      <SidebarBody collapsed={collapsed} />
      <div className="border-t border-sidebar-border p-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Widen the sidebar" : "Narrow the sidebar"}
          className="flex h-10 w-full items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-sidebar-accent"
        >
          {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
        </button>
      </div>
    </aside>
  );
}
