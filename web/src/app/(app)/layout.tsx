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
    <div className="flex min-h-screen bg-[var(--bg-app)]">
      <Sidebar permissions={user.permissions} username={user.username} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main className="mx-auto w-full max-w-[1560px] flex-1 bg-[var(--bg-canvas)] p-4 md:p-6">
          {children}
        </main>
      </div>
      <ToastHost />
    </div>
  );
}
