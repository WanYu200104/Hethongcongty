import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import Sidebar from "@/components/Sidebar";
import AppHeader from "@/components/AppHeader";
import { ToastHost } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-screen bg-[var(--bg-sidebar)]">
      <Sidebar permissions={user.permissions} username={user.username} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main className="flex-1 bg-[var(--bg-canvas)] px-8 py-6">
          {children}
        </main>
      </div>
      <ToastHost />
    </div>
  );
}
