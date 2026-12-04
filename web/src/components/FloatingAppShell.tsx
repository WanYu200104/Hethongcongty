"use client";

import type { ReactNode } from "react";
import Sidebar, { SidebarCollapseProvider } from "@/components/Sidebar";
import AppHeader from "@/components/AppHeader";
import { ToastHost } from "@/components/ui";
import { TopBarActionsProvider } from "@/components/TopBarActions";

/* Floating App Shell — the layout the (app) pages live in.
   Outer: min-h-screen w-full p-4 flex gap-6 over the desk gradient.
   Sidebar is the detached floating glass panel (w-252px, sticky,
   h-[calc(100vh-24px)]); when collapsed it slides fully off-canvas
   (width 0, md:-mr-6 cancels the gap) and the main column takes 100%.
   The right column holds the floating glass top bar + main, with a
   gap-6 rhythm, px-4 lg:px-6 content padding aligned with the top bar,
   and pb-8 breathing room. SidebarCollapseProvider wraps both the
   sidebar and the header so the reopen button in the top bar can read
   the collapse state. TopBarActionsProvider wraps both the header and
   the page content so pages can publish actions into the header via
   <TopBarActions>. */
export default function FloatingAppShell({
  permissions,
  username,
  avatar,
  children,
}: {
  permissions: string[];
  username: string;
  avatar?: string | null;
  children: ReactNode;
}) {
  return (
    <div
      className="flex min-h-screen w-full gap-6 p-4"
      style={{ background: "var(--bg-desk-gradient)" }}
    >
      <SidebarCollapseProvider>
        <Sidebar permissions={permissions} username={username} avatar={avatar} />
        <div className="flex min-w-0 flex-1 flex-col gap-6 pb-8">
          <TopBarActionsProvider>
            <AppHeader />
            <main className="min-w-0 max-w-full flex-1 px-4 lg:px-6">{children}</main>
          </TopBarActionsProvider>
        </div>
      </SidebarCollapseProvider>
      <ToastHost />
    </div>
  );
}
