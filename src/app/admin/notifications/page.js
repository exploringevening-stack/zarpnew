"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function formatTime(v) {
  if (v == null) return "—";
  try {
    const d = v instanceof Date ? v : new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function IconButton({ label, onClick, children, className = "", disabled = false }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [actionBusy, setActionBusy] = useState(false);
  const headerSelectRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to load notifications");
      }
      setNotifications(data.notifications ?? []);
      setSelected(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pageIds = useMemo(() => notifications.map((n) => n.id), [notifications]);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const someSelected = pageIds.some((id) => selected.has(id));

  useEffect(() => {
    const el = headerSelectRef.current;
    if (el) {
      el.indeterminate = someSelected && !allSelected;
    }
  }, [someSelected, allSelected]);

  function toggleSelect(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected((prev) => {
      if (allSelected) {
        const next = new Set(prev);
        for (const id of pageIds) next.delete(id);
        return next;
      }
      const next = new Set(prev);
      for (const id of pageIds) next.add(id);
      return next;
    });
  }

  async function deleteOne(id) {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/admin/notifications/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.error || "Delete failed");
        return;
      }
      await load();
    } finally {
      setActionBusy(false);
    }
  }

  async function confirmDeleteOne(n) {
    if (!window.confirm("Delete this notification?")) return;
    await deleteOne(n.id);
  }

  async function bulkDelete() {
    const ids = [...selected];
    if (!ids.length) return;
    if (!window.confirm(`Delete ${ids.length} notification(s)?`)) return;
    setActionBusy(true);
    try {
      const res = await fetch("/api/admin/notifications/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationIds: ids }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.error ? JSON.stringify(data.error) : "Delete failed");
        return;
      }
      await load();
    } finally {
      setActionBusy(false);
    }
  }

  async function clearAll() {
    if (
      !window.confirm(
        "Clear all notifications? This removes every item in the feed and cannot be undone.",
      )
    ) {
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch("/api/admin/notifications/clear", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data.error || "Clear failed");
        return;
      }
      await load();
    } finally {
      setActionBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-8">
        <p className="text-sm text-zinc-600">Loading notifications…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <p className="text-sm text-red-800">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-zinc-900">Notifications</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Recent device registrations and feed items.
          </p>
        </div>
        {notifications.length > 0 ? (
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => void clearAll()}
            className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            Clear all
          </button>
        ) : null}
      </div>

      {!notifications.length ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-8">
          <p className="text-sm text-zinc-600">No notifications yet.</p>
        </div>
      ) : (
        <>
          {selected.size > 0 ? (
            <div className="sticky top-0 z-40 flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
              <span className="font-medium text-amber-950">
                {selected.size} selected
              </span>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void bulkDelete()}
                className="rounded-md border border-red-300 px-3 py-1.5 font-medium text-red-700"
              >
                Delete selected
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setSelected(new Set())}
                className="ml-auto rounded-md border border-zinc-300 px-3 py-1.5"
              >
                Clear selection
              </button>
            </div>
          ) : null}

          <div className="overflow-x-auto rounded-lg border border-zinc-200">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b bg-zinc-50 text-left">
                  <th className="p-2 w-10">
                    <input
                      ref={headerSelectRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all notifications"
                    />
                  </th>
                  <th className="p-2 min-w-[10rem]">Title</th>
                  <th className="p-2 min-w-[12rem]">Details</th>
                  <th className="p-2 w-40">Time</th>
                  <th className="p-2 w-36 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n.id} className="border-b border-zinc-200">
                    <td className="p-2 align-top">
                      <input
                        type="checkbox"
                        checked={selected.has(n.id)}
                        onChange={() => toggleSelect(n.id)}
                        aria-label={`Select notification ${n.title}`}
                      />
                    </td>
                    <td className="p-2 align-top font-medium text-zinc-900">
                      {n.title}
                    </td>
                    <td className="p-2 align-top text-xs text-zinc-600">
                      {n.body || "—"}
                    </td>
                    <td className="p-2 align-top text-xs text-zinc-500 whitespace-nowrap">
                      {formatTime(n.createdAt)}
                    </td>
                    <td className="p-2 align-top">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {n.deviceId ? (
                          <Link
                            href={`/admin/devices/${encodeURIComponent(n.deviceId)}`}
                            className="inline-flex h-9 shrink-0 items-center rounded-md bg-zinc-900 px-2.5 text-xs font-medium text-white hover:bg-zinc-800"
                          >
                            Device
                          </Link>
                        ) : null}
                        <IconButton
                          label="Delete notification"
                          disabled={actionBusy}
                          className="border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50"
                          onClick={() => void confirmDeleteOne(n)}
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden
                          >
                            <path d="M3 6h18" />
                            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                            <line x1="10" x2="10" y1="11" y2="17" />
                            <line x1="14" x2="14" y1="11" y2="17" />
                          </svg>
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
