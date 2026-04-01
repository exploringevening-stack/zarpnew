"use client";

import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";

const NOTIFY_PREF_KEY = "admin_notify_enabled";

export function TopNav({ userEmail = "" }) {
  const router = useRouter();
  /** Avoid SSR/client tree mismatch: `Notification` and `localStorage` exist only in the browser. */
  const [mounted, setMounted] = useState(false);
  const [notifyPref, setNotifyPref] = useState(false);
  const [permission, setPermission] = useState("default");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setMounted(true);
      if (typeof Notification !== "undefined") {
        setPermission(Notification.permission);
      }
      setNotifyPref(localStorage.getItem(NOTIFY_PREF_KEY) === "1");
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const onLogout = useCallback(async () => {
    await signOut({ redirect: false });
    router.replace("/login");
    router.refresh();
  }, [router]);

  const onEnableNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") {
      localStorage.setItem(NOTIFY_PREF_KEY, "1");
      setNotifyPref(true);
    }
  }, []);

  const onDisableNotifications = useCallback(() => {
    localStorage.setItem(NOTIFY_PREF_KEY, "0");
    setNotifyPref(false);
  }, []);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-4">
      <h1 className="text-lg font-semibold text-zinc-900">ZARP Admin</h1>
      <div className="flex items-center gap-3">
        {mounted && typeof Notification !== "undefined" ? (
          <div className="flex items-center gap-2 text-xs text-zinc-600">
            <span>
              Alerts: {permission === "granted" && notifyPref ? "on" : "off"}
            </span>
            {(!notifyPref || permission !== "granted") && (
              <button
                type="button"
                onClick={onEnableNotifications}
                className="rounded border border-zinc-300 px-2 py-1 text-zinc-800"
              >
                Enable notifications
              </button>
            )}
            {notifyPref && permission === "granted" && (
              <button
                type="button"
                onClick={onDisableNotifications}
                className="rounded border border-zinc-300 px-2 py-1 text-zinc-800"
              >
                Mute
              </button>
            )}
          </div>
        ) : null}
        <span className="hidden max-w-[12rem] truncate text-sm text-zinc-600 sm:inline">
          {userEmail || "…"}
        </span>
        <button
          type="button"
          onClick={onLogout}
          className="rounded bg-zinc-900 px-3 py-1.5 text-sm text-white"
        >
          Log out
        </button>
      </div>
    </header>
  );
}
