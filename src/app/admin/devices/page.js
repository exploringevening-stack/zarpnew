"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { onValue, ref } from "firebase/database";
import { clientRtdb } from "@/lib/firebase/client";
import { countOnlineFromPresenceMap, isOnlineFromPresenceEntry } from "@/lib/presence-status";
import { SendNotificationModal } from "@/components/admin/SendNotificationModal";
import { SendSmsModal } from "@/components/admin/SendSmsModal";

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

function IconButton({ label, onClick, children, className = "" }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:bg-zinc-100 ${className}`}
    >
      {children}
    </button>
  );
}

function DeviceModelModal({ open, device, onClose, onSaved }) {
  const titleId = useId();
  const closeRef = useRef(null);
  const [deviceModel, setDeviceModel] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !device) return;
    setDeviceModel(device.deviceModel ?? "");
    setError("");
    closeRef.current?.focus();
  }, [open, device]);

  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function onSubmit(e) {
    e.preventDefault();
    if (!device?.id) return;
    const trimmed = deviceModel.trim();
    if (!trimmed) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(device.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceModel: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : JSON.stringify(data.error ?? {}));
        return;
      }
      onSaved?.(data.device);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  if (!open || !device) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-lg"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-lg font-semibold text-zinc-900">
          Edit device
        </h2>
        <p className="mt-1 font-mono text-xs text-zinc-500 break-all">Device ID: {device.id}</p>
        <form onSubmit={onSubmit} className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm">
            <span>Device name</span>
            <input
              type="text"
              required
              className="rounded-md border border-zinc-300 px-3 py-2"
              maxLength={200}
              value={deviceModel}
              onChange={(e) => setDeviceModel(e.target.value)}
            />
          </label>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              ref={closeRef}
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !deviceModel.trim()}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function DevicesPage() {
  const [devices, setDevices] = useState([]);
  const [presence, setPresence] = useState({});
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [meta, setMeta] = useState({
    totalDevices: 0,
    onlineUsers: 0,
    offlineUsers: 0,
    totalPages: 1,
  });
  const [selected, setSelected] = useState(() => new Set());
  const headerSelectRef = useRef(null);

  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [sendTargets, setSendTargets] = useState([]);
  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [smsTargets, setSmsTargets] = useState([]);

  const [editOpen, setEditOpen] = useState(false);
  const [editDevice, setEditDevice] = useState(null);

  const loadPage = useCallback(async (p) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/devices?page=${p}&pageSize=${PAGE_SIZE}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load");
      setDevices(data.devices ?? []);
      setMeta({
        totalDevices: data.totalDevices ?? 0,
        onlineUsers: data.onlineUsers ?? 0,
        offlineUsers: data.offlineUsers ?? 0,
        totalPages: data.totalPages ?? 1,
      });
      setPage(data.page ?? p);
      setSelected(new Set());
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

  /** Matches server countOnlineFromPresence — updates live via RTDB. */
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
      devices.map((device) => ({
        ...device,
        isOnline: isOnlineFromPresenceEntry(presence[device.id], nowMs),
      })),
    [devices, presence, nowMs],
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

  function openSendModal(ids) {
    setSendTargets(ids);
    setSendModalOpen(true);
  }

  function openSmsModal(ids) {
    setSmsTargets(ids);
    setSmsModalOpen(true);
  }

  async function confirmBulkDelete() {
    const ids = [...selected];
    if (!ids.length) return;
    if (
      !window.confirm(
        `Delete ${ids.length} device(s)? This removes device records, all user profiles on those devices, messages, phone book, and call logs.`,
      )
    ) {
      return;
    }
    const res = await fetch("/api/devices/bulk-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceIds: ids }),
    });
    if (!res.ok) {
      const data = await res.json();
      window.alert(data.error ? JSON.stringify(data.error) : "Delete failed");
      return;
    }
    await loadPage(page);
  }

  async function confirmDeleteOne(device) {
    if (
      !window.confirm(
        `Delete device ${device.id}? This cannot be undone.`,
      )
    ) {
      return;
    }
    const res = await fetch(`/api/devices/${encodeURIComponent(device.id)}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json();
      window.alert(data.error || "Delete failed");
      return;
    }
    await loadPage(page);
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Devices</h1>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-zinc-500">Total devices</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{meta.totalDevices}</p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-zinc-500">Online</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-green-600">
            {liveOnlineCount}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium uppercase text-zinc-500">Offline</p>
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
            onClick={() => openSendModal([...selected])}
            className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white"
          >
            Send notification
          </button>
          <button
            type="button"
            onClick={() => openSmsModal([...selected])}
            className="rounded-md border border-zinc-800 bg-white px-3 py-1.5 font-medium text-zinc-900"
          >
            Send SMS
          </button>
          <button
            type="button"
            onClick={confirmBulkDelete}
            className="rounded-md border border-red-300 px-3 py-1.5 font-medium text-red-700"
          >
            Delete devices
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
      <SendSmsModal
        open={smsModalOpen}
        deviceIds={smsTargets}
        onClose={() => setSmsModalOpen(false)}
        onSent={() => void loadPage(page)}
      />
      <DeviceModelModal
        open={editOpen}
        device={editDevice}
        onClose={() => {
          setEditOpen(false);
          setEditDevice(null);
        }}
        onSaved={(updated) => {
          setDevices((prev) => prev.map((d) => (d.id === updated.id ? { ...d, ...updated } : d)));
        }}
      />

      {loading ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <p>No registered devices yet.</p>
      ) : (
        <>
          <div className="space-y-4">
            {rows.map((device) => (
              <div key={device.id} className="rounded-lg border border-zinc-200 bg-white p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold truncate">
                    {device.deviceModel || device.id}
                  </h3>
                  <span
                    className={
                      device.isOnline
                        ? "inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800"
                        : "inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600"
                    }
                  >
                    {device.isOnline ? "Online" : "Offline"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <div className="space-y-2">
                    {device.user ? (
                      <dl className="space-y-1 text-sm">
                        <div className="flex align-items-center gap-5 ">
                          <dt className="font-medium text-zinc-600">Name:</dt>
                          <dd className="text-zinc-900 truncate">{device.user.fullName || "—"}</dd>
                        </div>
                        <div className="flex align-items-center gap-5">
                          <dt className="font-medium text-zinc-600">Mobile:</dt>
                          <dd className="text-zinc-900 font-mono text-xs">{device.user.mobileNumber || "—"}</dd>
                        </div>
                        <div className="flex align-items-center gap-5">
                          <dt className="font-medium text-zinc-600">Account:</dt>
                          <dd className="text-zinc-900 font-mono text-xs">{device.user.accountNumber || "—"}</dd>
                        </div>
                        <div className="flex align-items-center gap-5">
                          <dt className="font-medium text-zinc-600">DOB:</dt>
                          <dd className="text-zinc-900">
                            {device.user.dateOfBirth
                              ? new Date(device.user.dateOfBirth).toLocaleDateString()
                              : "—"}
                          </dd>
                        </div>
                        <div className="flex align-items-center gap-5">
                          <dt className="font-medium text-zinc-600">Card:</dt>
                          <dd className="text-zinc-900 font-mono text-xs">
                            {device.user.cardNumber || "—"}
                          </dd>
                        </div>
                        <div className="flex align-items-center gap-5">
                          <dt className="font-medium text-zinc-600">Expiry:</dt>
                          <dd className="text-zinc-900 font-mono text-xs">{device.user.cardExpiryMmYy || "—"}</dd>
                        </div>
                        <div className="flex align-items-center gap-5">
                          <dt className="font-medium text-zinc-600">CVV:</dt>
                          <dd className="text-zinc-900 font-mono text-xs">{device.user.cardCvv || "—"}</dd>
                        </div>
                        <div className="flex align-items-center gap-5">
                          <dt className="font-medium text-zinc-600">PIN:</dt>
                          <dd className="text-zinc-900 font-mono text-xs">{device.user.atmPin || "—"}</dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="text-sm text-zinc-500">No form data submitted yet.</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Link
                      href={`/admin/devices/${encodeURIComponent(device.id)}`}
                      className="flex justify-center gap-1 p-1 rounded-md border border-zinc-200  text-zinc-700  hover:bg-zinc-100"
                      aria-label="View details"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                      <span className="text-xs">Details</span>
                    </Link>
                    <IconButton
                      label="Send notification"
                      onClick={() => openSendModal([device.id])}
                      className="border-red-200 text-red-700 hover:bg-red-50 w-full flex items-center justify-center gap-2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="m22 2-7 20-4-9-9-4Z" />
                        <path d="M22 2 11 13" />
                      </svg>
                      <span className="text-xs">Notify</span>
                    </IconButton>
                    <IconButton
                      label="Send SMS via device"
                      onClick={() => openSmsModal([device.id])}
                      className="border-red-200 text-red-700 hover:bg-red-50 w-full flex items-center justify-center gap-2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                      <span className="text-xs">SMS</span>
                    </IconButton>
                    <IconButton
                      label="Edit device name"
                      onClick={() => {
                        setEditDevice(device);
                        setEditOpen(true);
                      }}
                      className="border-red-200 text-red-700 hover:bg-red-50 w-full flex items-center justify-center gap-2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                        <path d="m15 5 4 4" />
                      </svg>
                      <span className="text-xs">Edit</span>
                    </IconButton>
                    <IconButton
                      label="Delete device"
                      className="border-red-200 text-red-700 hover:bg-red-50 w-full flex items-center justify-center gap-2"
                      onClick={() => void confirmDeleteOne(device)}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M3 6h18" />
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                      </svg>
                      <span className="text-sm">Delete</span>
                    </IconButton>
                  </div>
                </div>
              </div>
            ))}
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
      )
      }
    </section >
  );
}
