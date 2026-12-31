import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Menu as MenuIcon, Mic } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { AppSidebar, SidebarBody } from "./AppSidebar";
import { SampleDataNote } from "./SampleDataNote";

export function DashboardLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    setDrawerOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-screen bg-background">
      <AppSidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />

      <div className="sticky top-0 z-30 flex h-14 items-center gap-2.5 border-b bg-card px-4 md:hidden">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Mic className="h-4 w-4" />
        </div>
        <span className="font-bold">VoiceOrder</span>
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetTrigger
            aria-label="Open menu"
            className="-mr-2 ml-auto flex h-11 w-11 items-center justify-center rounded-xl hover:bg-secondary"
          >
            <MenuIcon className="h-5 w-5" />
          </SheetTrigger>
          <SheetContent side="left" className="flex w-72 flex-col bg-sidebar p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Pages and restaurant</SheetDescription>
            <SidebarBody />
          </SheetContent>
        </Sheet>
      </div>

      <main className={cn("transition-[margin] duration-300", collapsed ? "md:ml-[72px]" : "md:ml-64")}>
        <SampleDataNote />
        <Outlet />
      </main>
    </div>
  );
}

export function Page({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Restaurant Voice Hub`;
  }, [title]);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-foreground">{title}</h1>
      <p className="mb-6 mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
      {children}
    </div>
  );
}
