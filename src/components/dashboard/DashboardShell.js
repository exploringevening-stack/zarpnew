"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { TopNav } from "./TopNav";
import { NotificationBridge } from "./NotificationBridge";

export function DashboardShell({ children, userEmail }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);

  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    if (mobileMenuOpen) setMobileMenuOpen(false);
  }

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);
  const toggleMobileMenu = useCallback(
    () => setMobileMenuOpen((open) => !open),
    []
  );

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event) => {
      if (event.key === "Escape") closeMobileMenu();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen, closeMobileMenu]);

  return (
    <div className="flex h-dvh min-h-0 w-full flex-col bg-zinc-100 md:flex-row">
      <Sidebar className="hidden md:flex" />
      <div
        className={`fixed inset-0 z-50 md:hidden ${mobileMenuOpen ? "" : "pointer-events-none"}`}
        inert={!mobileMenuOpen}
        role={mobileMenuOpen ? "dialog" : undefined}
        aria-modal={mobileMenuOpen ? "true" : undefined}
        aria-label={mobileMenuOpen ? "Navigation menu" : undefined}
      >
        <div
          className={`absolute inset-0 bg-black/40 transition-opacity ${mobileMenuOpen ? "opacity-100" : "opacity-0"}`}
          onClick={closeMobileMenu}
        />
        <div
          className={`absolute left-0 top-0 h-full w-72 max-w-[85vw] bg-zinc-50 shadow-xl transition-transform ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          <Sidebar
            onClose={closeMobileMenu}
            onNavigate={closeMobileMenu}
            className="h-full w-full border-r-0"
          />
        </div>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TopNav userEmail={userEmail} onMenuClick={toggleMobileMenu} />
        <main className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
      <NotificationBridge />
    </div>
  );
}
