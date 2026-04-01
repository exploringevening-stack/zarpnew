"use client";

import { Sidebar } from "./Sidebar";
import { TopNav } from "./TopNav";
import { NotificationBridge } from "./NotificationBridge";

export function DashboardShell({ children, userEmail }) {
  return (
    <div className="flex h-dvh min-h-0 w-full flex-col bg-zinc-100 md:flex-row">
      <Sidebar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TopNav userEmail={userEmail} />
        <main className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
      <NotificationBridge />
    </div>
  );
}
