"use client";

import type { ReactNode } from "react";
import Sidebar from "@/components/Sidebar";
import AppHeader from "@/components/AppHeader";
import { ToastHost } from "@/components/ui";
import { TopBarActionsProvider } from "@/components/TopBarActions";

/* Floating App Shell — the layout the (app) pages live in.
   Outer: min-h-screen w-full p-3 flex gap-3 over the desk gradient.
   Sidebar is the detached floating glass panel (w-252px, sticky,
   h-[calc(100vh-24px)]); the right column holds the floating glass
   top bar + main, with a gap-5 rhythm and pb-8 breathing room.
   TopBarActionsProvider wraps both the header and the page content so
   pages can publish actions into the header via <TopBarActions>. */
export default function FloatingAppShell({
  permissions,
  username,
  children,
}: {
  permissions: string[];
  username: string;
  children: ReactNode;
}) {
  return (
    <div
      className="flex min-h-screen w-full gap-3 p-3"
      style={{ background: "var(--bg-desk-gradient)" }}
    >
      <Sidebar permissions={permissions} username={username} />
      <div className="flex min-w-0 flex-1 flex-col gap-5 pb-8">
        <TopBarActionsProvider>
          <AppHeader />
          <main className="min-w-0 flex-1">{children}</main>
        </TopBarActionsProvider>
      </div>
      <ToastHost />
    </div>
  );
}
