import type React from "react";
import { Icon, Bell, ChartLine, Link, Settings, Sparkle, UserAvatar, type GlazeIcon } from "@/components/glaze/icon";
import { Button } from "@/components/glaze/ui/button";
import { cn } from "@/lib/glaze/utils";
import type { Route } from "@/lib/route";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { route: "chat", label: "Chat", icon: Sparkle },
  { route: "overview", label: "Overview", icon: ChartLine },
  { route: "reminders", label: "Reminders", icon: Bell },
  { route: "connections", label: "Connections", icon: Link },
  { route: "billing", label: "Billing", icon: UserAvatar },
  { route: "settings", label: "Settings", icon: Settings },
] as const satisfies ReadonlyArray<{ route: Route; label: string; icon: GlazeIcon }>;

function Brand() {
  return (
    <a href="#/overview" className="flex items-center gap-2 rounded-pill px-2 py-1 type-label text-text-1 focus-visible:focus-ring">
      <span className="grid size-8 place-items-center rounded-control border border-line-faint bg-paper">
        <Icon icon={Sparkle} size={16} />
      </span>
      Assistant
    </a>
  );
}

function NavLink({ route, label, icon, active }: { route: Route; label: string; icon: GlazeIcon; active: boolean }) {
  return (
    <a
      href={`#/${route}`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-(--control) items-center gap-2 rounded-pill px-3 type-label transition-colors hover:bg-hover focus-visible:focus-ring",
        active ? "border border-line-faint bg-paper text-text-1" : "border border-transparent text-text-2",
      )}
    >
      <Icon icon={icon} />
      {label}
    </a>
  );
}

export function AppShell({ route, email, onSignOut, children }: { route: Route; email: string | null; onSignOut: () => void; children: React.ReactNode }) {
  const chat = route === "chat";
  return (
    <div className={cn("min-h-dvh bg-page text-text-1", chat && "flex h-dvh overflow-hidden")}>
      <div className={cn("mx-auto flex w-full max-w-full", chat && "h-full min-h-0")}>
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-e border-line bg-shell px-3 py-5 lg:flex">
          <Brand />
          <nav aria-label="Main navigation" className="mt-6 flex flex-col gap-1">
            {NAV.map((item) => <NavLink key={item.route} {...item} active={route === item.route} />)}
          </nav>
          <div className="mt-auto border-t border-line-faint pt-3">
            <div className="flex items-center justify-between gap-2 px-2">
              <p className="min-w-0 truncate type-caption text-text-2" title={email ?? undefined}>{email ?? "Signed in"}</p>
              <ThemeToggle />
            </div>
            <Button variant="ghost" size="sm" className="mt-2 w-full justify-start" onClick={onSignOut}>Sign out</Button>
          </div>
        </aside>
        <div className={cn("flex min-w-0 flex-1 flex-col", chat ? "min-h-0 overflow-hidden" : "min-h-dvh")}>
          <header className="sticky top-0 z-(--z-sticky) border-b border-line-faint bg-page lg:hidden">
            <div className="flex items-center justify-between px-4 py-2"><Brand /><div className="flex items-center"><ThemeToggle /><Button variant="ghost" size="sm" onClick={onSignOut}>Sign out</Button></div></div>
            <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto px-3 pb-2">
              {NAV.map((item) => <NavLink key={item.route} {...item} active={route === item.route} />)}
            </nav>
          </header>
          <main className={cn("mx-auto w-full flex-1", chat ? "flex min-h-0 flex-col p-3 md:p-5" : cn("px-4 py-6 md:px-8 md:py-10", route === "overview" ? "max-w-(--overview-width)" : "max-w-(--overlay-lg)"))}>
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
