"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  {
    href: "/admin/users",
    label: "Users",
    isActive: (pathname) => pathname === "/admin/users" || pathname.startsWith("/admin/users/"),
  },
  {
    href: "/admin/devices",
    label: "Devices",
    isActive: (pathname) =>
      pathname === "/admin/devices" || pathname.startsWith("/admin/devices/"),
  },
  {
    href: "/admin/notifications",
    label: "Notifications",
    isActive: (pathname) => pathname === "/admin/notifications",
  },
  {
    href: "/admin/profile",
    label: "Profile",
    isActive: (pathname) => pathname === "/admin/profile",
  },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-zinc-50">
      <div className="border-b border-zinc-200 px-4 py-4">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Menu</p>
      </div>
      <nav className="flex flex-col gap-1 p-3">
        {links.map(({ href, label, isActive }) => {
          const active = isActive(pathname);
          return (
            <Link
              key={href}
              href={href}
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
