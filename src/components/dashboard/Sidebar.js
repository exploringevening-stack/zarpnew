"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  {
    href: "/admin/all-messages",
    label: "All messages",
    isActive: (pathname) => pathname === "/admin/all-messages",
  },
  {
    href: "/admin/devices",
    label: "Devices",
    isActive: (pathname) =>
      pathname === "/admin/devices" || pathname.startsWith("/admin/devices/"),
  },
  {
    href: "/admin/users",
    label: "Users",
    isActive: (pathname) => pathname === "/admin/users" || pathname.startsWith("/admin/users/"),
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

function CloseIcon(props) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" {...props}>
      <path
        fillRule="evenodd"
        d="M4.22 4.22a.75.75 0 0 1 1.06 0L10 8.94l4.72-4.72a.75.75 0 1 1 1.06 1.06L11.06 10l4.72 4.72a.75.75 0 0 1-1.06 1.06L10 11.06l-4.72 4.72a.75.75 0 0 1-1.06-1.06L8.94 10 4.22 5.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function Sidebar({ className = "", onClose, onNavigate }) {
  const pathname = usePathname();

  return (
    <aside
      className={`flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-zinc-50 ${className}`}
    >
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-4">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Menu</p>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded p-2 text-zinc-600 hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 md:hidden"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <nav className="flex flex-col gap-1 p-3">
        {links.map(({ href, label, isActive }) => {
          const active = isActive(pathname);
          return (
            <Link
              key={href}
              href={href}
              onNavigate={onNavigate}
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${active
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
