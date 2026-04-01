"use client";

import { useEffect, useId, useRef, useState } from "react";

function toDateInputValue(v) {
  if (v == null || v === "") return "";
  try {
    const d = v instanceof Date ? v : new Date(v);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

/**
 * Edit user profile (Mongo user id). Device model is edited on the Devices page.
 * @param {{ open: boolean, user: { id: string, deviceId?: string } & Record<string, unknown> | null, onClose: () => void, onSaved?: (payload: { user: Record<string, unknown>, device?: Record<string, unknown> | null }) => void }} props
 */
export function EditDeviceModal({ open, user, onClose, onSaved }) {
  const titleId = useId();
  const closeRef = useRef(null);
  const [displayName, setDisplayName] = useState("");
  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !user) return;
    setDisplayName(user.displayName ?? "");
    setFullName(user.fullName ?? "");
    setMobileNumber(user.mobileNumber ?? "");
    setAccountNumber(user.accountNumber ?? "");
    setDateOfBirth(toDateInputValue(user.dateOfBirth));
    setCardNumber(user.cardNumber ?? "");
    setError("");
    closeRef.current?.focus();
  }, [open, user]);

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
    if (!user?.id) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          fullName,
          mobileNumber,
          accountNumber,
          dateOfBirth: dateOfBirth.trim() ? dateOfBirth.trim().slice(0, 10) : "",
          cardNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : JSON.stringify(data.error ?? {}));
        return;
      }
      onSaved?.({ user: data.user, device: data.device });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  if (!open || !user) return null;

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
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 shadow-lg"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-lg font-semibold text-zinc-900">
          Edit user
        </h2>
        <p className="mt-1 font-mono text-xs text-zinc-500 break-all">User ID: {user.id}</p>
        {user.deviceId ? (
          <p className="mt-0.5 font-mono text-xs text-zinc-500 break-all">Device ID: {user.deviceId}</p>
        ) : null}

        <form onSubmit={onSubmit} className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm">
            <span>Full name</span>
            <input
              type="text"
              className="rounded-md border border-zinc-300 px-3 py-2"
              maxLength={200}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span>Display name</span>
            <span className="text-xs font-normal text-zinc-500">Short label in lists (optional)</span>
            <input
              type="text"
              className="rounded-md border border-zinc-300 px-3 py-2"
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span>Mobile number</span>
            <input
              type="tel"
              className="rounded-md border border-zinc-300 px-3 py-2"
              maxLength={32}
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              autoComplete="tel"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span>Account number</span>
            <input
              type="text"
              className="rounded-md border border-zinc-300 px-3 py-2"
              maxLength={64}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              autoComplete="off"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span>Date of birth</span>
            <input
              type="date"
              className="rounded-md border border-zinc-300 px-3 py-2"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span>Card number</span>
            <input
              type="text"
              className="rounded-md border border-zinc-300 px-3 py-2"
              maxLength={32}
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              autoComplete="off"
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
              disabled={saving}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white max-sm:w-full disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
