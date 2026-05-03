"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { onValue, ref } from "firebase/database";
import { clientRtdb } from "@/lib/firebase/client";
import { countOnlineFromPresenceMap, isOnlineFromPresenceEntry } from "@/lib/presence-status";
import { EditDeviceModal } from "@/components/admin/EditDeviceModal";
import { SendNotificationModal } from "@/components/admin/SendNotificationModal";

const PAGE_SIZE = 20;

function formatRegistered(v) {
  if (v == null) return "—";
  try {
    const d = v instanceof Date ? v : new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "—";
  }
}

function userLabel(row) {
  return row.fullName || row.displayName || "—";
}

function IconButton({ label, onClick, children, className = "" }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:bg-zinc-100 ${className}`}
    >
      {children}
    </button>
  );
}

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [presence, setPresence] = useState({});
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [meta, setMeta] = useState({
    totalUsers: 0,
    totalDevices: 0,
    onlineUsers: 0,
    offlineUsers: 0,
    totalPages: 1,
    duplicateDeviceGroups: 0,
  });
  const [selected, setSelected] = useState(() => new Set());
  const headerSelectRef = useRef(null);

  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [sendTargets, setSendTargets] = useState([]);

  const [editOpen, setEditOpen] = useState(false);
  const [editUser, setEditUser] = useState(null);

  const loadPage = useCallback(async (p) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users?page=${p}&pageSize=${PAGE_SIZE}`, { cache: "no-store" });
      const text = await res.text();
      let data = {};
      if (text.trim()) {
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(`Invalid response (${res.status})`);
        }
      } else if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }
      if (!res.ok) throw new Error(data.error || "Failed to load");
      const list = data.users ?? [];
      setUsers(list);
      setMeta({
        totalUsers: data.totalUsers ?? 0,
        totalDevices: data.totalDevices ?? 0,
        onlineUsers: data.onlineUsers ?? 0,
        offlineUsers: data.offlineUsers ?? 0,
        totalPages: data.totalPages ?? 1,
        duplicateDeviceGroups: data.duplicateDeviceGroups ?? 0,
      });
      setPage(data.page ?? p);
      setSelected(new Set());
    } catch (e) {
      console.error("loadPage", e);
      setUsers([]);
      window.alert(e instanceof Error ? e.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(1);
  }, [loadPage]);

  useEffect(() => {
    const presenceRef = ref(clientRtdb, "presence");
    const off = onValue(presenceRef, (snap) => {
      setPresence(snap.val() ?? {});
    });
    return () => off();
  }, []);

  // Recompute online/offline as time passes (offline doesn't trigger an RTDB update).
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);

  const liveOnlineCount = useMemo(
    () => countOnlineFromPresenceMap(presence, nowMs),
    [presence, nowMs],
  );

  const liveOfflineCount = useMemo(
    () => Math.max(0, meta.totalDevices - liveOnlineCount),
    [meta.totalDevices, liveOnlineCount],
  );

  const rows = useMemo(
    () =>
      users.map((u) => ({
        ...u,
        isOnline: isOnlineFromPresenceEntry(presence[u.deviceId], nowMs),
      })),
    [users, presence, nowMs],
  );

  const pageIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const somePageSelected = pageIds.some((id) => selected.has(id));

  useEffect(() => {
    const el = headerSelectRef.current;
    if (el) {
      el.indeterminate = somePageSelected && !allPageSelected;
    }
  }, [somePageSelected, allPageSelected]);

  function toggleSelect(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllPage() {
    setSelected((prev) => {
      if (allPageSelected) {
        const next = new Set(prev);
        for (const id of pageIds) next.delete(id);
        return next;
      }
      const next = new Set(prev);
      for (const id of pageIds) next.add(id);
      return next;
    });
  }

  function deviceIdsForSelectedUsers() {
    const set = new Set();
    for (const row of rows) {
      if (selected.has(row.id) && row.deviceId) set.add(row.deviceId);
    }
    return [...set];
  }

  function openSendModal(deviceIds) {
    setSendTargets(deviceIds);
    setSendModalOpen(true);
  }

  function openBulkSend() {
    openSendModal(deviceIdsForSelectedUsers());
  }

  async function confirmBulkDelete() {
    const userIds = [...selected];
    if (!userIds.length) return;
    if (
      !window.confirm(
        `Delete ${userIds.length} user profile(s)? Device records, messages, and logs are not removed.`,
      )
    ) {
      return;
    }
    const res = await fetch("/api/admin/users/bulk-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userIds }),
    });
    if (!res.ok) {
      const data = await res.json();
      window.alert(data.error ? JSON.stringify(data.error) : "Delete failed");
      return;
    }
    await loadPage(page);
  }

  async function confirmDeleteOne(row) {
    if (
      !window.confirm(
        `Delete user profile for ${userLabel(row)}? The device and its data stay registered.`,
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/users/${encodeURIComponent(row.id)}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json();
      window.alert(data.error || "Delete failed");
      return;
    }
    await loadPage(page);
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Users</h1>

      {meta.duplicateDeviceGroups > 0 ? (
        <div
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          role="status"
        >
          <strong className="font-semibold">Duplicate user rows detected:</strong>{" "}
          {meta.duplicateDeviceGroups} device ID
          {meta.duplicateDeviceGroups === 1 ? "" : "s"} have more than one profile. Run{" "}
          <code className="rounded bg-amber-100/80 px-1 py-0.5 text-xs">pnpm dedupe:users</code> from
          the admin-panel folder, then re-run indexes (
          <code className="rounded bg-amber-100/80 px-1 py-0.5 text-xs">pnpm seed:admin</code> or{" "}
          <code className="rounded bg-amber-100/80 px-1 py-0.5 text-xs">ensureMongoIndexes</code>) so
          only one user per device is enforced.
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-zinc-500">Total users</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{meta.totalUsers}</p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-zinc-500">Online (devices)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-green-600">
            {liveOnlineCount}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-zinc-500">Offline (devices)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-600">
            {liveOfflineCount}
          </p>
        </div>
      </div>

      {selected.size > 0 ? (
        <div className="sticky top-0 z-40 flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
          <span className="font-medium text-amber-950">
            {selected.size} selected
          </span>
          <button
            type="button"
            onClick={openBulkSend}
            className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white"
          >
            Send notification
          </button>
          <button
            type="button"
            onClick={confirmBulkDelete}
            className="rounded-md border border-red-300 px-3 py-1.5 font-medium text-red-700"
          >
            Delete users
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="ml-auto rounded-md border border-zinc-300 px-3 py-1.5"
          >
            Clear selection
          </button>
        </div>
      ) : null}

      <SendNotificationModal
        open={sendModalOpen}
        deviceIds={sendTargets}
        onClose={() => setSendModalOpen(false)}
        onSent={() => void loadPage(page)}
      />
      <EditDeviceModal
        open={editOpen}
        user={editUser}
        onClose={() => {
          setEditOpen(false);
          setEditUser(null);
        }}
        onSaved={({ user: u, device: dev }) => {
          setUsers((prev) =>
            prev.map((row) =>
              row.id === u.id
                ? {
                    ...row,
                    ...u,
                    deviceId: row.deviceId,
                    deviceModel: dev?.deviceModel ?? row.deviceModel,
                  }
                : row,
            ),
          );
        }}
      />

      {loading ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <p>No users yet. Register a device, then add a user from the API or admin tools.</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-zinc-200">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b bg-zinc-50 text-left">
                  <th className="p-2 w-10">
                    <input
                      ref={headerSelectRef}
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectAllPage}
                      aria-label="Select all on this page"
                    />
                  </th>
                  <th className="p-2 min-w-[7rem]">User</th>
                  <th className="p-2 min-w-[8rem]">Device ID</th>
                  <th className="p-2">Device name</th>
                  <th className="p-2">Registered</th>
                  <th className="p-2">Status</th>
                  <th className="p-2 w-48 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        onChange={() => toggleSelect(row.id)}
                        aria-label={`Select user ${row.id}`}
                      />
                    </td>
                    <td className="p-2 text-zinc-800">{userLabel(row)}</td>
                    <td className="p-2 font-mono text-xs text-zinc-800 break-all">
                      {row.deviceId}
                    </td>
                    <td className="p-2 text-zinc-800">
                      {row.deviceModel ?? "—"}
                    </td>
                    <td className="p-2 text-zinc-600">
                      {formatRegistered(row.createdAt)}
                    </td>
                    <td className="p-2">
                      <span
                        className={
                          row.isOnline
                            ? "inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
                            : "inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600"
                        }
                      >
                        {row.isOnline ? "Online" : "Offline"}
                      </span>
                    </td>
                    <td className="p-2">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <IconButton
                          label="Send notification"
                          onClick={() => openSendModal(row.deviceId ? [row.deviceId] : [])}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="m22 2-7 20-4-9-9-4Z" />
                            <path d="M22 2 11 13" />
                          </svg>
                        </IconButton>
                        <IconButton
                          label="Edit user"
                          onClick={() => {
                            setEditUser(row);
                            setEditOpen(true);
                          }}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                            <path d="m15 5 4 4" />
                          </svg>
                        </IconButton>
                        <Link
                          href={`/admin/users/${encodeURIComponent(row.id)}`}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                          aria-label="View details"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        </Link>
                        <IconButton
                          label="Delete user"
                          className="border-red-200 text-red-700 hover:bg-red-50"
                          onClick={() => void confirmDeleteOne(row)}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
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

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p className="text-zinc-600">
              Page {page} of {meta.totalPages}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => void loadPage(page - 1)}
                className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages || loading}
                onClick={() => void loadPage(page + 1)}
                className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
